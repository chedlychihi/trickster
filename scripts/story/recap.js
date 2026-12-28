// #1010 (docs/specs/recap.md): what is new and what it does for the user. One recap line a story (`recap` on the story) and
// the recap of the merged ones, printed by script: Markdown tables, columns in a terminal. `<state>/recap.json` { recapAt }: what `--next` showed last.
// Tests: test/story/recap.test.js.
const path = require("node:path");
const { readJson, writeJson, withLock } = require("../lib/artifacts");
const { find } = require("./stories");
const { mergedSince, sincePoint, storeLines } = require("./changes");

const GROUPS = { new: "New", better: "Better", fixed: "Fixed" };
const MOST = 12;
const NAME = 40, SENTENCE = 90;
const COLUMNS = 80; // a terminal whose width is not known
const DAYS = ["Sun", "Mon", "Tues", "Wednes", "Thurs", "Fri", "Satur"];
const WRITE = 'trickster story recap <id> new|better|fixed "<name, 1 to 5 words>" "<what is new and what you get>"';

const two = (n) => String(n).padStart(2, "0");
const date = (at) => `${two(new Date(at).getDate())}-${two(new Date(at).getMonth() + 1)}`;

/** Why a text is refused, else null */
function refusal(text, most) {
  if (!text.trim()) return "is empty";
  if ([...text].length > most) return `is over ${most} characters`;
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

/** A title's short name: its words before the first colon, comma or bracket when there are two, else its first five */
function shortName(title) {
  const wordsOf = (value) => value.split(/\s+/).filter(Boolean);
  let words = wordsOf(String(title).split(/[:,([{]/)[0]);
  if (words.length < 2) words = wordsOf(String(title)).slice(0, 5);
  while (words.length > 1 && [...words.join(" ")].length > NAME) words.pop();
  return [...words.join(" ")].slice(0, NAME).join("").replace(/[\s:;,.([{-]+$/, "");
}

/** A Markdown table cell: nothing breaks the row, words in backticks stay code */
const cell = (value) => String(value).replace(/\s+/g, " ").split(/(`[^`]*`)/)
  .map((part, at) => part.replace(at % 2 ? /\|/g : /[\\|<*[]/g, "\\$&")).join("");

/** `value` in lines of at most `room` characters, cut at words; a longer word is cut */
function wrap(value, room) {
  const lines = [];
  let line = [];
  for (let word of String(value).split(/\s+/).filter(Boolean).map((one) => [...one])) {
    if (line.length && line.length + 1 + word.length > room) { lines.push(line.join("")); line = []; }
    for (; word.length > room; word = word.slice(room)) lines.push(word.slice(0, room).join(""));
    line = line.length ? [...line, " ", ...word] : word;
  }
  return [...lines, line.join("")];
}

/** Two aligned columns under each head; a long one goes on under itself */
function columnsOf(groups, width) {
  const left = Math.min(Math.max(...groups.flatMap(([, list]) => list.map(([name]) => [...name].length))), Math.floor(width * 0.4));
  const room = Math.max(10, width - left - 4);
  return groups.flatMap(([head, list]) => ["", head, ...list.flatMap(([name, gives]) => {
    const names = wrap(name, left), texts = wrap(gives, room);
    return Array.from({ length: Math.max(names.length, texts.length) }, (_, i) =>
      `  ${names[i] || ""}${" ".repeat(left - [...(names[i] || "")].length)}  ${texts[i] || ""}`.trimEnd());
  })]);
}

/** The recap of these entries, Markdown, or columns for a terminal; none: one line with the last merge */
function text(store, entries, since, { all = false, period = "", terminal = false, columns } = {}) {
  const head = `${DAYS[new Date(since).getDay()]}day ${date(since)}`;
  const tail = [require("./first-try").line(store), require("./gap-place").countsLine(store, since)].filter(Boolean).flatMap((line) => ["", line]);
  if (!entries.length) {
    const last = mergedStories(store)[0];
    return [`Nothing merged since ${head}${last ? `, last merge ${date(last.at)}` : ""}`, ...tail].join("\n");
  }
  const of = (kind) => entries.filter(({ item }) => item.recap?.kind === kind);
  const { localIdOf } = require("./sync");
  const standing = new Set(require("./facts").readFacts(store.factsFile).facts.filter((fact) => fact.kind === "look-standing").map((fact) => localIdOf(fact, store.clone())));
  const fixes = all ? 0 : of("fixed").length;
  let room = all ? Infinity : MOST;
  let more = 0;
  const groups = [];
  for (const [kind, group] of [...Object.entries(GROUPS), [null, "Not described yet"]]) {
    if (kind === "fixed" && !all) continue;
    const list = kind ? of(kind) : entries.filter(({ item }) => !item.recap);
    const shown = list.slice(0, room);
    room -= shown.length;
    more += list.length - shown.length;
    if (shown.length) groups.push([group, shown.map(({ item }) => {
      const [what, gives] = item.recap ? [item.recap.what, item.recap.gives] : [shortName(item.title), ""];
      return [what, standing.has(item.id) ? `${gives} (merged on your standing yes)`.trim() : gives]; // #1328 value 9
    })]);
  }
  const rest = [fixes ? `${fixes} small fix${fixes > 1 ? "es" : ""}` : "", more ? `${more} more` : ""].filter(Boolean).join(" and ");
  const command = ["/recap", period, "all"].filter(Boolean).join(" ");
  if (terminal) {
    return [`New since ${head}`, ...(groups.length ? columnsOf(groups, columns || COLUMNS) : []), ...(rest ? ["", `Also ${rest}: ${command}`] : []), ...tail].join("\n");
  }
  return [`**New since ${head}**`,
    ...groups.flatMap(([group, list]) => ["", `| ${group} | What you get |`, "|---|---|", ...list.map(([name, gives]) => `| **${cell(name)}** | ${cell(gives)} |`)]),
    ...(rest ? ["", `*Also ${rest}: \`${command}\`*`] : []), ...tail].join("\n");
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
  return entries.length ? ["", ...text(store, entries, from).split("\n"), ""] : []; // a table ends only at a blank line
}

/** #1294, #1375: a line covers the story's first pull request, also one merged after it was saved; a second one merged
 *  after the line needs a new one. `merges`: the story's merged facts */
function covered(item, merges) {
  if (!item.recap) return false;
  const first = new Map();
  for (const fact of merges) first.set(fact.data?.pr, Math.min(first.get(fact.data?.pr) ?? Infinity, Date.parse(fact.ts)));
  return ![...first.values()].sort((a, b) => a - b).slice(1).some((at) => at > Date.parse(item.recap.at));
}

/** `--next`: what merged since the last one; its time moves only after a whole recap is printed (a crash shows it twice) */
function next(store, shape, out) {
  if (onRequest(store, store.root)) { out('recap is "ask": nothing comes by itself (/recap shows it)'); return 0; }
  const file = path.join(store.dir, "recap.json");
  return withLock(store.file, () => { // two sessions at once: the second shows only what is new
    const now = store.now();
    const saved = readJson(file)?.recapAt;
    const since = Number.isNaN(Date.parse(saved)) ? sincePoint("24h", { now }) : saved;
    const entries = mergedStories(store, since);
    const all = mergedSince(require("./facts").readFacts(store.factsFile).facts, undefined, store.clone());
    const long = ({ kind, what, gives }) => kind !== "fixed" && ([...what].length > NAME || [...gives].length > SENTENCE);
    const missing = entries.filter(({ item }) => !covered(item, all.get(item.id)) || long(item.recap));
    if (missing.length) { out(missing.map(({ item }) => WRITE.replace("<id>", item.id)).join("\n")); return 0; }
    out(text(store, entries, since, shape));
    writeJson(file, { recapAt: new Date(now).toISOString() });
    return 0;
  });
}

/** `trickster story recap [<id> <kind> "<what>" "<gives>" | --next | --since <…>] [--all]` → exit code */
function run(rest, { store, out, err, local, terminal, columns }) {
  const fail = (line) => { err(line); return 1; };
  if (rest.length && !rest[0].startsWith("--")) {
    const [ref, kind, what = "", gives = ""] = rest;
    const id = local(ref);
    if (id.error) return fail(id.error);
    if (!Object.hasOwn(GROUPS, kind) || rest.length !== 4) return fail(`Usage: ${WRITE} (the kinds: new, better, fixed)`);
    for (const [name, value, most] of [["name", what, NAME], ["what is new and what you get", gives, SENTENCE]]) {
      const why = refusal(value, most);
      if (why) return fail(`"${name}" ${why}: plain words, without numbers or file names`);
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
  const shape = { all: rest.includes("--all"), terminal, columns };
  if (rest.includes("--next")) return next(store, shape, out);
  const at = rest.indexOf("--since");
  const since = sincePoint(at < 0 ? "24h" : rest[at + 1], { session: require("./handoffs").readSession(store.dir), now: store.now() });
  if (!since) return fail(`trickster story recap: --since takes a date (2026-11-10), 24h, 7d or handoff, not "${rest[at + 1] ?? ""}"`);
  out(text(store, mergedStories(store, since), since, { ...shape, period: at < 0 ? "" : rest[at + 1] }));
  return 0;
}

module.exports = { covered, run, returnLines, mergedStories, cell, shortName, NAME, WRITE };
