// #973 A: no lanes passes only with the plan's explicit version-parent proof; workflow wiring and token scope.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");
const { verdict } = require("../../scripts/lib/ci-verdict");
const { generate, historical, limitsOf } = require("../../scripts/install/ci-workflow");
const approval = require("../../scripts/lanes/approval");
const { testLane } = require("../../scripts/lanes/test-files");
const { gitIn } = require("../helpers/project");
const { put } = require("../helpers/lanes");
const flows = require("../helpers/ci-flow");

test("result passes skipped lanes only when a successful plan proved the version parent", () => {
  assert.equal(verdict(["--plan", "success", "--lanes", "skipped", "--proof", "version-parent"]), 0);
  for (const plan of ["failure", "cancelled", "skipped", ""]) {
    assert.equal(verdict(["--plan", plan, "--lanes", "skipped", "--proof", "version-parent"]), 1);
  }
  for (const lanes of ["failure", "cancelled", "", "skipped"]) {
    assert.equal(verdict(["--plan", "success", "--lanes", lanes]), 1);
    if (lanes !== "skipped") assert.equal(verdict(["--plan", "success", "--lanes", lanes, "--proof", "version-parent"]), 1);
  }
});

test("generated and checked-in workflows skip lane jobs on proof and pass it to both result jobs", () => {
  const flow = generate();
  // the checked-in file may lag one version until `trickster update --workflow` installs the new generator
  const checkedIn = fs.readFileSync(path.join(ROOT, ".github/workflows/trickster-ci.yml"), "utf8").replace(/\r\n/g, "\n");
  assert.ok([flow, historical(limitsOf()).at(-1)].includes(checkedIn));
  const chunks = flow.split(/^  ([\w-]+):\n/m).slice(1), jobs = {};
  for (let i = 0; i < chunks.length; i += 2) jobs[chunks[i]] = chunks[i + 1];
  assert.match(jobs.plan, /permissions:\n      contents: read\n      actions: read\n/);
  assert.match(jobs.plan, /echo "sha=\$\(git rev-parse HEAD\^1\)" >> "\$GITHUB_OUTPUT"/);
  assert.match(jobs.plan, /- name: base \$\{\{ github\.base_ref \}\} \$\{\{ steps\.merged\.outputs\.sha \}\}\n/);
  assert.match(jobs.plan, /proof: \$\{\{ steps\.pr\.outputs\.proof/);
  assert.match(jobs.plan, /GH_TOKEN: \$\{\{ github\.token \}\}/);
  for (const system of ["ubuntu", "windows"]) {
    assert.match(jobs[`lanes-${system}`], /if: .*needs\.plan\.outputs\.proof != 'version-parent'/);
    assert.match(jobs[`result-${system}`], /--proof "\$\{\{ needs\.plan\.outputs\.proof \}\}"/);
  }
  assert.doesNotMatch(flow, /checks:/);
});

test("both plan steps have the token, and the text of before stays accepted", () => {
  const flow = generate();
  const steps = flow.split(/^      - name: /m).filter((step) => /check --plan/.test(step));
  assert.equal(steps.length, 2);
  for (const step of steps) assert.match(step, /\n          GH_TOKEN: \$\{\{ github\.token \}\}\n/, step.split("\n")[0]);
  assert.ok(historical(limitsOf()).includes(flows.beforeTimes(flows.oldWorkflow("trickster-ci-parallel.template.yml"))));
});

test("update --workflow rewrites the text of before with the token", { timeout: 240000 }, (t) => {
  const p = flows.configured(t);
  const made = flows.setup(p);
  assert.equal(made.status, 0, made.text);
  const fresh = fs.readFileSync(p.flow, "utf8");
  fs.writeFileSync(p.flow, flows.beforeTimes(flows.oldWorkflow("trickster-ci-parallel.template.yml")));
  const done = flows.cli(p.main, ["update", "--workflow"]);
  assert.equal(done.status, 0, done.stdout + done.stderr);
  assert.equal(fs.readFileSync(p.flow, "utf8"), fresh);
});

test("the workflow text of #957 stays accepted after this one replaced it", () => {
  assert.ok(historical(limitsOf()).some((text) => /TRICKSTER_CI_SYSTEMS/.test(text) && !/version-parent/.test(text)));
});

test("a testGlob lane whose command names no test file still refuses an untracked test file", (t) => {
  const root = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "glob é "));
  t.after(() => { try { fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 }); } catch { /* cleanup never throws */ } });
  gitIn(root, "init", "-q");
  put(root, "test/loose.test.js", "");
  const command = `"${process.execPath}" jest.js`, testGlob = "test/*.test.js", trust = path.join(root, "trust");
  approval.record(trust, command, [], testGlob);
  assert.throws(() => testLane(root, [{ name: "unit", command, testGlob, files: [] }], ["test/loose.test.js"], { trust }), /not tracked|<runner> --test/);
});
