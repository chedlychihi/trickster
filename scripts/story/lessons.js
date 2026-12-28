// `trickster story lessons [--since <date>]` (#891): the cause records of this clone, refusals that
// repeat grouped, most frequent first; below them the causes reviewers record and the marked lesson lines (#982), which
// review-notes.js hands to a reviewer. Writes nothing. Tests: test/codex/gate-lessons.test.js, test/story/lessons-causes.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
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

const CAUSES_SINCE = Date.parse("2026-12-28"); // verdicts before the day this landed are not counted
const MAX_ASKED = 3;
const MARK = /\(lesson: (.+?), (\d{4}-\d\d-\d\d)\)/g;
const clean = (text) => String(text).replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu, " ").trim();
const clip = (text) => clean(text).slice(0, 300);
/** A lesson line cut to the same length, its mark kept: the text before it is cut */
const clipLine = (line, mark) => (clip(line).includes(clean(mark)) ? clip(line) : `${clean(line).slice(0, Math.max(0, 299 - clean(mark).length))} ${clean(mark)}`);

function lessonMinOf(store) {
  const config = store.config;
  const name = config.work ? require("../lib/workflow-mode").profileName(store.root, config) : "normal";
  return { name, lessonMin: config.work?.profiles?.[name]?.lessonMin ?? 2 };
}

const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1 << 24, timeout: 10000 });

/** The marked lines of the main checkout's tracked rule files: cause (lowercased) → its newest line. `unread`: why git could not list them */
function marks(main, team) {
  const found = new Map();
  const paths = ["CLAUDE.md", "docs/rules", ".claude/rules", ...(team ? [team] : [])];
  let files = [];
  try { files = git(main, "ls-files", "-z", "--", ...paths).split("\0").filter(Boolean); } catch (unread) { return { found, paths, unread }; }
  for (const file of files) {
    let text = "";
    try {
      const full = path.join(main, file);
      if (!fs.lstatSync(full).isFile()) continue; // a tracked link may lead out of the project
      text = fs.readFileSync(full, "utf8");
    } catch { continue; }
    for (const line of text.split(/\r?\n/)) {
      for (const [mark, cause, date] of line.matchAll(MARK)) {
        const key = clip(cause).toLowerCase();
        if (!(found.get(key)?.date >= date)) found.set(key, { cause: clip(cause), date, file, text: clipLine(line, mark) });
      }
    }
  }
  return { found, paths };
}

/** Did the reviewed commit already hold the line with its date? A commit that cannot be read: no */
function held(main, sha, line, paths) {
  if (!/^[0-9a-f]{7,40}$/i.test(String(sha))) return false;
  try { git(main, "grep", "-q", "-i", "-F", "-e", `(lesson: ${line.cause}, ${line.date})`, sha, "--", ...paths); return true; } catch { return false; }
}

/** Every counted cause and lesson line: { cause, stories, line?, open, back, ask }, most stories first.
 * `back` costs one git call for each reviewed commit, so only the command asks for it, never the reviewer's start hook. */
function causesOf(store, lessonMin, { back: checkBack, unread: onUnread } = {}) {
  const main = require("../lib/main-checkout").mainCheckout(store.root);
  const { found, paths, unread } = marks(main, store.config.playbook?.team);
  if (unread) onUnread?.(unread);
  const { classesOf } = require("./fact-lines"), { CALL } = require("../ship/accept"), { localIdOf } = require("./sync");
  const causes = new Map();
  const of = (key, cause) => causes.get(key) || causes.set(key, { cause, findings: [] }).get(key);
  for (const fact of require("./facts").readFacts(store.factsFile).facts) {
    const at = Date.parse(fact.ts), id = localIdOf(fact, store.clone());
    if (fact.kind !== "verdict" || id === null || !(at >= CAUSES_SINCE)) continue;
    for (const name of classesOf([].concat(fact.data?.classes || []))) {
      if (name.toLowerCase().includes(CALL)) continue;
      of(clip(name).toLowerCase(), clip(name)).findings.push({ id, at, sha: fact.data.sha });
    }
  }
  for (const [key, line] of found) of(key, line.cause);
  const { ownersAnswer } = require("./log-types");
  const items = new Map(store.read().items.map((item) => [item.id, item]));
  const noAt = (key, ids) => Math.max(-Infinity, ...ids.flatMap((id) => (items.has(id) ? store.whole(items.get(id)).log || [] : []))
    .filter((entry) => ownersAnswer(entry) && /^no lesson:\s*(.*?)[\s.]*$/i.exec(entry.text || "")?.[1].toLowerCase() === key)
    .map((entry) => Date.parse(entry.at)));
  const all = [...causes].map(([key, { cause, findings }]) => {
    const stories = [...new Set(findings.map((one) => one.id))].sort((a, b) => a - b);
    const line = found.get(key);
    const no = noAt(key, stories);
    const since = findings.filter((one) => one.at > no);
    // a marked line is the yes: only a break on a commit that holds it brings the cause back
    // a commit reviewed before the line's date cannot hold it (a day of slack for time zones)
    const shas = checkBack && line ? new Set(since.filter((one) => one.at >= Date.parse(line.date) - 86400e3).map((one) => one.sha)) : [];
    const back = [...shas].some((sha) => held(main, sha, line, paths));
    return { cause, stories, line, back, open: !line && stories.length >= lessonMin && since.length > 0 };
  }).sort((a, b) => b.stories.length - a.stories.length);
  for (const one of all.filter((one) => one.open || one.back).slice(0, MAX_ASKED)) one.ask = true;
  return all;
}

function printCauses(store, lessonMin, out) {
  const unread = () => out("Lesson lines could not be read (git ls-files failed)");
  for (const one of causesOf(store, lessonMin, { back: true, unread })) {
    const count = `${one.stories.length} ${one.stories.length === 1 ? "story" : "stories"}`;
    const parts = [[count, ...one.stories.map((id) => `#${id}`)].join(" "), one.line && `line in ${one.line.file} (${one.line.date})`,
      one.open && "open", one.back && "came back", one.ask && "ask"];
    out(`Cause ${one.cause}: ${parts.filter(Boolean).join(", ")}`);
    if (one.line) out(`  ${one.line.text}`);
  }
}

function run(rest, { store, out, err }) {
  const at = rest.indexOf("--since");
  const since = at < 0 ? sessionStart(store) : Date.parse(rest[at + 1]);
  if (!Number.isFinite(since)) { err("trickster story lessons: --since needs a date"); return 1; }
  const { name, lessonMin } = lessonMinOf(store);
  if (lessonMin === 0) { out(`Gate lessons are off (work.profiles.${name}.lessonMin is 0)`); return 0; }
  const records = readCauses(store.root).map((record) => ({ ...record, ms: Date.parse(record.at) })).filter((record) => record.ms >= since);
  out(`Refusals since ${stamp(since)}: ${records.filter((record) => !record.lanes).length}, at least`);
  const shown = group(records, lessonMin).slice(0, MAX_GROUPS);
  if (!shown.length) out("No refusal repeated");
  for (const one of shown) {
    const trap = TRAP.exec(one.reason);
    out(`${one.count}x ${one.command}: ${one.reason.slice(0, REASON)}${trap ? ` [told: trap ${trap[1]}]` : ""}`);
  }
  printCauses(store, lessonMin, out);
  return 0;
}

module.exports = { run, group, normalize, lessonMinOf, causesOf };
