// #1192, the format 23 step (docs/specs/story-three-things-data.md, "Conversion"): the list of format 4 becomes format 5,
// ideas, stories and tracks only. convert() is pure; migrate() reads the facts, runs it under the list's lock, counts, and
// refuses when a count differs (the update then puts its backup back). The rules that say which main is done are copies of
// mains.js and spec-parts.js, kept here so that step 22 and this one stay as they were when those change.
// Tests: test/unit/three-things.test.js, test/install/three-things-update.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { withLock, writeJson } = require("../lib/artifacts");
const { readState } = require("../lib/state-read");
const { normalize } = require("./stories");
const Facts = require("./facts");
const M = require("./management");
const Waits = require("./waits");
const { isLine, isFolded } = require("./steps");
const { AGENT_REPORT, movedText } = require("./migrate-steps");
const { cloneIdOf } = require("./clone");
const { localIdOf } = require("./sync");

const VERSION = 5;
const BY = "migration";
const BEFORE = "before the update";
const GONE = ["parent", "level", "mainState", "feature", "mergedFrom", "tag", "milestone", "size", "aim", "gain", "note", "exit", "expiresAt"];
const RENAMED = { duplicate: "put into", moved: "put into", "wont-do": "dropped", parked: "dropped" };

// ---------- the old rules of main stories (mains.js, spec-parts.js, upkeep.js)

const active = (item) => item.level === "main" && item.stage !== "done";
const openFor = (list, id) => list.items.filter((item) => item.parent === Number(id) && !["done", "inbox"].includes(item.stage));

/** A main's stage as the version before showed it: its own until its PR merged, then its parts' */
function stageWithParts(item, items) {
  const own = item.stage;
  if (item.level !== "main" || item.leaf || own !== "done" || (item.resolution && !item.resolution.merged)) return own;
  const parts = items.filter((one) => one.parent === item.id).map((one) => (one.inbox || one.stage === "inbox" ? { ...one, stage: one.resolution ? "done" : "todo" } : one));
  return require("./links").groupStage(parts) || own;
}

const staleMerge = (item, pr) => item.reopenedPr != null && (pr === item.reopenedPr || pr !== item.link?.pr);

/** { any, work, pr } of a story: its merge facts (`merged`: id → facts), else the view's state of its PR */
function mergeOf(item, { merged, view }) {
  const facts = (merged.get(item.id) || []).filter((fact) => !staleMerge(item, fact.data?.pr));
  const pr = item.link?.pr;
  const seen = Boolean(pr) && view.prs?.[pr]?.state === "MERGED" && item.reopenedPr !== pr && item.specsPr !== pr;
  return {
    any: facts.length > 0 || seen,
    work: facts.length ? facts.some(Facts.isWork) : seen,
    pr: seen || facts.some((fact) => fact.data?.pr === pr || !pr),
  };
}

const isDone = (item, ctx) => Boolean(item.resolution || item.doneAt) || mergeOf(item, ctx).work;

// ---------- the conversion
const logText = (item, text, at) => { // a log entry holds 2000 characters
  for (const part of String(text).match(/[\s\S]{1,2000}/g) || []) item.log.push({ at, by: BY, type: "note", kind: "note", text: part });
};

const endedStep = (step, kind, reason, at) => ({ ...step, done: true, doneBy: BY, doneAt: at, resolution: M.resolution(kind, { reason }, BY, Date.parse(at)) });

/** Open steps that are reports go to the log: they are no line */
function moveReports(item, at) {
  item.steps = item.steps.map((step) => {
    if (!isLine(step) || isFolded(step) || !AGENT_REPORT.test(String(step.text).trim())) return step;
    for (const text of movedText(step).match(/[\s\S]{1,2000}/g) || []) item.log.push(M.reports([text], BY, at)[0]);
    return endedStep(step, "moved", "a report: moved to the story's log", at);
  });
}

/** An open part without a branch, PR or agent becomes a line of its main and is ended "put into" */
function fold(main, part, at) {
  if (part.agent || part.link?.branch || part.link?.pr) return;
  if (!main.steps.some((step) => step.from === part.id)) {
    const id = Math.max(main.nextStep || 1, ...main.steps.map((step) => step.id + 1));
    main.steps.push({ id, type: "task", text: `from #${part.id}: ${part.title}`, done: false, at, addedAt: at, from: part.id });
    main.nextStep = id + 1;
  }
  part.resolution = { kind: "put into", to: main.id, by: BY, at };
  part.doneAt = at;
  delete part.hold;
}

const end = (item, kind, fields, at) => Object.assign(item, { resolution: { kind, ...fields, at }, doneAt: at });

/** One main story, by the first row of the table that fits (a done one stays as it is) */
function decide(main, items, ctx, at) {
  if (main.resolution || main.doneAt) return;
  const kids = items.filter((one) => one.parent === main.id && !one.inbox);
  const open = kids.filter((one) => !isDone(one, ctx));
  const doneParts = kids.filter((one) => isDone(one, ctx) && (!one.resolution || ["done", "answered"].includes(one.resolution.kind)));
  const merged = mergeOf(main, ctx);
  const reopened = main.reopenedAt || main.reopenedPr || main.reopened;
  const live = main.agent || ((main.link?.branch || main.link?.pr) && !merged.pr) || ctx.agreed.has(main.id);
  if (reopened || live || main.steps.some(isLine)) return;
  const specsOnly = merged.any && !merged.work && !doneParts.length;
  if (!specsOnly && (merged.work || doneParts.length)) {
    const times = doneParts.map((one) => one.resolution?.at || one.doneAt).filter(Boolean).sort();
    end(main, "done", { ...(merged.pr && main.link?.pr ? { pr: main.link.pr, merged: true } : {}), by: "trickster" }, times.at(-1) || at);
  } else if (open.length) open.forEach((part) => fold(main, part, at));
  else if (!specsOnly) end(main, "dropped", { reason: "was a theme", by: "trickster" }, at);
}

/** A story that merged before the update and never got its end (a main with an agreed spec, a branch): done, at its last merge */
function endMerged(item, ctx, at) {
  if (item.inbox || item.resolution || !isDone(item, ctx)) return;
  const days = (ctx.merged.get(item.id) || []).filter(Facts.isWork).map((fact) => fact.ts).filter(Boolean).sort();
  end(item, "done", { ...(item.link?.pr && mergeOf(item, ctx).pr ? { pr: item.link.pr, merged: true } : {}), by: "trickster" }, item.doneAt || days.at(-1) || at);
}

/** The hold of a done story, or one whose ends are reached, goes; a wait in words is asked again after `waitDays` */
function holdOf(item, list, ctx) {
  if (!item.hold) return;
  if (isDone(item, ctx) || Waits.ends(list, item, { view: ctx.view, now: ctx.now }).ended) { delete item.hold; return; }
  if (item.after?.length || item.hold.until || item.hold.ask) return;
  const days = ctx.waitDays || 7;
  item.hold = { ...item.hold, ask: Waits.plusDays(Waits.dayOf(ctx.now, Waits.offsetOf(ctx.now)), days), days };
}

/** A list of format 4 as format 5 (the data file, "Conversion"); a new list comes back as it is */
function convert(list, context = {}) {
  if (list.version >= VERSION) return list;
  const ctx = { merged: new Map(), view: {}, agreed: new Set(), now: Date.now(), waitDays: 7, ...context };
  const at = new Date(ctx.now).toISOString();
  const items = list.items.map((item) => ({ ...item, steps: [...(item.steps || [])], log: [...(item.log || [])] }));
  const byId = new Map(items.map((item) => [item.id, item]));
  items.forEach((item) => moveReports(item, at));
  // a story that another names as its parent is a main story, also where no earlier step promoted it (#217)
  items.filter((item) => byId.has(item.parent) && !item.inbox).forEach((item) => { byId.get(item.parent).level = "main"; });
  const depth = (item, seen = new Set()) => (!byId.has(item.parent) || seen.has(item.id) ? 0 : 1 + depth(byId.get(item.parent), seen.add(item.id)));
  items.filter((item) => item.level === "main" && !item.inbox).sort((a, b) => depth(b) - depth(a) || a.id - b.id).forEach((main) => decide(main, items, ctx, at));
  items.forEach((item) => endMerged(item, ctx, at));
  for (const item of items) {
    const parent = byId.get(item.parent);
    if (parent) logText(item, `was part of #${parent.id}: ${parent.title}`, at);
    const kind = item.resolution && RENAMED[item.resolution.kind];
    if (kind) {
      const { resolution } = item;
      item.resolution = { ...resolution, kind, ...(resolution.until && !resolution.reason ? { reason: `parked until ${resolution.until}` } : {}) };
    }
  }
  for (const item of items) {
    holdOf(item, { ...list, items }, ctx);
    if (isDone(item, ctx) && item.resolution?.kind !== "put into") {
      item.steps = item.steps.map((step) => {
        if (!isLine(step)) return step;
        logText(item, `to-do ${step.id} ended ${BEFORE}: ${step.text}`, at);
        return endedStep(step, "dropped", BEFORE, at);
      });
      // no question about a step of a done story is left under "Needs you"
      if (item.needs) item.needs = item.needs.split("\n").filter((line) => !line.startsWith("Step home:")).join("\n") || null;
    }
    for (const key of ["tag", "milestone", "size", "aim", "gain"]) if (item[key] != null) logText(item, `${key}: ${item[key]}`, at);
    if (item.note) logText(item, `the user's note: ${item.note.text ?? item.note}`, at);
    if (item.mergedFrom?.length) logText(item, `merged from: ${[item.mergedFrom].flat().map((one) => `#${one.id ?? one}`).join(", ")}`, at);
    for (const key of GONE) delete item[key];
    if (item.inbox) delete item.order; // an idea has no place (normalize gives every entry a number)
  }
  const general = new Set((list.tracks || []).filter((track) => !track.retiredAt && (track.id === "general" || track.name === "General")).map((track) => track.id));
  for (const item of items) if (general.has(item.track)) delete item.track;
  const tracks = (list.tracks || []).map((track) => (general.has(track.id) ? { ...track, retiredAt: at } : track));
  return { ...list, version: VERSION, items, tracks };
}

const KINDS = ["done", "answered", "put into", "dropped"];

/** → { rows: [name, before, after] that must be equal, lines: what the update prints } */
function counts(list, made, ctx) {
  const old = list.items.map((item) => { const copy = { ...item, steps: [...item.steps], log: [...item.log] }; moveReports(copy, new Date(ctx.now).toISOString()); return copy; });
  const now = new Map(made.items.map((item) => [item.id, item]));
  const openStory = (item) => Boolean(item) && !item.inbox && !isDone(item, ctx);
  const ids = (items) => items.map((item) => item.id).sort((a, b) => a - b).join();
  const folded = old.filter((item) => !item.resolution && now.get(item.id)?.resolution?.kind === "put into");
  const parents = new Set(old.map((item) => item.parent));
  const ended = old.filter((item) => (item.level === "main" || parents.has(item.id)) && !folded.includes(item) && openStory(item) && now.get(item.id) && !openStory(now.get(item.id)));
  const lines = (items) => items.reduce((sum, item) => sum + item.steps.filter(isLine).length, 0);
  const dropped = made.items.reduce((sum, item) => sum + item.steps.filter((step) => step.resolution?.reason === BEFORE && step.doneBy === BY).length, 0);
  const kindOf = (item) => RENAMED[item.resolution?.kind] || item.resolution?.kind;
  const tally = (kinds) => KINDS.map((kind) => `${kind} ${kinds.filter((one) => one === kind).length}`).join(", ");
  const newEnds = old.filter((item) => !item.resolution && now.get(item.id)?.resolution).map((item) => now.get(item.id).resolution.kind);
  const running = old.filter((item) => openStory(item) && (item.agent || ((item.link?.branch || item.link?.pr) && !mergeOf(item, ctx).pr)));
  const work = (items) => items.map((item) => `${item.id} ${item.agent || "-"} ${item.link?.branch || "-"} ${item.link?.pr || "-"}`).join("; ");
  const before = { open: old.filter(openStory).length, ideas: old.filter((item) => item.inbox).length, lines: lines(old) };
  const after = { open: made.items.filter(openStory).length, ideas: made.items.filter((item) => item.inbox).length, lines: lines(made.items) };
  const named = folded.filter((item) => now.get(now.get(item.id).resolution.to)?.steps.some((step) => step.from === item.id));
  return {
    rows: [
      ["entries", list.items.length, made.items.length],
      ["entries by number", ids(list.items), ids(made.items)],
      ["ideas", before.ideas, after.ideas],
      ["open stories", before.open, after.open + folded.length + ended.length],
      ["lines", before.lines + folded.length, after.lines + dropped],
      ["ends by kind", tally([...old.map(kindOf), ...newEnds]), tally(made.items.map(kindOf))],
      ["parts that name their line", folded.length, named.length],
      ["running work", work(running), work(running.map((item) => now.get(item.id)).filter(openStory))],
    ],
    lines: [
      `Story list: ${list.items.length} entries before and after; ${after.open} stories and ${after.ideas} ideas open.`,
      `Open stories: ${before.open} before = ${after.open} after + ${folded.length} parts that became lines + ${ended.length} main stories ended.`,
      `Lines: ${before.lines} before + ${folded.length} parts = ${after.lines} after + ${dropped} ended "${BEFORE}".`,
      `Ended by kind: ${tally(made.items.map(kindOf))}. Running work, unchanged: ${running.map((item) => `#${item.id}`).join(", ") || "none"}.`,
    ],
  };
}

// ---------- reading the state
/** What convert() asks of the state folder. An old merge of an open story has no `files`: read once from git (`specs`: those found) */
function contextOf(dir, list, root = path.dirname(dir)) {
  const { facts } = Facts.readFacts(Facts.factsFileOf(dir));
  const letter = cloneIdOf(dir);
  const byId = new Map(list.items.map((item) => [item.id, item]));
  const mine = (fact) => localIdOf(fact, letter);
  const merged = new Map(), specs = new Set(), agreed = new Set();
  for (const fact of facts) {
    const item = byId.get(mine(fact));
    if (!item) continue;
    if (fact.kind === "spec-agreed") agreed.add(item.id);
    if (fact.kind !== "merged") continue;
    // a main's own PR with only specs is what the table asks about, also for a main of kind docs whose spec no fact names
    const read = fact.data?.files || item.resolution ? fact : Facts.withFiles(root, fact, { kind: item.level === "main" ? undefined : item.kind, own: facts.filter((one) => mine(one) === item.id) });
    if (read !== fact && read.data.files === "specs") specs.add(JSON.stringify(fact));
    merged.set(item.id, [...(merged.get(item.id) || []), read]);
  }
  const Config = require("../lib/config");
  const waitDays = Waits.waitDaysOf({ root, config: Config.loadConfig(root) || Config.withDefaults({}) });
  return { merged, agreed, specs, waitDays, view: require("./view").readView(dir), now: Waits.clock()() };
}

/** A merge found to hold only specs is written into its fact, else the next read counts it as work and closes the story */
function keepSpecs(dir, specs) {
  if (!specs.size) return;
  const file = Facts.factsFileOf(dir);
  const text = fs.readFileSync(file, "utf8").split("\n").map((line) => {
    let fact;
    try { fact = JSON.parse(line); } catch { return line; }
    return specs.has(JSON.stringify(fact)) ? JSON.stringify({ ...fact, data: { ...fact.data, files: "specs" } }) : line;
  }).join("\n");
  fs.writeFileSync(`${file}.tmp`, text);
  fs.renameSync(`${file}.tmp`, file);
}

/** → the lines the update prints, or null (no list, or converted already) */
function migrate(dir, backup) {
  const file = path.join(dir, "stories.json");
  return withLock(file, () => {
    const stored = readState(file, null);
    if (!Array.isArray(stored?.items) || stored.version >= VERSION) return null;
    const list = normalize(stored);
    const ctx = contextOf(dir, list);
    const made = module.exports.convert(list, ctx); // through the exports: the update's tests replace it
    const { rows, lines } = counts(list, made, ctx);
    const wrong = rows.find(([, before, after]) => before !== after);
    if (wrong) throw new Error(`the new story list differs in ${wrong[0]}: ${wrong[1]} before, ${wrong[2]} after`);
    keepSpecs(dir, ctx.specs);
    writeJson(file, made, { flush: true });
    require("./copies").baseline(dir);
    return [...lines, `Older copy: ${backup?.dir}`].join("\n");
  });
}

module.exports = { VERSION, convert, contextOf, migrate, active, openFor, stageWithParts };
