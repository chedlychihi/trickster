// Lanes as parallel CI jobs (docs/specs/parallel-ci-jobs.md, #705), Test plan 5 to 9: the workflow `trickster setup` writes
// for profile ci.parallel. Read as text (no GitHub in a test): job blocks, names, needs, the fail-closed result job.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { NAMES: [LINUX, WINDOWS] } = require("../helpers/ci-clock");
const { setup, configured } = require("../helpers/ci-flow");

const slow = { timeout: 240000 };

/** setup on a github-route project (parallel or not): { text, jobs: { <id>: block }, config } */
function written(t, parallel, extraGate = {}) {
  const p = configured(t, { ci: "github", requiredChecks: [LINUX, WINDOWS], profiles: { standard: { ci: { parallel } } }, ...extraGate }, { lanes: [{ name: "alpha-unit", command: "node -e 0", files: ["src/**"] }], fallbackLane: "alpha-unit" });
  const done = setup(p);
  assert.equal(done.status, 0, done.text);
  const text = fs.readFileSync(p.flow, "utf8").replace(/\r\n/g, "\n");
  const jobs = {};
  const parts = text.split(/^jobs:\n/m)[1].split(/^  ([\w-]+):\n/m).slice(1);
  for (let i = 0; i < parts.length; i += 2) jobs[parts[i]] = parts[i + 1];
  return { text, jobs, config: JSON.parse(fs.readFileSync(p.config, "utf8")) };
}
const byName = (jobs, name) => Object.values(jobs).find((block) => new RegExp(`^    name: ${name.replace(/[()]/g, "\\$&")}$`, "m").test(block));

test("off: the fixed workflow keeps the plan and lane jobs; the plan chooses serial at run time", slow, (t) => {
  const { jobs } = written(t, false);
  assert.deepEqual(Object.keys(jobs), ["plan", "lanes-ubuntu", "lanes-windows", "result-ubuntu", "result-windows"]);
  assert.match(jobs.plan, /TRICKSTER_SERIAL/);
});

test("on: a plan job feeds a lane matrix per system from its output, fail-fast off", slow, (t) => {
  const { jobs } = written(t, true);
  assert.ok(jobs.plan, `jobs: ${Object.keys(jobs)}`);
  assert.match(jobs.plan, /check --plan/);
  for (const [id, system] of [["lanes-ubuntu", "ubuntu-latest"], ["lanes-windows", "windows-latest"]]) {
    assert.ok(jobs[id], `${id} in ${Object.keys(jobs)}`);
    assert.match(jobs[id], /^    needs: plan$/m, id);
    assert.match(jobs[id], /lane: \$\{\{ fromJSON\(needs\.plan\.outputs\.lanes\) \}\}/, id);
    assert.match(jobs[id], /fail-fast: false/, id);
    assert.match(jobs[id], new RegExp(`^    runs-on: ${system}$`, "m"), id);
    assert.match(jobs[id], /^    name: lane \$\{\{ matrix\.lane \}\} \(\w+-latest\)$/m, id);
  }
});

test("on: the result jobs keep the required names, always run and need the plan and their own system's lanes only", slow, (t) => {
  const { jobs } = written(t, true);
  for (const [name, own, other] of [[LINUX, "lanes-ubuntu", "lanes-windows"], [WINDOWS, "lanes-windows", "lanes-ubuntu"]]) {
    const block = byName(jobs, name);
    assert.ok(block, `a job named ${name} in ${Object.keys(jobs)}`);
    // #957: the job is skipped only when the plan succeeded and left this system out
    const system = name === LINUX ? "linux" : "windows";
    assert.match(block, new RegExp(`^    if: always\\(\\) && \\(needs\\.plan\\.result != 'success' \\|\\| contains\\(needs\\.plan\\.outputs\\.systems, '${system}'\\)\\)$`, "m"), name);
    assert.doesNotMatch(block, /label/, name); // no skip on a label event: a skipped required result counts as Success (spec value 9)
    assert.match(block, new RegExp(`^    needs: \\[plan, ${own}\\]$`, "m"), name);
    assert.ok(!block.includes(other), `${name} must not need ${other}`);
    assert.match(block, /ci-verdict --plan \$\{\{ needs\.plan\.result \}\} --lanes \$\{\{ needs\.lanes-\w+\.result \}\}/, name);
  }
  assert.equal(Object.values(jobs).filter((block) => /^    name: check \(/m.test(block)).length, 2, "one result name per system");
});

test("on: no lane of the config is named in the file, a lane job approves then runs only its lane, none needs another lane", slow, (t) => {
  const { text, jobs, config } = written(t, true);
  assert.ok(config.lanes.length > 0, "the fixture config has lanes");
  for (const lane of config.lanes) assert.ok(!text.includes(lane.name), `lane ${lane.name} is hard-coded in the file`);
  for (const id of ["lanes-ubuntu", "lanes-windows"]) {
    const block = jobs[id] || "";
    assert.ok(block.indexOf("approve --all") > 0 && block.indexOf("approve --all") < block.indexOf("check --lane ${{ matrix.lane }} --no-post"), id);
    assert.ok(!/needs:.*lanes-/.test(block), `${id} needs no other lane job`);
  }
  assert.ok(jobs.plan && jobs.plan.includes("approve --all") === false, "the plan job runs no lane and approves nothing");
});

test("on: the time limits sit on the lane jobs and the nightly plan takes every lane", slow, (t) => {
  const { jobs } = written(t, true, { ciJobMinutes: 45 });
  for (const id of ["lanes-ubuntu", "lanes-windows"]) assert.match(jobs[id] || "", /^    timeout-minutes: 45$/m, id);
  assert.match(jobs.plan || "", /event_name == 'schedule'[\s\S]*check --plan --all/);
});
