// #973 A: no lanes passes only with the plan's explicit version-parent proof; workflow wiring and token scope.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");
const { verdict } = require("../../scripts/lib/ci-verdict");
const { generate } = require("../../scripts/install/ci-workflow");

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
  assert.equal(fs.readFileSync(path.join(ROOT, ".github/workflows/trickster-ci.yml"), "utf8").replace(/\r\n/g, "\n"), flow);
  const chunks = flow.split(/^  ([\w-]+):\n/m).slice(1), jobs = {};
  for (let i = 0; i < chunks.length; i += 2) jobs[chunks[i]] = chunks[i + 1];
  assert.match(jobs.plan, /permissions:\n      contents: read\n      checks: read/);
  assert.match(jobs.plan, /proof: \$\{\{ steps\.pr\.outputs\.proof/);
  assert.match(jobs.plan, /GH_TOKEN: \$\{\{ github\.token \}\}/);
  for (const system of ["ubuntu", "windows"]) {
    assert.match(jobs[`lanes-${system}`], /if: .*needs\.plan\.outputs\.proof != 'version-parent'/);
    assert.match(jobs[`result-${system}`], /--proof "\$\{\{ needs\.plan\.outputs\.proof \}\}"/);
  }
  assert.equal((flow.match(/checks: read/g) || []).length, 1);
  assert.doesNotMatch(flow.split(/^jobs:/m)[0], /checks:/);
});
