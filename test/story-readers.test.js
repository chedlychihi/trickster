// Story management PR 2, the readers and the three extras (docs/specs/story-management.md, Spec values "Readers that
// change (PR2)", Test plan "PR 2 extras"): what reads steps now reads the log, an issue named only in a step is linked,
// a multi-part story's merged PR is no "merged, not moved" while a part is open, and orchestrate starts the dashboard
// silently (a fake launcher, never a real server). Pure functions; a story is the FORMAT 2 shape.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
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

test("a merge closes its story; open steps retain one home question", () => {
  const { applyFact } = lib("story", "sync.js");
  const { stageOf } = lib("story", "stages.js"); // derived since #438 Fix 7: the merged fact writes the resolution
  const merged = (pr) => ({ kind: "merged", by: "watcher", ts: ago(0), data: { pr } });
  const first = applyFact(story({ stage: "merge", link: { pr: 10, branch: "b" } }), merged(10), NOW).item;
  assert.deepEqual([stageOf(first), first.resolution.pr, first.steps.length], ["done", 10, 0]);
  const open = applyFact(story({ stage: "merge", link: { pr: 10, branch: "b" }, steps: [{ id: 1, type: "task", serves: 1, text: "Build the page", done: false }], nextStep: 2 }), merged(10), NOW).item;
  assert.equal(stageOf(open), "done");
  assert.equal(open.steps.length, 1);
  assert.equal(open.log.filter((one) => one.type === "proposal").length, 1);
});

test("a main waits for its owner even after all children merge", () => {
  const { applyFacts } = lib("story", "sync.js");
  const merged = { story: "1", kind: "merged", by: "watcher", ts: ago(0), data: { pr: 10 } };
  const area = story({ level: "main", stage: "todo", doneWhen: ["it works"] });
  for (const stage of ["building", "done"]) {
    const child = story({ id: 2, parent: 1, stage });
    const result = applyFacts({ version: 3, items: [area, child] }, [merged], { now: NOW }).list.items[0];
    assert.equal(result.stage, "todo");
    assert.equal(result.resolution, undefined);
  }
});

// ---------- extras a and b

test("issue intake: an issue named only in a step (text or details) is linked", () => {
  const { unlinkedIssues } = lib("story", "issue-intake.js");
  const issues = [71, 72, 73].map((number) => ({ number, title: `Issue ${number}`, state: "OPEN" }));
  const stories = [story({ title: "No link here", steps: [{ id: 1, text: "Fix the search (#71)", done: false }, { id: 2, text: "Short", details: "Closes issue #72 for good", done: true }] })];
  assert.deepEqual(unlinkedIssues(issues, stories).map((one) => one.text.match(/#(\d+)/)[1]), ["73"]);
});

test("orchestrate: a merged child awaiting reconciliation is named; its main is untouched", () => {
  const { leftOut } = lib("story", "orchestrate.js");
  const pr = { number: 10, state: "MERGED", headRefName: "feature/x" };
  const child = story({ stage: "merge", parent: 2, link: { pr: 10, branch: "feature/x" } });
  const main = story({ id: 2, level: "main", stage: "todo" });
  const warnings = leftOut({ stories: [child, main], prs: [pr], now: NOW });
  assert.deepEqual(warnings.map((one) => [one.id, one.kind]), [[1, "merged-not-moved"]]);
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
  for (const mode of ["Normal", "Away"]) {
    const p = dashboardFixture(t, live);
    const fake = launcher({ answer: { pid: 4242, main: p.dir, version: VERSION, sha: SHA } });
    const done = await run(p, fake, mode);
    assert.equal(did(fake, "stop").length, 0);
    assert.deepEqual(did(fake, "start"), [["start", p.main, CODE]]);
    assert.equal(done.action, "started");
  }
});

test("dashboard start: a live current one is kept (named by its address)", async (t) => {
  const p = dashboardFixture(t, live);
  const fake = launcher({ answer: { pid: 4242, main: p.main, version: VERSION, sha: SHA } });
  const done = await run(p, fake);
  assert.deepEqual([did(fake, "start").length, did(fake, "stop").length, done.action], [0, 0, "kept"]);
  assert.ok(done.line.includes(live.url));
});

// #701 (owner 05-12): Away never stops or replaces a running dashboard; with none running it starts one
test("dashboard start in Away: none running -> started, one line with the address (#701)", async (t) => {
  for (const [record, alive] of [[null, true], [live, false], [live, true]]) {
    const p = dashboardFixture(t, record);
    const fake = launcher({ alive });
    const done = await run(p, fake, "Away");
    assert.deepEqual(did(fake, "start"), [["start", p.main, CODE]]);
    assert.deepEqual([did(fake, "stop").length, done.action], [0, "started"]);
    assert.ok(done.line.includes("http://127.0.0.1:7777") && !done.line.includes("\n"), done.line);
  }
});

test("dashboard start in Away: a running one is kept, never stopped or replaced, current or of another SHA (#701)", async (t) => {
  for (const sha of [SHA, "b".repeat(64), null]) {
    const p = dashboardFixture(t, live);
    const fake = launcher({ answer: { pid: 4242, main: p.main, version: VERSION, sha } });
    const done = await run(p, fake, "Away");
    assert.deepEqual([did(fake, "start").length, did(fake, "stop").length, done.action], [0, 0, "kept"], sha);
    assert.ok(done.line.includes(live.url) && !done.line.includes("\n"), done.line);
  }
});

test("dashboard start in Away: a start that fails gives one line saying why (#701)", async (t) => {
  const fake = { ...launcher(), start: async () => { throw new Error("port 7777\nis taken"); } };
  const done = await run(dashboardFixture(t), fake, "Away");
  assert.deepEqual([done.action, done.line], ["failed", "Dashboard not started: port 7777 is taken"]);
});

test("dashboard start in Away: an unverified pin gives one reason and starts or stops nothing", async (t) => {
  const p = dashboardFixture(t), fake = launcher();
  const done = await lib("dashboard", "ensure.js").ensureDashboard({ main: p.main, state: p.state, mode: "Away", code: { problem: "pinned copy\nfails its SHA check" }, launcher: fake });
  assert.deepEqual(done, { action: "failed", line: "Dashboard not started: pinned copy fails its SHA check" });
  assert.deepEqual(fake.calls, []);
});

test("dashboard start in Away: probe and lock errors give one reason, without starting or stopping anything", async (t) => {
  for (const blocked of [false, true]) {
    const p = dashboardFixture(t, live), fake = launcher();
    fake.ping = async () => { throw new Error("dashboard probe\nfailed"); };
    if (blocked) { p.state = path.join(p.state, "blocked"); fs.writeFileSync(p.state, "not a directory"); }
    const done = await run(p, fake, "Away");
    assert.equal(done.action, "failed");
    assert.match(done.line, blocked ? /^Dashboard not started:.*(?:EEXIST|ENOTDIR)/ : /^Dashboard not started: dashboard probe failed$/);
    assert.ok(!done.line.includes("\n"));
    assert.deepEqual([did(fake, "start"), did(fake, "stop")], [[], []]);
    if (!blocked) assert.equal(fs.existsSync(path.join(p.state, "dashboard-ensure.lock")), false);
  }
});

test("dashboard start in Away: concurrent ensures start one dashboard and both name it", async (t) => {
  const p = dashboardFixture(t), fake = launcher();
  fake.start = async (main, code) => {
    fake.calls.push(["start", main, code]);
    await new Promise((resolve) => setImmediate(resolve));
    fs.writeFileSync(path.join(p.state, "dashboard.json"), JSON.stringify(live));
    fake.ping = async () => ({ pid: live.pid, main: p.main, sha: SHA });
    return live;
  };
  const done = await Promise.all([run(p, fake, "Away"), run(p, fake, "Away")]);
  assert.deepEqual(done.map(({ action }) => action).sort(), ["kept", "started"]);
  assert.ok(done.every(({ line }) => line === `Dashboard: ${live.url}`));
  assert.deepEqual([did(fake, "start").length, did(fake, "stop").length], [1, 0]);
});

test("dashboard --ensure: an expired Away still refuses with one reason until the owner types", (t) => {
  for (const timed of [false, true]) {
    const p = dashboardFixture(t);
    p.git("config", "--local", "trickster.mode", "away");
    p.git("config", "--local", timed ? "trickster.awayUntil" : "trickster.awayStarted", new Date(Date.now() - 50 * 3600000).toISOString());
    const ran = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "dashboard", "--ensure"], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 60000 });
    assert.equal(ran.status, 1, ran.stdout + ran.stderr);
    // the CLI's own "not tested on <os>" line off Windows is not ensure's output
    const said = (ran.stdout + ran.stderr).replace(/^trickster: not tested on \S+\r?\n/, "").trim();
    assert.match(said, /^[^\n]*Away's time is up[^\n]*waits for your next message[^\n]*$/);
    assert.equal(fs.existsSync(path.join(p.state, "dashboard.json")), false);
  }
});
