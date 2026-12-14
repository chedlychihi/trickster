// #870 (docs/specs/profile-proof.md, Test plan 12, 13, 13b, 15; values 9 and 12): ONE generated workflow text whose shape is
// chosen at run time, by the env TRICKSTER_SERIAL the plan job sets from the label `trickster-serial`. Read as text (no
// GitHub in a test) through `trickster setup`, `check --plan` in a real CLI, and `ship` with a fake gh for the label.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { NAMES: [LINUX, WINDOWS] } = require("../helpers/ci-clock");
const { setup, configured } = require("../helpers/ci-flow");
const { fixture, seed, check, count, put, command } = require("../helpers/lanes");
const { gating } = require("../helpers/merge-gate");
const { gitIn } = require("../helpers/project");

const LANES = { lanes: [{ name: "alpha-unit", command: "node -e 0", files: ["src/**"] }], fallbackLane: "alpha-unit" };

/** setup on a github-route project with the default profile's parallel `parallel` (undefined: the default) */
function written(t, parallel) {
  const profiles = parallel === undefined ? {} : { profiles: { default: "standard", standard: { ci: { parallel } } } };
  const p = configured(t, { ci: "github", requiredChecks: [LINUX, WINDOWS], ...profiles }, LANES);
  const done = setup(p);
  assert.equal(done.status, 0, done.text);
  const text = fs.readFileSync(p.flow, "utf8").replace(/\r\n/g, "\n");
  const jobs = {};
  const parts = text.split(/^jobs:\n/m)[1].split(/^  ([\w-]+):\n/m).slice(1);
  for (let i = 0; i < parts.length; i += 2) jobs[parts[i]] = parts[i + 1];
  return { text, jobs };
}
const steps = (block) => block.split(/^      - name: /m).slice(1).map((one) => ({ name: one.split("\n")[0], text: one }));
const runs = (block, pattern) => steps(block).filter((step) => pattern.test(step.text.split("\n").filter((line) => /^\s+run:/.test(line)).join("\n")));

test("12: the generated file is one text: a plan job, lane matrices, result jobs, the label guard and the TRICKSTER_SERIAL env", { timeout: 240000 }, (t) => {
  const { text, jobs } = written(t);
  for (const id of ["plan", "lanes-ubuntu", "lanes-windows"]) assert.ok(jobs[id], `${id} in ${Object.keys(jobs)}`);
  assert.equal(Object.values(jobs).filter((block) => /^    name: check \(/m.test(block)).length, 2, "the two result names");
  assert.match(text, /^\s+types: \[[^\]]*\blabeled\b[^\]]*\]/m);
  assert.match(text, /\bunlabeled\b/);
  // a skipped required result counts as Success on GitHub, so no job skips on a label event (#870 fix round 1)
  assert.doesNotMatch(text, /github\.event\.label\.name|github\.event\.action/);
  assert.match(jobs.plan, /^\s+TRICKSTER_SERIAL: \$\{\{ contains\(github\.event\.pull_request\.labels\.\*\.name, 'trickster-serial'\) \}\}$/m);
  for (const line of text.split("\n").filter((one) => /labels\.\*\.name/.test(one))) assert.ok(!/^\s*run:/.test(line), `the label is never spliced into a shell: ${line}`);
});

test("12: the text does not depend on the profile's parallel setting, and generate takes no form argument", { timeout: 240000 }, (t) => {
  const on = written(t, true).text, off = written(t, false).text;
  assert.equal(off, on, "parallel true and false write the same file");
  const { generate, limitsOf } = require("../../scripts/install/ci-workflow");
  assert.equal(generate(undefined, limitsOf()), on);
  assert.equal(generate(undefined, limitsOf(), { parallel: false }), on, "a third argument is ignored");
});

// --- 13: the plan job's one channel -------------------------------------------------------------------------------------
const out = (run) => `${run.stdout}\n${run.stderr}`;
const serial = { env: { ...process.env, TRICKSTER_SERIAL: "1" } };
function changedA(t, extra) {
  const p = fixture(t, extra);
  put(p.wt, "A/input.txt", "two");
  gitIn(p.wt, "add", "-A");
  gitIn(p.wt, "commit", "-qm", "change A");
  return p;
}

test("13: TRICKSTER_SERIAL=1 makes the plan one lane, _all; without it the plan lists the changed lanes", { timeout: 120000 }, (t) => {
  const p = changedA(t);
  const on = check(p, ["--plan"], serial);
  assert.equal(on.status, 0, out(on));
  assert.equal(on.stdout.trim(), 'lanes=["_all"]');
  const off = check(p, ["--plan"]);
  assert.equal(off.stdout.trim(), 'lanes=["A"]');
});

// the config check already refuses a lane name that starts with "_" (lanes[].name must be a word), so the plan never sees one: a guard, it passes today
test("13: a lane named _all is refused (reserved), with or without the variable, and no lane list is printed", { timeout: 120000 }, (t) => {
  const lanes = [{ name: "_all", command: command("A.js"), files: ["A/**"], cache: true }];
  const p = changedA(t, { lanes, fallbackLane: "" });
  for (const options of [{}, serial]) {
    const run = check(p, ["--plan"], options);
    assert.equal(run.status, 1, out(run));
    assert.match(out(run), /_all/);
    assert.ok(!/lanes=/.test(run.stdout));
  }
});

test("13: the variable does not bypass the refusal of a custom localCheck: the plan stays red and prints no lane list", { timeout: 120000 }, (t) => {
  const p = changedA(t, { prGate: { localCheck: "node custom-check.js" } });
  const on = check(p, ["--plan"], serial);
  assert.equal(on.status, 1, out(on));
  assert.match(out(on), /one-job workflow|localCheck/);
  assert.ok(!/lanes=/.test(on.stdout));
});

test("15 forged label: the serial run of _all and the parallel plan cover the same lanes (a label can only change the shape)", { timeout: 240000 }, (t) => {
  const p = changedA(t);
  seed(p);
  assert.equal(check(p, ["--plan"], serial).stdout.trim(), 'lanes=["_all"]', "serial names the one lane");
  const lanes = JSON.parse(/lanes=(.*)/.exec(check(p, ["--plan"]).stdout)[1]);
  const run = check(p, ["--no-post"]);
  assert.equal(run.status, 0, out(run));
  assert.deepEqual(lanes.filter((name) => count(p, name) === 1), lanes, "every planned lane ran in the one job");
  assert.equal(count(p, "B"), 0, "and no other");
});

// --- 13b: the serial _all job, per event --------------------------------------------------------------------------------
test("13b: the _all job approves, runs `check --no-post` for a pull request or a by-hand run, and `check --all --no-post` on push and nightly", { timeout: 240000 }, (t) => {
  const { jobs } = written(t);
  for (const id of ["lanes-ubuntu", "lanes-windows"]) {
    const block = jobs[id];
    assert.ok(block, `${id} in ${Object.keys(jobs)}`);
    assert.ok(runs(block, /approve --all/).length > 0, `${id} approves`);
    const [pr] = runs(block, /check --no-post/).filter((step) => !/--all|--lane/.test(step.text));
    assert.ok(pr, `${id} has a plain check --no-post step`);
    assert.match(pr.text, /_all/);
    assert.match(pr.text, /pull_request|schedule|push/, "the PR form is chosen by the event");
    const [all] = runs(block, /check --all --no-post/);
    assert.ok(all, `${id} has a check --all --no-post step`);
    assert.match(all.text, /_all/);
    assert.match(all.text, /push/);
    assert.match(all.text, /schedule/);
    const [lane] = runs(block, /check --lane \$\{\{ matrix\.lane \}\} --no-post/);
    assert.match(lane.text, /_all/, "a lane job of a named lane is not the _all job");
  }
  assert.match(jobs["lanes-windows"], /^    if: github\.event_name != 'pull_request'$/m, "Windows runs on push, nightly and by hand");
});

// --- 15: ship sets the label ---------------------------------------------------------------------------------------------
const GITHUB = (parallel) => ({ ci: "github", requiredChecks: [LINUX, WINDOWS], ciWaitMinutes: 3, profiles: { default: "standard", standard: { ci: { parallel } } } });
function shipped(t, parallel) {
  const p = gating(t, { prGate: GITHUB(parallel) });
  p.commit("A/input.txt", "two");
  const done = p.run("ship", p.args);
  assert.equal(done.status, 0, p.say(done));
  const calls = p.calls();
  return { calls, create: calls.findIndex((args) => args[0] === "pr" && args[1] === "create"), label: calls.map((args, at) => [args, at]).filter(([args]) => args.some((one) => /trickster-serial/.test(String(one)))) };
}

test("15: ship adds the label trickster-serial after the PR exists when the effective parallel is off", { timeout: 240000 }, (t) => {
  const { create, label } = shipped(t, false);
  assert.ok(create >= 0, "the PR was created");
  assert.ok(label.length > 0, "a gh call names the label");
  assert.ok(label.every(([, at]) => at > create), "every label call follows the PR's creation");
  assert.ok(label.some(([args]) => args.includes("--add-label") || args.some((one) => /^POST$/i.test(one))), "the label is added");
});

test("15: ship removes the label when the effective parallel is on, and never adds it", { timeout: 240000 }, (t) => {
  const { create, label } = shipped(t, true);
  assert.ok(label.length > 0, "a gh call names the label");
  assert.ok(label.every(([, at]) => at > create), "every label call follows the PR's creation");
  assert.ok(label.some(([args]) => args.includes("--remove-label") || args.some((one) => /^DELETE$/i.test(one))), "the label is removed");
  assert.ok(!label.some(([args]) => args.includes("--add-label") || args.some((one) => /^POST$/i.test(one))), "never added");
});
