// #1256 Part A, journey watch (Spec value 4): the watch ends when a ship or a run of the session's story has a result, and
// Stop asks for it once. Choices of the helper (TRICKSTER_WATCH_MS also paces the GitHub read): test/helpers/next-step.js.
// The Stop hook is scripts/hooks/watch-ask.js, named in hooks/hooks.json.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { world, until, script, read } = require("../helpers/next-step");
const { ROOT } = require("../helpers/project");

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
