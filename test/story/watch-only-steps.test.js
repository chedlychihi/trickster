// #1385: the watch ends only for a step to take now or a failure. Each case is decided by the watch's first round:
// story #2's stopped ship ends it, so a silent line is seen without waiting.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { world, shipped, stoppedSecond, until, read, put, gitIn } = require("../helpers/next-step");

const T = { timeout: 120000 };
const GREEN = /"A change" \(#1\): run green/;
const once = async (p) => { const done = await p.watching().done; assert.equal(done.code, 0, done.output); return done.output; };
/** story #1's run of a new, unreported commit reads `bucket` while a `role` agent works on the story */
function atWork(t, role, bucket, { second = true } = {}) {
  const p = world(t);
  shipped(p, "pass");
  gitIn(p.wt, "commit", "--allow-empty", "-m", "More work");
  p.push();
  p.pull([p.check(bucket)]);
  const agent = p.agent(role);
  const started = agent.start();
  assert.equal(started.status, 0, started.stderr);
  if (second) stoppedSecond(p);
  return { p, agent };
}

test("a green run is silent while the builder works, and told when it ends without a report", T, async (t) => {
  const { p, agent } = atWork(t, "builder", "pass");
  assert.doesNotMatch(await once(p), GREEN);
  agent.stop("BLOCKED: nothing built\nProcesses left: none");
  assert.match(await once(p), GREEN);
});

test("a green run is told when the builder crashed and stays listed", T, async (t) => {
  const { p } = atWork(t, "builder", "pass");
  const file = path.join(p.state, "agents-active.json"), old = new Date(Date.now() - 30 * 60000).toISOString();
  put(p.state, "agents-active.json", JSON.stringify(read(file).map((one) => ({ ...one, since: old, doingAt: old }))));
  assert.match(await once(p), GREEN);
});

test("the watch stays while a working builder waits for the green run", T, async (t) => {
  const { p, agent } = atWork(t, "builder", "pass", { second: false });
  const watch = p.watching();
  const seen = path.join(p.state, "runs-seen.json");
  await until(() => watch.child.exitCode !== null || (fs.existsSync(seen) && JSON.stringify(read(seen).told || {}).includes(":worked")));
  assert.equal(watch.child.exitCode, null);
  agent.stop("BLOCKED: nothing built\nProcesses left: none");
  assert.match((await watch.done).output, GREEN);
});

test("a red run is told while the builder works", T, async (t) => {
  const { p } = atWork(t, "builder", "fail");
  assert.match(await once(p), /"A change" \(#1\): run red/);
});

test("the watch leaves out `runs not read`, `trickster next` keeps it", T, async (t) => {
  const p = world(t);
  p.work("two"); p.push();
  p.fact(1, "built", { branch: "feature/x", commit: p.head() }, 60);
  p.row({ kind: "ship", story: "1", sha: p.head(), status: "green" }, 59);
  p.fact(1, "pr", { pr: 1, branch: "feature/x" }, 59, "ship");
  p.env.FAKE_GH_DOWN = "1";
  stoppedSecond(p);
  assert.doesNotMatch(await once(p), /runs not read/);
  assert.match(p.next(), /runs not read/);
});

test("the watch asks for a job card only where one is needed, `trickster next` keeps every line", T, async (t) => {
  const p = world(t);
  stoppedSecond(p);
  p.add("Chore"); // #3: needs no card
  p.story("add", "Bug", "--kind", "fix"); // #4
  p.add("Tiny"); // #5
  const file = path.join(p.state, "stories.json"), stories = read(file);
  stories.items.find((one) => one.id === 5).route = { path: "tiny" };
  put(p.state, "stories.json", JSON.stringify(stories));
  p.fact(3, "tests-written");
  p.fact(4, "tests-written");
  p.fact(5, "spec-agreed");
  const output = await once(p);
  assert.match(output, /"Bug" \(#4\).*save its job card/);
  assert.doesNotMatch(output, /"Chore"|"Tiny"/);
  const next = p.next();
  assert.match(next, /"Chore" \(#3\).*save its job card/);
  assert.match(next, /"Tiny" \(#5\).*save its job card/);
});
