// Story management PR 2, the readers and the three extras (docs/specs/story-management.md, Spec values "Readers that
// change (PR2)", Test plan "PR 2 extras"): what reads steps now reads the log, an issue named only in a step is linked,
// a multi-part story's merged PR is no "merged, not moved" while a part is open, and orchestrate starts the dashboard
// silently (a fake launcher, never a real server). Pure functions; a story is the FORMAT 2 shape.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { storyProject } = require("./helpers/story-mgmt");
const { ROOT } = require("./helpers/project");

const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts));
const NOW = Date.parse("2026-11-26T12:00:00.000Z");
const ago = (hours) => new Date(NOW - hours * 3600000).toISOString();
const story = (extra) => ({ id: 1, title: "A story", stage: "building", level: "story", kind: "feature", steps: [], log: [], doneWhen: ["It works"], milestone: null, ...extra });

// ---------- readers

test("needs-you: a `later` log entry is a morning step; a morning: or later: step text is not; Inbox items stay triage items", () => {
  const { needsYou } = lib("story", "needs-you.js");
  const config = lib("lib", "config.js").withDefaults({});
  const entry = (kind) => ({ at: ago(1), by: "claude", kind, text: "pick a name" });
  const stories = [
    story({ steps: [{ id: 1, text: "morning: check the page", done: false }, { id: 2, text: "later: rename it", done: false }], log: [entry("later"), entry("decision"), entry("later"), entry("later")] }),
    story({ id: 2, title: "An idea", stage: "inbox", doneWhen: [] }),
  ];
  const { counts } = needsYou({ stories, config });
  assert.equal(counts.step, 3, "three later entries; the decision and the morning:/later: step texts do not count");
  assert.equal(counts.triage, 1);
});

test("orchestrate: news in the log is news (lastNews); a story with no news anywhere is silent", () => {
  const { leftOut } = lib("story", "orchestrate.js");
  const base = { id: 1, title: "Quiet", agent: "builder", agentAt: ago(10), steps: [{ id: 1, text: "Write it", done: false, at: ago(10) }], link: null };
  assert.deepEqual(leftOut({ stories: [story({ ...base, log: [{ at: ago(1), by: "builder", kind: "report", text: "half done" }] })], now: NOW }), [], "a log entry 1 h ago: being worked on");
  assert.deepEqual(leftOut({ stories: [story({ ...base, log: [] })], now: NOW }).map((one) => one.kind), ["agent-silent"]);
});

test("orchestrate: a merge that overrode a manual stage is a process line when it is in the log, for a day", () => {
  const { processWarnings } = lib("story", "orchestrate.js");
  const line = (hours) => story({ log: [{ at: ago(hours), by: "trickster", kind: "report", text: "auto: merged: overrode Building" }] });
  assert.deepEqual(processWarnings({ stories: [line(2)], now: NOW }), ["#1: merged: overrode Building"]);
  assert.deepEqual(processWarnings({ stories: [line(30)], now: NOW }), []);
});

test("retro gather: the playbook fixes are the `decision` log entries starting Playbook:, in the period", (t) => {
  const p = storyProject(t);
  p.ok("add", "Fix the playbook", "--kind", "fix");
  const file = path.join(p.state, "stories.json");
  const list = p.list();
  list.items[0].log = [{ at: new Date().toISOString(), by: "claude", kind: "decision", text: "Playbook: tests first" }, { at: new Date().toISOString(), by: "claude", kind: "decision", text: "Decided: not a playbook" }];
  fs.writeFileSync(file, JSON.stringify(list));
  const out = path.join(p.dir, "gathered.json");
  assert.equal(p.run("retro", "gather", "--since", "2020-01-01", "--out", out).status, 0);
  assert.deepEqual(JSON.parse(fs.readFileSync(out, "utf8")).stories.playbookFixes, [{ id: 1, text: "Playbook: tests first" }]);
});

test("dashboard story panel: the steps and the log, each text escaped", () => {
  const { stepGroups } = lib("dashboard", "lifecycle.js");
  const html = stepGroups(story({ steps: [{ id: 1, text: "Write it", done: false, stage: "building" }], log: [{ at: ago(1), by: "claude", kind: "decision", text: "Use <b>sqlite</b>" }] }));
  assert.match(html, /Write it/);
  assert.match(html, /Use &lt;b&gt;sqlite&lt;\/b&gt;/, "the log entry shows, escaped");
  assert.doesNotMatch(html, /<b>sqlite/);
  assert.doesNotMatch(stepGroups(story({ log: [{ at: ago(1), by: "claude", kind: "note", text: "Only a log" }] })), /No steps yet/, "a story with only a log shows it");
});

test("dashboard story panel: a whole 2000-code-point step shows shortened with \"…\" (#345)", () => {
  const { stepGroups } = lib("dashboard", "lifecycle.js");
  const whole = "ab😀 ".repeat(500).trim();
  const html = stepGroups(story({ steps: [{ id: 1, text: whole, done: false, stage: "building" }] }));
  assert.ok(!html.includes(whole), "not the whole text");
  assert.match(html, /…<\/li>|… <span class="faint">/, "the row's text ends with …");
});

test("part merges: the note goes to the log and the PR to mergedPrs, never a step; the story goes back to Next (#217); a Part 2 step no longer holds a merge (#313 part 5)", () => {
  const { applyFact } = lib("story", "sync.js");
  const merged = (pr) => ({ kind: "merged", by: "watcher", ts: ago(0), data: { pr, title: "First half" } });
  const first = applyFact(story({ stage: "merge", link: { pr: 10, branch: "b" }, parts: 2, mergedPrs: [], nextStep: 1 }), merged(10), NOW).item;
  assert.deepEqual([first.stage, first.mergedPrs, first.steps.length], ["todo", [10], 0]);
  assert.ok(first.log.some((one) => one.text.startsWith("part merged (PR #10); next:")), "the part merge line is a log entry");
  const open = applyFact(story({ stage: "merge", link: { pr: 10, branch: "b" }, steps: [{ id: 1, text: "Part 2: the page", done: false }], nextStep: 2 }), merged(10), NOW).item;
  assert.equal(open.stage, "done", "an open Part 2 step is a step, not a part: the merge is Done and the step gets the home question");
  assert.equal(open.steps.length, 1, "and no step was added");
  assert.equal(open.log.filter((one) => one.type === "proposal").length, 1, "one question for the open step");
  const again = applyFact(story({ stage: "todo", link: { pr: 10, branch: "b" }, parts: 2, mergedPrs: [], nextStep: 1 }), merged(10), NOW);
  assert.deepEqual(again.changes.filter((one) => one.field === "stage"), [], "already in Next: no todo->todo stage change");
  assert.ok(again.item.log.some((one) => one.text.startsWith("part merged (PR #10); next:")), "the part merge line is still logged");
});

test("area merges (#217): an open sub-story sends the merged area story back to Next; nothing left → Done", () => {
  const { applyFacts } = lib("story", "sync.js");
  const merged = { story: "1", kind: "merged", by: "watcher", ts: ago(0), data: { pr: 10, title: "First half" } };
  const area = story({ level: "main", stage: "merge", link: { pr: 10, branch: "b" } });
  const sub = (stage) => story({ id: 2, title: "A part", parent: 1, stage });
  const open = applyFacts({ version: 2, items: [area, sub("building")] }, [merged], { now: NOW }).list.items[0];
  assert.equal(open.stage, "todo", "an open sub-story: back to Next");
  assert.ok(open.log.some((one) => one.text.startsWith("part merged (PR #10); next:")), "with the part merge line in the log");
  const done = applyFacts({ version: 2, items: [area, sub("done")] }, [merged], { now: NOW }).list.items[0];
  assert.equal(done.stage, "done", "nothing left: Done, as before");
});

// ---------- extras a and b

test("issue intake: an issue named only in a step (text or details) is linked", () => {
  const { unlinkedIssues } = lib("story", "issue-intake.js");
  const issues = [71, 72, 73].map((number) => ({ number, title: `Issue ${number}`, state: "OPEN" }));
  const stories = [story({ title: "No link here", steps: [{ id: 1, text: "Fix the search (#71)", done: false }, { id: 2, text: "Short", details: "Closes issue #72 for good", done: true }] })];
  assert.deepEqual(unlinkedIssues(issues, stories).map((one) => one.text.match(/#(\d+)/)[1]), ["73"]);
});

test("orchestrate: a merged PR with a part still open is not `merged-not-moved`; the last part's is, until moved", () => {
  const { leftOut } = lib("story", "orchestrate.js");
  const pr = (number) => ({ number, state: "MERGED", headRefName: "feature/x", baseRefName: "main" });
  const kinds = (stories, prs) => leftOut({ stories, prs, now: NOW }).map((one) => one.kind);
  const link = { pr: 10, branch: "feature/x" };
  assert.deepEqual(kinds([story({ stage: "merge", link, parts: 2, mergedPrs: [] })], [pr(10)]), [], "part 1 of 2");
  assert.deepEqual(kinds([story({ stage: "merge", link, steps: [{ id: 1, text: "Part 2: the page", done: false }] })], [pr(10)]), [], "an open Part 2 step");
  assert.deepEqual(kinds([story({ stage: "merge", link: { pr: 11, branch: "feature/x" }, parts: 2, mergedPrs: [10] })], [pr(11)]), ["merged-not-moved"], "the last part");
  assert.deepEqual(kinds([story({ stage: "merge", link })], [pr(10)]), ["merged-not-moved"], "a story without parts, as before");
});

// ---------- extra c: the dashboard started silently

const VERSION = "9.9.9";
const SHA = "a".repeat(64); // the pinned copy's SHA the launcher starts from (docs/specs/switch-part-c.md, Spec values 4)
const CODE = { dir: "pinned copy", sha: SHA };
function launcher({ alive = true, answer = null, started = { pid: 777, port: 7777, url: "http://127.0.0.1:7777" } } = {}) {
  const calls = [];
  return { calls, alive: (pid) => { calls.push(["alive", pid]); return alive; }, ping: async (port) => { calls.push(["ping", port]); return answer; },
    stop: async (pid) => { calls.push(["stop", pid]); }, start: async (cwd, code) => { calls.push(["start", cwd, code]); return started; } };
}
const did = (fake, name) => fake.calls.filter(([call]) => call === name);

function dashboardFixture(t, record) {
  const p = storyProject(t);
  p.ok("add", "Seed");
  if (record) fs.writeFileSync(path.join(p.state, "dashboard.json"), JSON.stringify(record));
  return p;
}
const run = (p, fake, mode = "Normal") => lib("dashboard", "ensure.js").ensureDashboard({ main: p.main, state: p.state, mode, version: VERSION, code: CODE, launcher: fake });
const live = { pid: 4242, port: 7777, url: "http://127.0.0.1:7777", token: "t" };

test("dashboard start: none running -> started detached from the main checkout, one line with the address", async (t) => {
  const p = dashboardFixture(t);
  const fake = launcher();
  const done = await run(p, fake);
  assert.deepEqual(did(fake, "start"), [["start", p.main, CODE]]);
  assert.equal(done.action, "started");
  assert.ok(done.line.includes("http://127.0.0.1:7777") && !done.line.includes("\n"));
});

test("dashboard start: a stale pid (dead, or a pid another program now has) is replaced without stopping anything", async (t) => {
  for (const fake of [launcher({ alive: false }), launcher({ alive: true, answer: null })]) {
    const p = dashboardFixture(t, live);
    const done = await run(p, fake);
    assert.equal(did(fake, "start").length, 1);
    assert.equal(did(fake, "stop").length, 0, "a pid that is not our dashboard is never stopped");
    assert.equal(done.action, "started");
  }
});

test("dashboard start: one started from another pinned SHA is replaced", async (t) => {
  const p = dashboardFixture(t, live);
  const fake = launcher({ answer: { pid: 4242, main: p.main, version: VERSION, sha: "b".repeat(64) } });
  const done = await run(p, fake);
  assert.deepEqual(did(fake, "stop"), [["stop", 4242]]);
  assert.deepEqual(did(fake, "start"), [["start", p.main, CODE]]);
  assert.equal(done.action, "replaced");
});

test("dashboard start: one answering for another folder is never stopped; a new one is started (A4)", async (t) => {
  const p = dashboardFixture(t, live);
  const fake = launcher({ answer: { pid: 4242, main: p.dir, version: VERSION, sha: SHA } });
  const done = await run(p, fake);
  assert.equal(did(fake, "stop").length, 0);
  assert.deepEqual(did(fake, "start"), [["start", p.main, CODE]]);
  assert.equal(done.action, "started");
});

test("dashboard start: a live current one is kept (named by its address); Away starts nothing", async (t) => {
  const p = dashboardFixture(t, live);
  const fake = launcher({ answer: { pid: 4242, main: p.main, version: VERSION, sha: SHA } });
  const done = await run(p, fake);
  assert.deepEqual([did(fake, "start").length, did(fake, "stop").length, done.action], [0, 0, "kept"]);
  assert.ok(done.line.includes(live.url));
  const away = launcher();
  const skipped = await run(dashboardFixture(t), away, "Away");
  assert.deepEqual([away.calls.length, skipped.action, skipped.line], [0, "skipped", ""]);
});
