// #1274 part C (docs/specs/moving-project.md value 7, Test plan "Journey release-lane"): a `files: []` group runs only
// in the full run, also on a config edit, and is named when it is left out.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { fixture, seed, check, count, put, command } = require("../helpers/lanes");
const { gitIn, ROOT } = require("../helpers/project");
const { gating, laneOf, lanesOf } = require("../helpers/merge-gate");
const { makePlan, checkPlan } = require("../../scripts/lanes/plan");

delete process.env.GITHUB_EVENT_NAME; // the children see this PC, also when the file runs on GitHub
const T = { timeout: 240000 };
const CONFIG = "trickster.config.json";
const names = (plan) => plan.lanes.map((lane) => lane.name).sort();
const A = { name: "A", command: "a", files: ["A/**"] };
const REL = { name: "release", command: "r", files: [] };
const config = (lanes, fallbackLane) => ({ lanes, ...(fallbackLane ? { fallbackLane } : {}) });
const edit = (head, baseConfig, configLanes) => names(makePlan(head, [CONFIG], { configLanes, baseConfig }));

test("a config edit leaves a new files: [] group out, also beside another config change", () => {
  const head = config([A, REL], "A"), base = config([A], "A");
  assert.deepEqual(edit(head, base, ["release"]), ["A"], "only the group is new");
  assert.deepEqual(edit(head, base, null), ["A"], "another config change selects every other group");
});

test("a config edit keeps a files: [] group that is or was the fallback, has a testGlob, had files, or has no readable base", () => {
  assert.deepEqual(edit(config([A, REL], "A"), config([A], "A"), null), ["A"], "the control: a new group is left out");
  const both = ["A", "release"], plain = config([A, REL], "A");
  const cases = {
    "fallback now": [config([A, REL], "release"), config([A], "A")],
    "fallback at the base, cleared by the branch": [config([A, REL]), config([A, REL], "release")],
    "testGlob now": [config([A, { ...REL, testGlob: "t/*.test.js" }], "A"), config([A], "A")],
    "files at the base": [plain, config([A, { ...REL, files: ["r/**"] }], "A")],
    "testGlob at the base": [plain, config([A, { ...REL, testGlob: "t/*.test.js" }], "A")],
    "unreadable base": [plain, null],
  };
  for (const [label, [head, base]] of Object.entries(cases)) assert.deepEqual(edit(head, base, null), both, label);
});

test("--all and --lane still run it, and only such groups all run", () => {
  const head = config([A, REL], "A"), base = config([A], "A");
  assert.deepEqual(edit(head, base, null), ["A"], "the control");
  assert.deepEqual(names(makePlan(head, [], { all: true, baseConfig: base })), ["A", "release"]);
  assert.deepEqual(names(makePlan(head, [], { lane: "release", baseConfig: base })), ["release"]);
  const only = config([{ ...A, files: [] }, REL]);
  assert.deepEqual(edit(only, only, null), ["A", "release"]);
});

/** Lanes A and B (the fallback); feature/x then adds the group `release` to its config and commits */
function added(t) {
  const p = fixture(t);
  put(p.wt, "release.js", "require('node:fs').appendFileSync('.trickster-count-release', 'run\\n');");
  const read = () => JSON.parse(fs.readFileSync(path.join(p.wt, CONFIG), "utf8"));
  p.commit = (file, text) => { put(p.wt, file, text); gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "change"); };
  p.release = (text) => {
    const now = read(), lane = { name: "release", command: text, files: [], timeoutMinutes: 130 };
    seed(p, [...p.config.lanes.map((one) => one.command), text]);
    p.commit(CONFIG, JSON.stringify({ ...now, lanes: [...now.lanes.filter((one) => one.name !== "release"), lane] }, null, 2));
  };
  p.release(command("release.js"));
  p.out = (run) => `${run.stdout}${run.stderr}`;
  return p;
}
const LEFT = "left out: release (files: [], only with --all). Try it: trickster check --lane release";
const NEVER = /release: never green with this command/;
const ok = (p, run) => { assert.equal(run.status, 0, p.out(run)); return p.out(run); };

test("check names the left-out group, and what was never green or too long for GitHub, until --lane ran it green", T, (t) => {
  const p = added(t);
  const first = ok(p, check(p));
  assert.ok(first.includes(LEFT), first);
  assert.equal(count(p, "release"), 0, "not run");
  assert.match(first, NEVER);
  assert.match(first, /release takes 130 min, a GitHub job stops at \d+/);
  const doctor = p.out(spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "doctor"], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000 }));
  assert.match(doctor, NEVER, "doctor says it too");
  ok(p, check(p, ["--lane", "release"]));
  assert.equal(count(p, "release"), 1);
  const after = ok(p, check(p));
  assert.ok(after.includes(LEFT), after);
  assert.doesNotMatch(after, NEVER, "green with this command");
  p.release(`${command("release.js")} again`);
  assert.match(ok(p, check(p)), NEVER, "green only with an older command");
});

test("on GitHub the check says nothing about never green: there are no records there", T, (t) => {
  const p = added(t);
  process.env.GITHUB_EVENT_NAME = "pull_request";
  t.after(() => { delete process.env.GITHUB_EVENT_NAME; });
  assert.doesNotMatch(ok(p, check(p)), NEVER);
});

test("check --all says never green before it starts, and runs the group", T, (t) => {
  const p = added(t);
  const out = ok(p, check(p, ["--all"]));
  assert.match(out, new RegExp(`${NEVER.source}[\\s\\S]*release: running`));
  assert.equal(count(p, "release"), 1);
});

test("the plan job leaves it out when nothing selected makes all run", T, (t) => {
  const p = added(t);
  p.git("merge", "-q", "--ff-only", "feature/x"); // the group is on the base
  p.commit("uncovered.txt", "new");
  const run = check(p, ["--plan"]);
  assert.equal(run.status, 0, p.out(run));
  assert.match(run.stdout, /^lanes=\["A","B"\]$/m, p.out(run));
});

test("the merge gate leaves it out when nothing selected makes all run", T, (t) => {
  const p = gating(t, { fallbackLane: undefined, lanes: [...lanesOf(), laneOf("release", "release", [])] });
  p.commit("uncovered.txt", "new");
  p.publish();
  const done = p.merge();
  assert.equal(done.status, 0, p.say(done));
  assert.deepEqual(p.ran().sort(), ["A", "B", "docs"]);
  assert.ok(p.say(done).includes(LEFT), p.say(done));
});

test("a local check without a fallback runs the other groups when the edit only adds a files: [] group", () => {
  const head = config([A, REL]), base = config([A]);
  const plan = checkPlan(head, [CONFIG], { configLanes: ["release"], baseConfig: base });
  assert.deepEqual(names(plan), ["A"]);
  assert.deepEqual(plan.leftOut, ["release"]);
});

test("the ready check does not name a files: [] group that would be left out", T, (t) => {
  const p = fixture(t);
  const cfg = require("../../scripts/lib/config").loadConfig(p.wt);
  cfg.lanes = [...cfg.lanes, { ...REL, command: "never approved" }];
  const { warns } = require("../../scripts/story/ready-check").check({ root: p.wt, config: cfg }, { text: "", parts: "", touches: "- `trickster.config.json`" });
  assert.doesNotMatch(warns.join("\n"), /release/);
});
