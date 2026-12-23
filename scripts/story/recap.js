// #1010 (docs/specs/recap.md): what is new and what it does for the user. One recap line a story (`recap` on the story) and
// the recap of the merged ones, printed by script. `<state>/recap.json` { recapAt }: what `--next` showed last.
// Tests: test/story/recap.test.js.
const path = require("node:path");
const { readJson, writeJson, withLock } = require("../lib/artifacts");
const { find } = require("./stories");
const { mergedSince, sincePoint, storeLines } = require("./changes");

const GROUPS = { new: "New", better: "Better", fixed: "Fixed" };
const MOST = 12;
const TEXT = 140;
const DAYS = ["Sun", "Mon", "Tues", "Wednes", "Thurs", "Fri", "Satur"];
const WRITE = 'trickster story recap <id> new|better|fixed "<what is new>" "<what it does for the user>"';

const two = (n) => String(n).padStart(2, "0");
const date = (at) => `${two(new Date(at).getDate())}-${two(new Date(at).getMonth() + 1)}`;

/** Why a text is refused, else null */
function refusal(text) {
  if (!text.trim()) return "is empty";
  if ([...text].length > TEXT) return `is over ${TEXT} characters`;
  if (/[\u0000-\u001f\u007f\u2028\u2029]/.test(text)) return "has a line break";
  if (/#\d|\bPR\s*#?\d/i.test(text)) return "names a story or pull request number";
  if (text.includes("\\")) return "has a backslash";
  return text.split(/\s+/).some((word) => /\/.*\.[a-z][a-z0-9]{0,7}$/i.test(word.replace(/[^a-z0-9]+$/i, ""))) ? "names a file" : null;
}

/** The merged stories since a point, newest merge first → [{ item, at }] */
function mergedStories(store, since) {
  const { facts } = require("./facts").readFacts(store.factsFile);
  const byId = new Map(store.read().items.map((item) => [item.id, item]));
  return [...mergedSince(facts, since, store.clone())].filter(([id]) => byId.has(id))
    .map(([id, merges]) => ({ item: byId.get(id), at: Math.max(...merges.map((fact) => Date.parse(fact.ts))) }))
    .sort((a, b) => b.at - a.at);
}

/** The recap's text of these entries; none: one line with the last merge */
function text(store, entries, since, all) {
  const head = `${DAYS[new Date(since).getDay()]}day ${date(since)}`;
  if (!entries.length) {
    const last = mergedStories(store)[0];
    return `Nothing merged since ${head}${last ? `, last merge ${date(last.at)}` : ""}`;
  }
  const of = (kind) => entries.filter(({ item }) => item.recap?.kind === kind);
  const fixes = of("fixed");
  const groups = [...Object.entries(GROUPS).map(([kind, name]) => [name, kind === "fixed" && !all ? [] : of(kind)]),
    ["Not described yet", entries.filter(({ item }) => !item.recap)]];
  const lines = [`Recap since ${head}`, ""];
  let room = all ? Infinity : MOST;
  let more = 0;
  for (const [name, list] of groups) {
    const shown = list.slice(0, room);
    room -= shown.length;
    more += list.length - shown.length;
    if (name === GROUPS.fixed && !all && fixes.length) lines.push(name, `  ${fixes.length} small fix${fixes.length > 1 ? "es" : ""} (--all shows them)`);
    else if (shown.length) lines.push(name, ...shown.flatMap(({ item }) => (item.recap ? [`  ${item.recap.what}`, `    ${item.recap.gives}`] : [`  ${item.title}`])));
  }
  if (more) lines.push(`  and ${more} more`);
  return lines.join("\n");
}

/** The work profile's knob `recap`: nothing comes by itself */
const onRequest = (store, cwd) => require("../lib/workflow-mode").profileOf(cwd, store.config).recap === "ask";

/** The recap in the return from Away (orchestrate.js); with `ask`, the list of merges as before */
function returnLines(store, from, cwd) {
  if (onRequest(store, cwd)) {
    const merged = storeLines(store, from).filter((line) => line.startsWith("  - ")).map((line) => `  - ${line.slice(4)}`);
    return merged.length ? ["Merged:", ...merged] : [];
  }
  const entries = mergedStories(store, from);
  return entries.length ? text(store, entries, from, false).split("\n") : [];
}

/** `--next`: what merged since the last one; its time moves only after a whole recap is printed (a crash shows it twice) */
function next(store, all, out) {
  if (onRequest(store, store.root)) { out('recap is "ask": nothing comes by itself (/recap shows it)'); return 0; }
  const file = path.join(store.dir, "recap.json");
  return withLock(store.file, () => { // two sessions at once: the second shows only what is new
    const now = store.now();
    const saved = readJson(file)?.recapAt;
    const since = Number.isNaN(Date.parse(saved)) ? sincePoint("24h", { now }) : saved;
    const entries = mergedStories(store, since);
    const missing = entries.filter(({ item, at }) => !item.recap || Date.parse(item.recap.at) < at); // a later pull request needs a new line
    if (missing.length) { out(missing.map(({ item }) => WRITE.replace("<id>", item.id)).join("\n")); return 0; }
    out(text(store, entries, since, all));
    writeJson(file, { recapAt: new Date(now).toISOString() });
    return 0;
  });
}

/** `trickster story recap [<id> <kind> "<what>" "<gives>" | --next | --since <…>] [--all]` → exit code */
function run(rest, { store, out, err, local }) {
  const fail = (line) => { err(line); return 1; };
  if (rest.length && !rest[0].startsWith("--")) {
    const [ref, kind, what = "", gives = ""] = rest;
    const id = local(ref);
    if (id.error) return fail(id.error);
    if (!Object.hasOwn(GROUPS, kind) || rest.length !== 4) return fail(`Usage: ${WRITE} (the kinds: new, better, fixed)`);
    for (const [name, value] of [["what is new", what], ["what it does for the user", gives]]) {
      const why = refusal(value);
      if (why) return fail(`"${name}" ${why}: one plain sentence, without numbers or file names`);
    }
    const done = store.change((list) => {
      const found = find(list, id.id);
      if (found.error) return { status: 404, error: found.error };
      const recap = { kind, what, gives, at: new Date(store.now()).toISOString() };
      return { status: 200, list: { ...list, items: list.items.map((item) => (item.id === found.item.id ? { ...item, recap } : item)) } };
    });
    if (done.error) return fail(done.error);
    out(`#${id.id} recap line saved`);
    return 0;
  }
  const all = rest.includes("--all");
  if (rest.includes("--next")) return next(store, all, out);
  const at = rest.indexOf("--since");
  const since = sincePoint(at < 0 ? "24h" : rest[at + 1], { session: require("./handoffs").readSession(store.dir), now: store.now() });
  if (!since) return fail(`trickster story recap: --since takes a date (2026-11-10), 24h, 7d or handoff, not "${rest[at + 1] ?? ""}"`);
  out(text(store, mergedStories(store, since), since, all));
  return 0;
}

module.exports = { run, returnLines };
