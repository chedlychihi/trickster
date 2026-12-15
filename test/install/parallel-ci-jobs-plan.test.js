// Lanes as parallel CI jobs (docs/specs/parallel-ci-jobs.md, #705), Test plan 10 and 11: the --plan option of check, the one
// place the lane list is made (from the config, at run time). Real CLI in a fixture project; no lane runs.
const test = require("node:test");
const assert = require("node:assert/strict");
const { fixture, check, count, put, command } = require("../helpers/lanes");
const { gitIn } = require("../helpers/project");

const slow = { timeout: 120000 };
const out = (run) => `${run.stdout}\n${run.stderr}`;
/** a project whose branch changed only lane A's folder since its base */
function changedA(t, extra) {
  const p = fixture(t, extra);
  put(p.wt, "A/input.txt", "two");
  gitIn(p.wt, "add", "-A");
  gitIn(p.wt, "commit", "-qm", "change A");
  return p;
}

test("check --plan prints the lanes of the changed files as one output line and runs no lane", slow, (t) => {
  const p = changedA(t);
  const run = check(p, ["--plan"]);
  assert.equal(run.status, 0, out(run));
  assert.equal(run.stdout.split(/\r?\n/)[0], 'lanes=["A"]');
  assert.equal(count(p, "A") + count(p, "B"), 0, "no lane ran");
});

test("check --plan --all prints every lane, whatever changed", slow, (t) => {
  const run = check(changedA(t), ["--plan", "--all"]);
  assert.equal(run.status, 0, out(run));
  assert.equal(run.stdout.split(/\r?\n/)[0], 'lanes=["A","B"]');
});

test("check --plan refuses a custom localCheck: a lane run never runs it, so the one-job workflow is needed", slow, (t) => {
  const run = check(changedA(t, { prGate: { localCheck: "node custom-check.js" } }), ["--plan"]);
  assert.equal(run.status, 1, out(run));
  assert.match(out(run), /one-job workflow/); // #870: the plan itself always refuses, whatever ci.parallel
  assert.ok(!/lanes=/.test(run.stdout), "no lane list on a refusal");
});

test("check --plan refuses an empty plan (a config with no lane) instead of printing nothing", slow, (t) => {
  const run = check(changedA(t, { lanes: [], fallbackLane: "" }), ["--plan"]);
  assert.equal(run.status, 1, out(run));
  // the config check refuses such a config before the plan does; the plan's own refusal (no lane selected) is the second belt
  assert.match(out(run), /no lane selected|fallbackLane: must be a non-empty string/);
  assert.ok(!/lanes=/.test(run.stdout));
});

test("check --plan refuses a lane name outside [A-Za-z0-9._-]: it reaches a shell and a job name", slow, (t) => {
  const lanes = [{ name: "a b;c", command: command("A.js"), files: ["A/**"], cache: true }];
  const run = check(changedA(t, { lanes, fallbackLane: "" }), ["--plan"]);
  assert.equal(run.status, 1, out(run));
  assert.match(out(run), /lane name "a b;c"|lanes.0..name: must be a word/); // the config check names it first; the plan refuses it too
});

/** the branch's own commit: a changed lane file plus `file` with `text` */
function adding(t, file, text, extra) {
  const p = changedA(t, extra);
  put(p.wt, file, text);
  gitIn(p.wt, "add", "-A");
  gitIn(p.wt, "commit", "-qm", "more");
  return p;
}

// The one-job form runs the cheap gates through `check --no-post`; the plan job is the parallel form's place for them (spec value 3).
test("check --plan is red for a secret-like added line, and prints no lane list", slow, (t) => {
  const run = check(adding(t, "A/secret.txt", `token = "${"ghp_" + "a".repeat(30)}"\n`), ["--plan"]);
  assert.equal(run.status, 1, out(run));
  assert.ok(!/lanes=/.test(run.stdout), "no lane list on a refusal");
  const all = check(adding(t, "A/secret.txt", `token = "${"ghp_" + "a".repeat(30)}"\n`), ["--plan", "--all"]);
  assert.equal(all.status, 1, out(all));
});

test("check --plan is red for a rule-churn problem", slow, (t) => {
  const lines = Array.from({ length: 30 }, (_, at) => `rule ${at}`).join("\n") + "\n";
  const run = check(adding(t, "rules/new.md", lines, { rules: { churn: { paths: ["rules/**"] } } }), ["--plan"]);
  assert.equal(run.status, 1, out(run));
  assert.match(out(run), /rule-churn/);
  assert.ok(!/lanes=/.test(run.stdout));
});

test("check --plan keeps stdout to the lane and systems lines when a gate prints a docs note", slow, (t) => {
  const run = check(adding(t, "docs/x.md", "note\n"), ["--plan"]);
  assert.equal(run.status, 0, out(run));
  assert.deepEqual(run.stdout.trim().split("\n").map((line) => line.split("=")[0]), ["lanes", "systems"], run.stdout);
});
