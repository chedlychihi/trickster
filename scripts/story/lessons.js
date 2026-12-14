// `trickster story lessons [--since <date>]` (#891, docs/specs/gate-lessons.md): the cause records of this clone, refusals that
// repeat grouped, most frequent first. Writes nothing. Tests: test/gate-lessons.test.js.
const { readCauses } = require("../lib/causes");
const { sessionStart } = require("./learn");

const MAX_GROUPS = 10, REASON = 160;
const TRAP = /agent trap\s+[`'"]([^`'"]+)[`'"]/;
const DATE = /\d{4}-\d\d-\d\d(?:[T ]\d\d:\d\d(?::\d\d(?:\.\d+)?)?Z?)?|\b\d{1,2}:\d\d(?::\d\d)?\b/g;
const PATH = /(?:[A-Za-z]:[\\/]|[\\/]|\.{1,2}[\\/]|~[\\/])[^\s;,)"'`]*|[\w.-]+(?:[\\/][\w.-]+){2,}/g;
const QUOTE = /`[^`]*`|"[^"]*"|(?<!\w)'[^']*'/g;
const SHA = /\b(?=[0-9a-f]*\d)[0-9a-f]{7,}\b/gi;

/** The reason with one mark each for quoted text (not right after `agent trap `), dates, paths, `#n` and shas; cut at the first `;` */
function normalize(reason) {
  return String(reason)
    .replace(QUOTE, (match, at, whole) => (whole.slice(0, at).endsWith("agent trap ") ? match : "<quote>"))
    .replace(DATE, "<date>").replace(PATH, "<path>").replace(/#\d+/g, "<#>").replace(SHA, "<sha>")
    .split(";")[0].trim();
}

/** Pure: the groups of `lessonMin` or more records without a `lanes` field, most frequent first, each with the newest record's text */
function group(records, lessonMin) {
  const groups = new Map();
  for (const record of records) {
    if (record.lanes) continue;
    const key = `${record.command}\0${normalize(record.reason)}`;
    const one = groups.get(key) || { count: 0, command: record.command, at: -Infinity, reason: "" };
    one.count += 1;
    if (record.ms >= one.at) Object.assign(one, { at: record.ms, reason: String(record.reason) });
    groups.set(key, one);
  }
  return [...groups.values()].filter((one) => one.count >= lessonMin).sort((a, b) => b.count - a.count || b.at - a.at); // a tie: the newest first
}

const stamp = (ms) => {
  const d = new Date(ms), two = (n) => String(n).padStart(2, "0");
  return `${two(d.getDate())}-${two(d.getMonth() + 1)} ${two(d.getHours())}:${two(d.getMinutes())}`;
};

function run(rest, { store, out, err }) {
  const at = rest.indexOf("--since");
  const since = at < 0 ? sessionStart(store) : Date.parse(rest[at + 1]);
  if (!Number.isFinite(since)) { err("trickster story lessons: --since needs a date"); return 1; }
  const config = store.config;
  const name = config.work ? require("../lib/workflow-mode").profileName(store.root, config) : "normal";
  const lessonMin = config.work?.profiles?.[name]?.lessonMin ?? 2;
  if (lessonMin === 0) { out(`Gate lessons are off (work.profiles.${name}.lessonMin is 0)`); return 0; }
  const records = readCauses(store.root).map((record) => ({ ...record, ms: Date.parse(record.at) })).filter((record) => record.ms >= since);
  out(`Refusals since ${stamp(since)}: ${records.filter((record) => !record.lanes).length}, at least`);
  const shown = group(records, lessonMin).slice(0, MAX_GROUPS);
  if (!shown.length) out("No refusal repeated");
  for (const one of shown) {
    const trap = TRAP.exec(one.reason);
    out(`${one.count}x ${one.command}: ${one.reason.slice(0, REASON)}${trap ? ` [told: trap ${trap[1]}]` : ""}`);
  }
  return 0;
}

module.exports = { run, group, normalize };
