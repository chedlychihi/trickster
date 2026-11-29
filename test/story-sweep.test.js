// The board sweep's pure rules (docs/specs/board-sweep.md, "The four sections", "Spec values", Test plan 1-3, 8, 9's
// triage count and 10; story #283) on a fake list, nothing read from disk. The shape these tests fix (the spec names the
// sections, not their fields): sweep(list, { now, facts, session, config }) â†’ the object `story sweep --json` prints,
// { triage, rehome, quickWins, path, auto, counts: { triage, rehome, quickWins } }. A Triage or Re-home entry is the
// apply item it proposes (Spec values "Apply file": kind, id, step, exit, target, main, updatedAt) plus `ageDays`; a
// Re-home entry without `target` proposes a new Inbox item; `path.path` is planner.js rankPath's path. A section lists
// its top `sweep.perSection`; counts are all.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("./helpers/project");

const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts));
const sweep = (list, config = {}) => lib("story", "sweep.js").sweep(list, { now: NOW, facts: [], session: null, config: lib("lib", "config.js").withDefaults({ trickster: "1.0.0", ...config }) });
const NOW = Date.parse("2026-11-28T10:00:00Z");
const DAY = 86400000;
const ago = (days) => new Date(NOW - days * DAY).toISOString();
const story = (id, fields = {}) => ({ id, title: `Story ${id}`, kind: "fix", stage: "todo", level: "story", size: "M", steps: [], log: [], touchedAt: ago(1), updatedAt: ago(1), ...fields });
const idea = (id, days, fields = {}) => story(id, { stage: "inbox", title: `Idea ${id}`, touchedAt: ago(days), addedAt: ago(days), size: undefined, ...fields });
const step = (id, text, days) => ({ id, text, done: false, addedAt: ago(days), at: ago(days) });
const listOf = (...items) => ({ version: 2, items });
const ids = (entries) => entries.map((entry) => entry.id);

test("triage: each Inbox item once, oldest first with its age; a snoozed item only once its date woke it", { timeout: 10000 }, () => {
  const list = listOf(story(11), idea(30, 10), idea(31, 2), idea(32, 7, { snoozeUntil: "2099-01-01", exit: "snooze" }),
    idea(33, 5, { snoozeUntil: "2026-11-01", exit: "snooze" }), story(40, { stage: "done" }));
  const { triage, counts } = sweep(list);
  assert.deepEqual(ids(triage), [30, 33, 31], "oldest touchedAt first; #32 still snoozed, #33 woke");
  assert.deepEqual(triage.map((entry) => entry.ageDays), [10, 5, 2]);
  assert.equal(counts.triage, 3);
});

test("triage: an Inbox item naming #id is proposed as accept --story or duplicate of it, and is in Triage only", { timeout: 10000 }, () => {
  const list = listOf(story(11), idea(34, 1, { title: "Same as #11 says", size: "S" }));
  const result = sweep(list);
  const entry = result.triage.find((one) => one.id === 34);
  assert.ok(entry, "#34 in Triage");
  assert.ok(["accept", "duplicate"].includes(entry.exit) && entry.target === 11 && entry.main === undefined, `accept --story 11 or duplicate 11: ${JSON.stringify(entry)}`);
  assert.ok(!ids(result.quickWins).includes(34), "not a quick win");
  assert.ok(!ids(result.rehome).includes(34), "not a re-home");
});

test("re-home: a Done story's open step and an IDEA-pattern step get a home; a plain low stays; a report step is Auto", { timeout: 10000 }, () => {
  const list = listOf(
    story(20, { level: "main", title: "Main" }),
    story(10, { stage: "done", parent: 20, steps: [step(1, "Polish the edge", 9)] }),
    story(13, { parent: 20 }),
    story(11, { steps: [step(1, "later: try caching like #12", 6), step(2, "A plain low finding", 8), step(3, "auto: lane timing 3s", 4)] }),
    story(12),
    story(14, { steps: [step(1, "Parked: rewrite the guide", 3)] }));
  const { rehome, auto, counts } = sweep(list);
  assert.deepEqual(rehome.map((entry) => [entry.id, entry.step]), [[10, 1], [11, 1], [14, 1]], "oldest first, the plain low not listed");
  assert.deepEqual(rehome.map((entry) => entry.ageDays), [9, 6, 3]);
  assert.ok(rehome.every((entry) => entry.kind === "rehome" && entry.exit === "moved"));
  assert.deepEqual(rehome.map((entry) => entry.target), [13, 12, undefined], "same main story's open story, the #id named, else a new Inbox item");
  assert.deepEqual(auto.map((entry) => [entry.id, entry.step]), [[11, 3]], "the report line is Auto, not asked");
  assert.equal(counts.rehome, 3);
});

/** 3 waits on by one open story, 2 is leverage, 1 is S, 5 is M, 4 is L (two waiters) */
function quickList() {
  return listOf(story(1, { size: "S" }), story(2, { tag: "leverage" }), story(3), story(4, { size: "L" }), story(5),
    story(6, { stage: "building", size: "L", after: [{ id: 3 }, { id: 4 }] }), story(7, { stage: "building", size: "L", after: [{ id: 4 }] }));
}

test("quick wins: ranked by unblocks, then leverage, then the smaller estimate; at most sweep.quickWins (3)", { timeout: 10000 }, () => {
  assert.deepEqual(ids(sweep(quickList()).quickWins), [3, 2, 1]);
  assert.equal(sweep(quickList()).counts.quickWins, 3);
});

test("quick wins: never size L, however much it unblocks; sweep.quickWins 4 gives four", { timeout: 10000 }, () => {
  const wins = ids(sweep(quickList(), { sweep: { quickWins: 4 } }).quickWins);
  assert.deepEqual(wins, [3, 2, 1, 5]);
  assert.ok(!wins.includes(4));
});

test("path: the planner's path for the same list", { timeout: 10000 }, () => {
  const list = quickList();
  const planned = lib("story", "planner.js").rankPath(list, { facts: [], now: NOW }).path.map((entry) => entry.id);
  assert.deepEqual(sweep(list).path.path.map((entry) => entry.id), planned);
});

test("a section over sweep.perSection offers only its top n; the count keeps them all", { timeout: 10000 }, () => {
  const list = listOf(...[1, 2, 3, 4, 5, 6].map((n) => idea(n, 10 - n)));
  const { triage, counts } = sweep(list);
  assert.deepEqual(ids(triage), [1, 2, 3, 4], "the default 4, oldest first");
  assert.equal(counts.triage, 6);
  assert.deepEqual(ids(sweep(list, { sweep: { perSection: 2 } }).triage), [1, 2]);
});

test("config: sweep.quickWins and sweep.perSection default to 3 and 4; 0 and non-integers are refused", { timeout: 10000 }, () => {
  const { withDefaults, validateConfig } = lib("lib", "config.js");
  const base = { version: 1, trickster: "1.0.0" };
  assert.deepEqual(withDefaults(base).sweep, { quickWins: 3, perSection: 4 });
  assert.deepEqual(validateConfig({ ...base, sweep: { quickWins: 2, perSection: 6 } }), []);
  for (const bad of [{ quickWins: 0 }, { perSection: 0 }, { quickWins: 1.5 }, { perSection: "4" }]) {
    assert.ok(validateConfig({ ...base, sweep: bad }).some((line) => /sweep\./.test(line)), JSON.stringify(bad));
  }
});

test("Needs you's triage count skips a snoozed Inbox item (#224)", { timeout: 10000 }, () => {
  const { needsYou } = lib("story", "needs-you.js");
  const stories = [idea(1, 2), idea(2, 3, { snoozeUntil: "2099-01-01", exit: "snooze" })];
  assert.equal(needsYou({ stories, config: lib("lib", "config.js").withDefaults({ trickster: "1.0.0" }) }).counts.triage, 1);
});

const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\s+/g, " ");
const RETIRED = [["skills", "orchestrate", "SKILL.md"], ["skills", "orchestrate", "list.md"], ["skills", "orchestrate", "notice.md"],
  ["skills", "triage", "SKILL.md"], ["skills", "session-end", "SKILL.md"], ["skills", "orchestrate", "plan.md"]];

test("skills: the five skill files and plan.md name the sweep; no separate stale-items or plan question", { timeout: 10000 }, () => {
  for (const file of RETIRED) {
    const text = read(...file);
    assert.match(text, /\bsweep\b/i, file.join("/"));
    assert.doesNotMatch(text, /keep, snooze, merge or drop/i, `${file.join("/")}: the stale-items question is retired`);
    assert.doesNotMatch(text, /OK \/ change/, `${file.join("/")}: the plan's own question is retired`);
  }
});

// Fix round 1 (owner rulings 28-11): Auto is the agent-name prefixes only (#276's rule), unsized counts as M, the accept
// proposes a size, Needs you reads the facts, /sweep shows the planner's other parts, quick wins lead the batch.
test("auto: only an agent-name prefix (with or without trickster:) or auto:; other report-like steps are not Auto", { timeout: 10000 }, () => {
  const texts = ["builder: done", "trickster:test-writer: tests in", "auto: lane timing", "Codex run notes", "Session notes", "Your note: x"];
  const list = listOf(story(11, { steps: texts.map((text, at) => step(at + 1, text, 3)) }));
  assert.deepEqual(sweep(list).auto.map((entry) => entry.step), [1, 2, 3]);
});

test("quick wins: an unsized Next story counts as M", { timeout: 10000 }, () => {
  const list = listOf(story(1, { size: undefined }), story(2, { size: "L" }));
  assert.deepEqual(ids(sweep(list).quickWins), [1]);
});

test("triage: the accept proposal carries a size, M when the item has none", { timeout: 10000 }, () => {
  const { triage } = sweep(listOf(idea(1, 3), idea(2, 2, { size: "S" })));
  assert.deepEqual(triage.map((entry) => [entry.id, entry.exit, entry.size]), [[1, "accept", "M"], [2, "accept", "S"]]);
});

test("Needs you's triage count wakes an item snoozed on a story that got a new fact", { timeout: 10000 }, () => {
  const { needsYou } = lib("story", "needs-you.js");
  const stories = [story(5), idea(1, 2, { snoozeOn: 5, snoozeSeen: 0, exit: "snooze" })];
  const config = lib("lib", "config.js").withDefaults({ trickster: "1.0.0" });
  assert.equal(needsYou({ stories, config, facts: [{ story: "5", kind: "note", ts: ago(1) }] }).counts.triage, 1);
});

test("/sweep's Path shows Parallel now, Parked and Postponed", { timeout: 10000 }, () => {
  const config = lib("lib", "config.js").withDefaults({ trickster: "1.0.0" });
  const page = lib("dashboard", "sweep.js").sweepPage({ list: quickList(), now: NOW, facts: [], session: null, config });
  for (const name of ["Parallel now", "Parked", "Postponed"]) assert.match(page, new RegExp(name), name);
});

test("/sweep's Re-home line shows a whole 2000-code-point step shortened with \"…\" (#345)", { timeout: 10000 }, () => {
  const config = lib("lib", "config.js").withDefaults({ trickster: "1.0.0" });
  const whole = "ab😀 ".repeat(500).trim();
  const list = listOf(story(7, { stage: "done", steps: [step(1, whole, 3)] }));
  const page = lib("dashboard", "sweep.js").sweepPage({ list, now: NOW, facts: [], session: null, config });
  assert.match(page, /7<\/a>\.1 /, "the step is in Re-home");
  assert.ok(!page.includes(whole), "not the whole text");
  assert.match(page, /\.1 [^<]*… · /, "the Re-home line ends its text with …");
});

test("skills: list.md and plan.md put accepted quick wins first in the batch's ids", { timeout: 10000 }, () => {
  for (const file of [["skills", "orchestrate", "list.md"], ["skills", "orchestrate", "plan.md"]]) {
    assert.match(read(...file), /quick wins[^.]*first[^.]*batch/i, file.join("/"));
  }
});
