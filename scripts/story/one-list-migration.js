// #1191, the format 22 step (docs/specs/story-list-line.md, value 9; story-list-line-data.md, "Conversion"): under the list's
// lock the list of format 3 and plan.json become one list; it is counted before the save and refused when a count differs
// (the update then puts its backup back); plan.json goes after the save. A converted list is left alone.
// Tests: test/install/list-update.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { withLock, writeJson } = require("../lib/artifacts");
const { readState } = require("../lib/state-read");
const { normalize } = require("./stories");
const { readFacts } = require("./facts");
const { cloneIdOf } = require("./clone");
const { asRead } = require("./store");
const OneList = require("./one-list");

const open = (item) => !item.resolution && !item.doneAt;
const done = (item) => item.resolution?.kind === "done";
const hashes = (ids) => ids.map((id) => `#${id}`).join(", ");

/** What must be equal in the old list with plan.json (`list`, `plan`) and in the new list (`made`): [name, before, after] */
function counts(list, plan, made) {
  const old = new Map(list.items.map((item) => [item.id, item]));
  const texts = (plan.goal?.steps || []).filter((step) => !step.story && !step.pr && !step.done && step.text).length;
  const ids = (items) => items.map((item) => item.id).sort((a, b) => a - b).join();
  const known = made.items.filter((item) => old.has(item.id));
  const homes = new Map();
  for (const track of plan.tracks.filter((one) => !one.retiredAt)) for (const id of track.stories) if (old.has(id) && !homes.has(id)) homes.set(id, track.id);
  const listed = list.batch?.ids || [];
  const batched = listed.filter((id) => old.has(id) && !old.get(id).inbox && open(old.get(id)) && !OneList.blocker(old.get(id)) && !listed.includes(old.get(id).parent));
  const wanted = new Set(batched);
  return [
    ["entries", list.items.length, made.items.length - texts],
    ["entries by number", ids(list.items), ids(known)],
    ["open stories", list.items.filter((item) => !item.inbox && open(item)).length, known.filter((item) => !item.inbox && open(item)).length],
    ["open ideas", list.items.filter((item) => item.inbox && open(item)).length + texts, made.items.filter((item) => item.inbox && open(item)).length],
    ["done stories", list.items.filter(done).length, made.items.filter(done).length],
    ["entries per track", [...homes].map(([id, track]) => `${id}:${track}`).sort().join(), made.items.filter((item) => item.track).map((item) => `${item.id}:${item.track}`).sort().join()],
    ['"needs you" notes', plan.needs.length, made.needs.length],
    ["open stories of the batch above the line, in their order", batched.join(), made.line ? OneList.aboveLine(made).filter((item) => wanted.has(item.id)).map((item) => item.id).join() : ""],
  ];
}

/** { done, all } by this format's rule: what is above the line stands for its main story, each once; its parts not.
 * A copy: countOf counts every story since format 23 (#1192) */
function countOf(list) {
  if (!list.line) return null;
  const byId = new Map(list.items.map((item) => [item.id, item]));
  const merged = new Map((list.facts || []).filter((fact) => fact.kind === "merged").map((fact) => [String(fact.story).replace(/^[a-z]-/, ""), fact.ts]));
  const since = Date.parse(list.line.at);
  const stateOf = (item) => (item.stage !== "done" && !item.resolution ? "open"
    : (item.resolution?.kind ?? "done") === "done" && Date.parse(item.doneAt || merged.get(String(item.id))) > since ? "done" : null);
  const states = [...new Set(OneList.aboveLine(list).filter(stateOf).map((item) => (byId.has(item.parent) && OneList.placed(byId.get(item.parent)) ? byId.get(item.parent) : item)))].map(stateOf);
  const done = states.filter((state) => state === "done").length;
  return { done, all: done + states.filter((state) => state === "open").length };
}

/** → the lines the update prints, or null (no list, or converted already) */
function migrate(dir, backup) {
  const file = path.join(dir, "stories.json"), planFile = path.join(dir, "plan.json");
  return withLock(file, () => {
    const stored = readState(file, null) || (fs.existsSync(planFile) ? { version: 3, next: 1, items: [], foreign: [] } : null);
    if (!Array.isArray(stored?.items)) return null;
    if (stored.version >= OneList.VERSION) { fs.rmSync(planFile, { force: true }); return null; } // a left-over plan.json is ignored
    const list = normalize(stored);
    const plan = OneList.oldPlan(dir, list);
    if (plan.unreadable) throw new Error(`plan.json does not parse (${planFile}): fix or delete it, then run update again`);
    const made = OneList.convert(list, plan);
    const wrong = counts(list, plan, made).find(([, before, after]) => before !== after);
    if (wrong) throw new Error(`the new story list differs in ${wrong[0]}: ${wrong[1]} before, ${wrong[2]} after`);
    writeJson(file, made, { flush: true });
    fs.rmSync(planFile, { force: true });
    require("./copies").baseline(dir);
    // the stages as every reader works them out: a main story whose PR and parts merged is done without a resolution
    const read = asRead(dir, made, { facts: readFacts(path.join(dir, "facts.jsonl")).facts, letter: cloneIdOf(dir) }, Date.now);
    // the rules of this format, kept in the next step's file: a main story is done with its parts
    const { stageWithParts } = require("./three-things-migration");
    const seen = Object.defineProperties({ ...read, items: read.items.map((item) => ({ ...item, stage: stageWithParts(item, read.items) })) }, { facts: { value: read.facts } });
    const count = countOf(seen);
    const openIn = (items, idea = false) => items.filter((item) => Boolean(item.inbox) === idea && open(item) && item.stage !== "done").length;
    const texts = made.items.length - list.items.length;
    const gone = [...new Set(plan.tracks.filter((one) => !one.retiredAt).flatMap((one) => one.stories))].filter((id) => !made.items.some((item) => item.id === id));
    const ideas = (list.batch?.ids || []).filter((id) => list.items.some((item) => item.id === id && item.inbox));
    const line = count ? `The line: ${openIn(OneList.aboveLine(seen))} open above it, same order; ${count.done} of ${count.all} done.` : "No line (no batch was open).";
    return [
      `Story list: ${list.items.length} entries before and after; ${openIn(seen.items)} stories and ${openIn(seen.items, true)} ideas open. ${line} Older copy: ${backup?.dir}`,
      ...(texts ? [`Typed steps without a story, now ideas: ${texts}`] : []),
      ...(gone.length ? [`Left out of the tracks, no such entry: ${hashes(gone)}`] : []),
      ...(ideas.length ? [`Listed in the batch, still ideas: ${hashes(ideas)}`] : []),
    ].join("\n");
  });
}

module.exports = { migrate };
