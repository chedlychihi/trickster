// #1142 Part E (docs/specs/workflow-gaps-run-21-12-hook-caller-iden.md values 11, 12): the open stories related to a main story, found by
// a shared `## Touches` file (planner.clashesOf over specSources), 3 or more shared title words after a stop list (learn-apply `words`) or
// the same track (tracks.js). One table, at most ROWS rows, strongest first. Glue only: no agent, no gh call, writes nothing but the
// duplicate close of an unattended run (applyDuplicates, the existing resolve path). Tests: test/story/gaps-run-21-12-related.test.js.
const { isOpen, clashesOf, shortName } = require("./planner");
const { specSources } = require("./specs");
const { words } = require("./learn-apply");

const ROWS = 5;
const MIN_WORDS = 3;
const SAME = 0.8; // a duplicate shares this much of the shorter title's words
const STOP = new Set(["story", "spec", "gaps", "part", "fix", "workflow", "trickster", "with", "that", "when"]);
const HEADER = ["| story | why related (shared file / same words / same track) | proposed action (resolve duplicate / take in as part / leave) |", "|---|---|---|"];

const wordsOf = (item) => new Set([...words(item.title)].filter((word) => !STOP.has(word)));
const doneSteps = (item) => (item.steps || []).filter((step) => step.done).length;
const busy = (item, working) => doneSteps(item) > 0 || Boolean(item.link?.pr || item.link?.branch || item.hold || item.resolution) || working.failed !== undefined || working.has(item.id) || working.begun.has(item.id);
/** the local ids of stories with an agent started and not stopped; `begun`: with a tests-written or built fact (#1184) */
function runningOf(store) {
  const on = new Set();
  on.begun = new Set();
  try {
    for (const fact of require("./facts").readFacts(store.factsFile).facts) {
      const id = Number(String(fact.story).replace(/^[a-z]-/, ""));
      if (["tests-written", "built"].includes(fact.kind)) on.begun.add(id);
      else if (["agent-started", "agent-resumed", "codex-started"].includes(fact.kind)) on.add(id);
      else if (["agent-stopped", "codex-stopped"].includes(fact.kind)) on.delete(id);
    }
  } catch (error) { on.failed = error.message; } // unread facts: every story counts as busy (fails closed)
  return on;
}
const cell = (text) => String(text).replace(/\|/g, "/").replace(/\s+/g, " ").trim();

/** → [{ id, title, why, tier, action }] strongest first (a file 3, words 2, a track 1), at most ROWS; [] when the store, git or the plan cannot be read */
function relatedOf(store, main) {
  const list = store.read();
  const open = list.items.filter(isOpen).filter((one) => one.id !== main.id && one.parent !== main.id && main.parent !== one.id);
  if (!open.length) return [];
  let specs = null;
  try { specs = specSources(store, [main, ...open], { budgetMs: 8000 }); } catch { specs = null; }
  let track = null;
  try {
    const Tracks = require("./tracks"), plan = Tracks.readPlan(store.dir);
    track = plan.unreadable ? null : Tracks.activeOf(plan).find((one) => one.stories.includes(main.id)) || null;
  } catch { track = null; }
  const mine = wordsOf(main), working = runningOf(store);
  const rows = open.flatMap((one) => {
    const why = [];
    const files = specs ? clashesOf([{ id: main.id }, { id: one.id }], specs, { version: store.config?.version ?? 0, shared: store.config?.planner?.sharedFiles || [] }).flatMap((clash) => clash.files) : [];
    if (files.length) why.push(`shared file ${files[0]}${files.length > 1 ? ` (+${files.length - 1})` : ""}`);
    const theirs = wordsOf(one), both = [...theirs].filter((word) => mine.has(word));
    if (both.length >= MIN_WORDS) why.push(`same words ${both.slice(0, 4).join(", ")}`);
    if (track?.stories.includes(one.id)) why.push(`same track ${cell(track.name)}`);
    if (!why.length) return [];
    // a duplicate shares SAME of BOTH word sets (a subset title is a part, not a copy) and MIN_WORDS words; the one closed is free: no PR, agent, hold, resolution or step done; main is never closed
    const duplicate = both.length >= MIN_WORDS && both.length / mine.size >= SAME && both.length / theirs.size >= SAME && !busy(one, working);
    return [{ id: one.id, title: one.title, why: why.join("; "), tier: files.length ? 3 : both.length >= MIN_WORDS ? 2 : 1, duplicate,
      action: duplicate ? "resolve duplicate" : files.length ? "take in as part" : "leave" }];
  });
  return rows.sort((a, b) => b.tier - a.tier || a.id - b.id).slice(0, ROWS);
}

/** The table lines of `rows` (none: no lines) */
const tableOf = (rows) => (rows.length ? ["Related open stories: the Q&A round decides each action", ...HEADER, ...rows.map((row) => `| #${row.id} ${cell(shortName(row.title))} | ${cell(row.why)} | ${row.action} |`)] : []);

/** Prints the table for a main story (level main); never throws and never fails the command; returns the rows */
function print(store, ref, out) {
  try {
    const main = typeof ref === "object" ? ref : store.read().items.find((one) => String(one.id) === String(ref));
    if (main?.level !== "main") return [];
    const rows = relatedOf(store, main);
    tableOf(rows).forEach((line) => out(line));
    return rows;
  } catch { return []; }
}

/** An unattended run closes the rows proposed as a duplicate (`resolve <id> duplicate --to <main>`) with a note; the rest stays in the report */
function applyDuplicates(store, main, rows, out) {
  const facts = require("./facts").readFacts(store.factsFile).facts, S = require("./stories"), M = require("./management");
  for (const row of rows.filter((one) => one.duplicate)) {
    const done = store.change((list) => require("./resolve").resolve(list, String(row.id), "duplicate", { to: main.id, wordsDuplicate: true }, { by: "claude", now: store.now(), facts, clone: store.clone() }));
    if (done.error) { out(`not closed: #${row.id} is a duplicate of #${main.id}: ${done.error}`); continue; }
    store.change((list) => S.withItem(list, row.id, (item) => M.logEntry(item, "note", `closed as a duplicate of #${main.id} by the unattended spec run`, { now: store.now() }), { now: store.now() }));
    out(`closed #${row.id} as a duplicate of #${main.id}`);
  }
  rows.filter((one) => !one.duplicate).forEach((row) => out(`left for the report: #${row.id} (${row.action})`));
}

module.exports = { relatedOf, tableOf, print, applyDuplicates, STOP };
