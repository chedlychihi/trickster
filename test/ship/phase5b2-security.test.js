// #445 part 1 fix round 1: any red blocks, including unread checks and changes during the local merge gate.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { gating } = require("../helpers/merge-gate");
const { put, read } = require("../helpers/ship");
const { gitIn, ROOT } = require("../helpers/project");
const { refusal } = require("../../scripts/ship/pr-checks");

const entry = (name, bucket) => ({ name, bucket });
const green = [entry("ci/test", "pass"), entry("lint", "pass")];

test("refusal: an empty or missing required bucket is unknown, never a pass", () => {
  for (const bucket of ["", undefined, null]) {
    for (const checks of [[entry("ci/test", bucket)], [entry("ci/test", "pass"), entry("ci/test", bucket)]]) {
      assert.match(refusal({ checks }, ["ci/test"], { anyRed: true }) || "", /ci\/test unknown/);
    }
  }
});

test("refusal: anyRed refuses an API read error even with no required checks", () => {
  assert.match(refusal({ error: "API rate limit exceeded" }, [], { anyRed: true }) || "", /PR checks not read.*rate limit/);
});

test("publish on dev refuses a red non-required check on the version commit", { timeout: 60000 }, (t) => {
  const p = gating(t, { channel: "dev", prGate: { requiredChecks: ["ci/test"] } });
  for (const file of ["package.json", ".claude-plugin/plugin.json"]) p.commit(file, JSON.stringify({ version: "0.1.2" }));
  p.git("tag", "v0.1.2-dev.1"); p.git("push", "-q", "origin", "--tags"); // publishes dev versions (#764)
  p.publish();
  put(p.dir, "github.json.checks", JSON.stringify({ 1: [entry("ci/test", "pass"), entry("lint", "fail")] }));
  const run = spawnSync(process.execPath, ["-e", `
    const path = require('node:path');
    const { context } = require(path.join(process.env.TEST_TRICKSTER_ROOT, 'scripts/ship/context'));
    const { versionCommit, publish } = require(path.join(process.env.TEST_TRICKSTER_ROOT, 'scripts/ship/dev-release'));
    const ctx = context(process.cwd()), gate = { config: ctx.config };
    const pr = JSON.parse(require('node:fs').readFileSync(process.env.FAKE_GH_FILE, 'utf8'))[0];
    const version = versionCommit(ctx, gate, ctx.repo, pr);
    publish(ctx, gate, ctx.repo, pr, { ...version, before: { checks: [] } }).catch((error) => {
      console.error(error.message); process.exitCode = 1;
    });
  `], { cwd: p.wt, env: { ...p.env, FAKE_GH_FOLLOW: "1", TEST_TRICKSTER_ROOT: ROOT }, encoding: "utf8", windowsHide: true, timeout: 45000 });
  assert.equal(run.status, 1, `${run.stdout}\n${run.stderr}`);
  assert.match(run.stderr, /lint fail.*version commit/);
  const head = gitIn(p.dir, "--git-dir", p.remote, "rev-parse", "refs/heads/feature/x").trim();
  assert.match(gitIn(p.dir, "--git-dir", p.remote, "log", "-1", "--format=%s", head), /^Version /);
  assert.ok(p.calls().some((args) => args[1] === `repos/${p.repo}/statuses/${head}`), "the version head was certified before its checks were read");
  assert.equal(read(p.file)[0].state, "OPEN");
  assert.equal(p.merged(), false);
});

/** A wrapper of the existing fake gh: the first check read is green, subsequent reads return `last`. */
function changingChecks(p, last) {
  const wrapper = path.join(p.dir, "changing-gh.js");
  fs.writeFileSync(wrapper, `
    const fs = require('node:fs'), file = process.env.FAKE_GH_FILE;
    if (process.argv[2] === 'pr' && process.argv[3] === 'checks') {
      const calls = fs.existsSync(file + '.calls') ? fs.readFileSync(file + '.calls', 'utf8').trim().split('\\n').filter(Boolean).map(JSON.parse) : [];
      const seen = calls.filter((args) => args[0] === 'pr' && args[1] === 'checks').length;
      const checks = JSON.parse(process.env.TEST_CHECKS_SERIES)[seen ? 1 : 0];
      fs.writeFileSync(file + '.checks', Array.isArray(checks) ? JSON.stringify({ 1: checks }) : checks);
    }
    require(process.env.TEST_FAKE_GH);
  `);
  p.env.TEST_FAKE_GH = p.env.TRICKSTER_GH;
  p.env.TRICKSTER_GH = wrapper;
  p.env.TEST_CHECKS_SERIES = JSON.stringify([green, last]);
}

test("merge re-reads after its gate: a new red, pending required or unread result refuses before mergePr and stays OPEN", { timeout: 120000 }, (t) => {
  const cases = [
    [[entry("ci/test", "pass"), entry("lint", "fail")], /lint fail/],
    [[entry("ci/test", "pending"), entry("lint", "pass")], /ci\/test pending/],
    ["not json", /PR checks not read/],
  ];
  for (const [last, says] of cases) {
    const p = gating(t, { prGate: { requiredChecks: ["ci/test"] } });
    p.commit("A/input.txt", "two"); p.publish();
    changingChecks(p, last);
    const run = p.merge();
    assert.equal(run.status, 1, p.say(run)); assert.match(run.stderr, says);
    assert.deepEqual([...new Set(p.ran())].sort(), ["A"], "the local-route gate ran the changed lane between the green and refused reads"); // #870: the local route keeps diff lanes
    assert.equal(p.calls().filter((args) => args[0] === "pr" && args[1] === "checks").length, 2);
    assert.equal(p.merged(), false, "mergePr was never called");
    assert.equal(read(p.file)[0].state, "OPEN");
  }
});
