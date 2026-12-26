// #1256 Part A, journey watch (Spec value 4): the watch ends when a ship or a run of the session's story has a result, and
// Stop asks for it once. Choices of the helper (TRICKSTER_WATCH_MS also paces the GitHub read): test/helpers/next-step.js.
// The Stop hook is scripts/hooks/watch-ask.js, named in hooks/hooks.json.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { world, until, script, read, put } = require("../helpers/next-step");
const { ROOT } = require("../helpers/project");
const { routeOf } = require("../helpers/review-hook");

const T = { timeout: 120000 };
/** watches `child` for `ms`; returns early when it ends */
async function stays(child, ms) {
  for (const end = Date.now() + ms; Date.now() < end && child.exitCode === null;) await new Promise((resolve) => setTimeout(resolve, 50));
}
const reads = (p) => p.calls().filter((args) => args[0] === "pr" && args[1] === "checks").length;

/** story #1 of session s1 is built and shipped at the head; its run reads `bucket` */
function shipped(p, bucket) {
  p.work("two"); p.push();
  p.idle();
  p.pull([p.check(bucket)]);
  p.fact(1, "built", { branch: "feature/x", commit: p.head() });
  p.row({ kind: "ship", story: "1", sha: p.head(), status: "green" });
  for (const kind of ["pr", "shipped"]) p.fact(1, kind, { pr: 1, branch: "feature/x" }, 0, "ship");
}
const stop = (p, extra = {}) => spawnSync(process.execPath, [script("watch-ask")], { input: JSON.stringify({ cwd: p.main, hook_event_name: "Stop", session_id: "s1", ...extra }), cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...p.env, CLAUDE_PROJECT_DIR: p.main } });
const asked = /A (ship|run) of .*A change.* runs\. Start in the background: trickster agents --watch --session s1/;

test("a run that ended wakes the watch with its line, also with quietMinutes 0", T, async (t) => {
  const p = world(t, { profile: { quietMinutes: 0 } });
  shipped(p, "fail");
  const done = await p.watching().done;
  assert.equal(done.code, 0, done.output);
  assert.match(done.output, /"A change" \(#1\).*run red/);
});

test("a ship that ends wakes the watch; another session's watch has nothing to wait for", T, async (t) => {
  const p = world(t);
  shipped(p, "pending");
  p.add("Second", "--branch", "feature/y");
  p.idle({ id: 2 });
  p.fact(2, "built", { branch: "feature/y", commit: p.head() });
  p.queued({ id: "live", pid: process.pid, branch: "feature/y" });
  const other = await p.watching("s2").done;
  assert.equal(other.code, 2, other.output);
  const watch = p.watching();
  await until(() => reads(p) > 0 || watch.child.exitCode !== null); // the watch is up: it read the open run
  p.row({ kind: "ship", story: "2", branch: "feature/y", sha: p.head(), status: "red", reason: "Light check red" });
  p.queued({ id: "other", pid: process.pid, branch: "feature/z" }); // the ship of feature/y left the queue
  const done = await watch.done;
  assert.equal(done.code, 0, done.output);
  assert.match(done.output, /"Second" \(#2\)/);
});

test("Stop asks for the watch once per open ship or run, never a subagent, and hooks.json runs it", T, (t) => {
  assert.ok(fs.existsSync(script("watch-ask")), "no watch-ask hook yet: scripts/hooks/watch-ask.js");
  const p = world(t);
  assert.equal(stop(p).stdout.trim(), "", "nothing open: silent");
  shipped(p, "pending");
  assert.equal(stop(p, { agent_id: "a1" }).stdout.trim(), "", "a subagent is never asked");
  assert.match(stop(p).stdout, asked);
  assert.equal(stop(p).stdout.trim(), "", "asked once");
  const commands = read(path.join(ROOT, "hooks", "hooks.json")).hooks.Stop.flatMap((one) => one.hooks.map((hook) => hook.command));
  assert.ok(commands.some((command) => /\bwatch-ask\b/.test(command)), commands.join("\n"));
});

test("the block survives the hook runner that hooks.json starts", T, (t) => {
  const p = world(t);
  shipped(p, "pending");
  const input = JSON.stringify({ cwd: p.main, hook_event_name: "Stop", session_id: "s1", last_assistant_message: "done" });
  const run = spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "run.js"), "30000", "chat-titles", "watch-ask"], { input, cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...p.env, CLAUDE_PROJECT_DIR: p.main } });
  const answer = JSON.parse(run.stdout);
  assert.equal(answer.decision, "block", run.stdout);
  assert.match(answer.reason, asked);
});

test("Stop says nothing while a watch of the session runs", T, async (t) => {
  assert.ok(fs.existsSync(script("watch-ask")), "no watch-ask hook yet: scripts/hooks/watch-ask.js");
  const p = world(t);
  shipped(p, "pending");
  const watch = p.watching();
  await until(() => reads(p) > 0 || watch.child.exitCode !== null);
  assert.equal(watch.child.exitCode, null, "the watch lives while a run is open");
  assert.equal(stop(p).stdout.trim(), "");
});

test("a run that was red and is run again is read again at the same head", T, async (t) => {
  const p = world(t);
  shipped(p, "fail");
  assert.match((await p.watching().done).output, /run red/);
  p.pull([p.check("pass")]);
  const again = await p.watching().done;
  assert.equal(again.code, 0, again.output);
  assert.match(again.output, /"A change" \(#1\).*run green/);
});

test("a watch that ended at one result: Stop asks again for what is still open", T, async (t) => {
  const p = world(t);
  shipped(p, "pending");
  p.add("Second", "--branch", "feature/y");
  p.idle({ id: 2 });
  p.fact(2, "built", { branch: "feature/y", commit: p.head() });
  p.queued({ id: "live", pid: process.pid, branch: "feature/y" });
  assert.match(stop(p).stdout, /watch --session s1/);
  const watch = p.watching();
  await until(() => reads(p) > 0 || watch.child.exitCode !== null);
  p.row({ kind: "ship", story: "2", branch: "feature/y", sha: p.head(), status: "red", reason: "Light check red" });
  p.queued({ id: "other", pid: process.pid, branch: "feature/z" });
  assert.equal((await watch.done).code, 0);
  assert.match(stop(p).stdout, asked);
});

test("a built head with no ship (one that died without a row): Stop asks and the watch starts it again", T, async (t) => {
  const p = world(t);
  p.work("two"); p.handoff(); p.idle();
  p.fact(1, "built", { branch: "feature/x", commit: p.head() });
  assert.match(stop(p).stdout, /trickster agents --watch --session s1/);
  const watch = p.watching();
  await until(() => p.rows().length > 0 || watch.child.exitCode !== null);
  try { assert.equal(p.rows().length, 1); } finally { watch.child.kill(); }
  await watch.done;
});

test("a watch says why a built head is not shipped, though the builder's end already logged it; once a session", T, async (t) => {
  const p = world(t);
  p.work("two"); p.handoff();
  require("node:fs").writeFileSync(require("node:path").join(p.wt, "A", "input.txt"), "dirty");
  p.builds();
  assert.ok((p.item().log || []).some((one) => /uncommitted/.test(one.text)), "the builder's end asked first");
  const watch = p.watching();
  await until(() => watch.child.exitCode !== null);
  const done = await watch.done;
  assert.equal(done.code, 0, done.output);
  assert.equal(done.output.match(/uncommitted changes/g)?.length, 1, done.output);
  const again = p.watching();
  await stays(again.child, 4000);
  assert.equal(again.child.exitCode, null, "the same reason is not news twice");
  again.child.kill();
  await again.done;
});

// #1375: the watch ends only for a line that is new to the session. Each case is decided by the watch's first round.
/** story #2 "Second" of s1 whose ship stopped: a result that ends the watch at once */
function stoppedSecond(p) {
  p.add("Second", "--branch", "feature/y");
  p.idle({ id: 2 });
  p.fact(2, "built", { branch: "feature/y", commit: p.head() });
  p.row({ kind: "ship", story: "2", branch: "feature/y", sha: p.head(), status: "red", reason: "Light check red" });
}
/** story #1 has pull request #1, a draft whose branch moved since its ship: someone has to ship again */
function drafted(p, text = "two") {
  p.work(text); p.push();
  p.pull([p.check("pending")]);
  put(p.dir, "github.json", JSON.stringify(read(path.join(p.dir, "github.json")).map((one) => ({ ...one, isDraft: true }))));
  p.story("set", "1", "--pr", "1");
  draftShip(p);
}
const draftShip = (p) => p.row({ kind: "ship", story: "1", pr: 1, draft: true, sha: "0".repeat(40), status: "green" });
const DRAFT = /PR 1 is a draft .*ship again/;
const once = (p) => p.watching().done;

test("a line told once is not printed again at the next result: a story with no one on it", T, async (t) => {
  const p = world(t);
  shipped(p, "fail");
  p.add("Second", "--branch", "feature/y");
  p.fact(2, "spec-agreed");
  const first = await once(p);
  assert.match(first.output, /run red/);
  assert.match(first.output, /"Second" \(#2\).*save its job card/);
  p.pull([p.check("pass")]);
  const second = await once(p);
  assert.match(second.output, /run green/, "a new result of the pull request is news");
  assert.doesNotMatch(second.output, /"Second"/);
});

test("a held story ends no watch", T, async (t) => {
  const p = world(t);
  drafted(p);
  p.story("hold", "1", "your answer", "--ask");
  const done = await once(p);
  assert.equal(done.code, 2, done.output);
});

test("a step whose agent is at work ends no watch: the draft of a story its builder fixes", T, async (t) => {
  const p = world(t);
  drafted(p);
  assert.equal(p.agent("builder").start().status, 0);
  stoppedSecond(p);
  const done = await once(p);
  assert.match(done.output, /Light check red/);
  assert.doesNotMatch(done.output, DRAFT);
});

test("no reviewer call is printed while a reviewer works on the story", T, async (t) => {
  const p = world(t);
  shipped(p, "pending");
  routeOf(p, 1, "risky");
  for (const role of ["card-reviewer", "security-reviewer"]) assert.equal(p.agent(role).start().status, 0);
  stoppedSecond(p);
  const done = await once(p);
  assert.match(done.output, /Light check red/);
  assert.doesNotMatch(done.output, /card-reviewer(:| waits)/);
});

test("the same line at a new head is not news; one that was gone and is true again is", T, async (t) => {
  const p = world(t);
  drafted(p);
  assert.match((await once(p)).output, DRAFT);
  drafted(p, "three");
  const same = await once(p);
  assert.equal(same.code, 2, same.output);
  p.row({ kind: "opened", pr: 1, sha: p.head(), status: "green" });
  assert.equal((await once(p)).code, 2, "the line is gone");
  draftShip(p);
  assert.match((await once(p)).output, DRAFT);
});

test("a question told to the session asks for no further watch", T, (t) => {
  const p = world(t);
  p.idle();
  p.story("step", "add", "1", "question", "Which one?");
  p.story("hold", "1", "your answer", "--ask");
  assert.match(stop(p).stdout, /A question of .*A change.* is open/);
  require("../../scripts/story/watch-results").forget(p.state, "asked", "s1"); // what a watch does when it ends
  assert.equal(stop(p).stdout.trim(), "");
});

test("one watch a session: a live one keeps its marker; a silent one is taken over", T, (t) => {
  const p = world(t);
  const results = require("../../scripts/story/watch-results");
  const file = results.markerOf(p.state, "s1");
  put(p.state, path.basename(file), JSON.stringify({ pid: process.ppid }));
  assert.equal(results.mark(file), false);
  assert.equal(read(file).pid, process.ppid);
  const old = new Date(Date.now() - 3600000); // not written for an hour: a dead watch whose pid another process has
  fs.utimesSync(file, old, old);
  assert.equal(results.mark(file), true);
  assert.equal(read(file).pid, process.pid);
});

test("no run yet at a head that just moved is no result, however old the ship is", T, async (t) => {
  const p = world(t);
  p.work("two"); p.push(); p.idle();
  p.fact(1, "built", { branch: "feature/x", commit: p.head() }, 60);
  p.row({ kind: "ship", story: "1", sha: p.head(), status: "green" }, 60);
  for (const kind of ["pr", "shipped"]) p.fact(1, kind, { pr: 1, branch: "feature/x" }, 60, "ship");
  p.work("three"); p.push();
  p.pull([]);
  stoppedSecond(p);
  const done = await once(p);
  assert.match(done.output, /Light check red/);
  assert.doesNotMatch(done.output, /no run comes/);
});
