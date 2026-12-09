// replayRed with a stub runner (docs/specs/replay-red-lane.md, "Not tested here"): the replay's timeout, which the
// real lane minimum of one minute puts out of reach of the check tests.
const test = require("node:test");
const assert = require("node:assert/strict");
const { replayFixture } = require("./helpers/replay-red");
const { context } = require("../scripts/ship/context");
const { replayRed } = require("../scripts/lanes/replay-red");

const failedOn = (...files) => Object.assign(files.map((file) => ({ file, tests: [{ name: "x", error: "" }], output: "" })), { whole: true });
function setup(t) {
  const p = replayFixture(t);
  const ctx = context(p.wt);
  const lane = ctx.config.lanes[0];
  return { p, ctx, lane, result: { status: "red", code: 1, failed: failedOn("T/a.test.js") } };
}
const stub = (answer, seen = []) => async (dir, lane, options) => { seen.push({ dir, command: options.reuse().command }); return answer; };

test("a replay that times out is inconclusive and never red on main", { timeout: 60000 }, async (t) => {
  const { p, ctx, lane, result } = setup(t);
  const out = await replayRed(ctx, lane, result, { base: "main", run: stub({ status: "red", reason: "timeout", failed: failedOn("T/a.test.js") }) });
  assert.deepEqual(out, { verdict: "inconclusive", why: "timeout" });
  assert.doesNotMatch(p.git("worktree", "list"), /trickster-replay-/);
});

test("the replay runs the failed file only and the same failure on the base is red on main", { timeout: 60000 }, async (t) => {
  const { p, ctx, lane, result } = setup(t);
  const seen = [];
  const out = await replayRed(ctx, lane, result, { base: "main", run: stub({ status: "red", code: 1, failed: failedOn("T/a.test.js") }, seen) });
  assert.deepEqual(out, { verdict: "redOnBase", sha: p.baseSha, files: ["T/a.test.js"] });
  assert.equal(seen.length, 1);
  assert.match(seen[0].command, / --test T\/a\.test\.js$/);
});

test("a base that is green on the failed files leaves the lane red", { timeout: 60000 }, async (t) => {
  const { ctx, lane, result } = setup(t);
  const out = await replayRed(ctx, lane, result, { base: "main", run: stub({ status: "green", code: 0, failed: failedOn() }) });
  assert.equal(out.verdict, "red");
});
