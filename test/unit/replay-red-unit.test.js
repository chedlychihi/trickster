// replayRed with a stub runner (docs/specs/replay-red-lane.md, "Not tested here"): the replay's timeout, which the
// real lane minimum of one minute puts out of reach of the check tests.
const test = require("node:test");
const assert = require("node:assert/strict");
const { replayFixture } = require("../helpers/replay-red");
const { context } = require("../../scripts/ship/context");
const { replayRed } = require("../../scripts/lanes/replay-red");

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

test("a run with an unrun lane is never replayed: no lane turns skipped", { timeout: 60000 }, async () => {
  const { replayReds } = require("../../scripts/lanes/replay-red");
  const lanes = [{ name: "unit", status: "red", command: "x", code: 1, failed: failedOn("T/a.test.js") }, { name: "local-check", status: "unrun" }];
  const ctx = { config: { check: { replayRedOnBase: true }, runtime: {} }, root: "/nowhere" };
  const ended = [], said = [], log = console.log;
  console.log = (line) => said.push(line);
  try { await replayReds(ctx, { record: { lanes }, end: (...args) => ended.push(args) }, { lanes }, { base: "main" }); } finally { console.log = log; }
  assert.deepEqual(ended, []);
  assert.deepEqual(said, [], "no replay was tried");
  assert.deepEqual(ctx.redOnBase, []);
});

test("check with a custom local check left unrun stays red after a replay would pass", { timeout: 120000 }, (t) => {
  const fx = require("../helpers/replay-red");
  const { seed, check } = require("../helpers/lanes");
  const localCheck = `"${process.execPath}" red.js`;
  const p = fx.replayFixture(t, { config: { prGate: { localCheck } } });
  p.editB();
  seed(p, [...p.config.lanes.map((one) => one.command), localCheck]);
  const run = check(p, ["--all", "--no-post"], { timeout: 90000 });
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.doesNotMatch(run.stdout, /already red on main/);
});

test("the status description carries the red-on-main note, made by one helper from ctx.redOnBase", { timeout: 60000 }, () => {
  const posted = [];
  require("../../scripts/lib/gh").ghJson = (args) => { posted.push(args); return null; };
  delete require.cache[require.resolve("../../scripts/ship/status")]; // it binds ghJson when loaded
  const Status = require("../../scripts/ship/status");
  const ctx = { root: process.cwd(), repo: "o/r", config: { prGate: { status: "local checks" } }, redOnBase: [{ lane: "unit", sha: "a".repeat(40), files: ["T/a.test.js"] }] };
  try { Status.post(ctx, "b".repeat(40)); } catch { /* repo lookup may fail before the call */ }
  const text = posted.flat().join("\n");
  assert.match(text, /description=Local checks passed; already red on main: unit \(base aaaaaaaaa\)/);
  const { postNote } = require("../../scripts/lanes/replay-red");
  assert.equal(postNote({}), undefined);
});
