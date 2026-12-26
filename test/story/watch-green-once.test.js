// #1382: a green run ends the watch only when nobody else has said it. Each case is decided by the watch's first round:
// story #2's stopped ship ends it, so a silent green is seen without waiting.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { world, shipped, stoppedSecond, until, read, put, gitIn } = require("../helpers/next-step");

const T = { timeout: 120000 };
const GREEN = /"A change" \(#1\): run green/;
const REVIEW = /Start trickster:card-reviewer: "[^"]*#1\b/;
const once = async (p) => { const done = await p.watching().done; assert.equal(done.code, 0, done.output); return done.output; };
/** the branch moves past the built commit and GitHub's run of the new head is green */
function moved(p, subject) {
  gitIn(p.wt, "commit", "--allow-empty", "-m", subject);
  p.push();
  p.pull([p.check("pass")]);
}
const verdict = (p, value) => p.fact(1, "verdict", { role: "card-reviewer", verdict: value, sha: p.head() });
const reviewing = (p) => assert.equal(p.agent("card-reviewer").start().status, 0);

test("a green run at the commit a built fact names is no news", T, async (t) => {
  const p = world(t);
  shipped(p, "pass");
  stoppedSecond(p);
  const output = await once(p);
  assert.match(output, /Light check red/);
  assert.doesNotMatch(output, GREEN);
});

test("a green run at a commit a reviewer works on is no news", T, async (t) => {
  const p = world(t);
  shipped(p, "pass");
  moved(p, "Merge of the base");
  reviewing(p);
  stoppedSecond(p);
  assert.doesNotMatch(await once(p), GREEN);
});

test("a green run at a judged commit is no news", T, async (t) => {
  const p = world(t);
  shipped(p, "pass");
  moved(p, "Merge of the base");
  verdict(p, "CHANGES");
  stoppedSecond(p);
  assert.doesNotMatch(await once(p), GREEN);
});

test("a green run of a merged pull request is no news and calls no reviewer", T, async (t) => {
  const p = world(t);
  shipped(p, "pass");
  moved(p, "More work");
  put(p.state, "merge-state.json", JSON.stringify({ since: new Date(0).toISOString(), merged: { 1: "s1" } }));
  stoppedSecond(p);
  const output = await once(p);
  assert.doesNotMatch(output, GREEN);
  assert.doesNotMatch(output, REVIEW);
});

test("a version commit on an approved head asks for no reviewer and tells no green run", T, async (t) => {
  const p = world(t);
  shipped(p, "pass");
  moved(p, "Merge of the base");
  verdict(p, "APPROVED");
  moved(p, "Version 0.0.1-dev.1");
  stoppedSecond(p);
  const output = await once(p);
  assert.doesNotMatch(output, GREEN);
  assert.doesNotMatch(output, REVIEW);
});

test("a green run with no report and no reviewer ends the watch", T, async (t) => {
  const p = world(t);
  shipped(p, "pass");
  moved(p, "More work");
  assert.match(await once(p), GREEN);
});

test("an approved green pull request that waits for your merge ends the watch", T, async (t) => {
  const p = world(t);
  shipped(p, "pass");
  verdict(p, "APPROVED");
  const output = await once(p);
  assert.match(output, GREEN);
  assert.match(output, /trickster merge 1\b/);
});

test("a red run ends the watch while a reviewer works on the commit", T, async (t) => {
  const p = world(t);
  shipped(p, "fail");
  reviewing(p);
  assert.match(await once(p), /"A change" \(#1\): run red/);
});

test("a silent green still prints a call not told yet", T, async (t) => {
  const p = world(t);
  shipped(p, "pass");
  const output = await once(p);
  assert.match(output, REVIEW);
  assert.doesNotMatch(output, GREEN);
});

test("a green run after \"no run comes\" at the same head is told", T, async (t) => {
  const p = world(t);
  shipped(p, "cancel");
  assert.match(await once(p), /"A change" \(#1\): no run comes/);
  p.pull([p.check("pass")]);
  assert.match(await once(p), GREEN);
});

test("on a risky route a card-reviewer verdict leaves the security call and names no lens review", T, async (t) => {
  const p = world(t);
  shipped(p, "pass");
  const stories = read(path.join(p.state, "stories.json"));
  stories.items[0].route = { path: "risky" };
  put(p.state, "stories.json", JSON.stringify(stories));
  moved(p, "Merge of the base");
  verdict(p, "APPROVED");
  const output = await once(p);
  assert.match(output, /Start trickster:security-reviewer/);
  assert.doesNotMatch(output, /Lens:/); // #1395: the lens pair runs once per night or batch (skill orchestrate, batch)
});

test("a blocked reviewer judged nothing: the green run is told", T, async (t) => {
  const p = world(t);
  shipped(p, "pass");
  moved(p, "Merge of the base");
  verdict(p, "BLOCKED");
  stoppedSecond(p);
  assert.match(await once(p), GREEN);
});

test("a merge that runs holds the watch, and its refusal is told", T, async (t) => {
  const p = world(t);
  shipped(p, "pass");
  verdict(p, "APPROVED");
  const on = p.run("switch", ["autoMerge", "on"], { cwd: p.main });
  assert.equal(on.status, 0, p.say(on));
  const merge = spawn(process.execPath, ["-e", "setTimeout(() => {}, 100000)"], { cwd: p.dir, windowsHide: true });
  t.after(() => merge.kill());
  put(p.state, "merge-state.json", JSON.stringify({ since: new Date(0).toISOString(), starts: { 1: { head: p.head(), pid: merge.pid } } }));
  put(p.state, "auto-merge-1.log", "trickster: the base moved\n");
  const watch = p.watching();
  const seen = path.join(p.state, "runs-seen.json"); // the watch stores what it was told, the running merge too
  await until(() => watch.child.exitCode !== null || (fs.existsSync(seen) && JSON.stringify(read(seen).told || {}).includes(":merging")));
  assert.equal(watch.child.exitCode, null);
  merge.kill();
  assert.match((await watch.done).output, /merge refused: the base moved/);
});
