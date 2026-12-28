// #983 (docs/specs/agent-pulse.md, Test plan "Journey agent-pulse", Spec values 1-3): the live list of agents and background
// commands, and the watch that tells the orchestrator when one goes quiet. Hooks and the `trickster agents` verb run as
// Claude Code and a terminal run them, in a throwaway project (spaces and non-ASCII letters in its path); a watch started
// by a test is stopped with it. Quiet time is made by running a hook with an old clock, never by waiting.
// Choices (the spec leaves them open; the builder follows them):
//   - a background command: a Bash tool use with `run_in_background: true` whose `tool_response.backgroundTaskId` names it,
//     ended by a `TaskStop` tool use with `tool_input.task_id`; the main conversation's own tool uses are recorded too;
//   - the verb knows its session by `--session <id>` (the id the orchestrator's hooks carry as session_id); an entry
//     with no session_id is no session's and is listed, never watched;
//   - the watch stores `askedAt` (an ISO time) on the entries it reports in agents-active.json; a new action drops it;
//   - the list line: `<role> #<story> · <last action> <n> min ago · waits on: <command>`; a background row `<command> <n> min`.
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { ROOT, templateSet } = require("../helpers/project");
const { pulse, ago, CARD } = require("../helpers/agent-pulse");

const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });
const world = (t, quiet) => pulse(t, tpls, quiet);
const edit = { file_path: "scripts/a.js" };
const linesOf = (p, ...args) => { const done = p.agents(...args); assert.equal(done.status, 0, done.err); return done.out; };

test("the list shows each agent's last action and its running command, and a background command with its age", { timeout: 120000 }, (t) => {
  const p = world(t);
  const a = p.agent("a1");
  a.tool("Bash", { command: "long-run", run_in_background: true }, 14, { backgroundTaskId: "bg1" });
  a.tool("Edit", edit, 12);
  a.starts("npm test");
  const lines = linesOf(p, "--session", "s1");
  assert.ok(lines.some((line) => /^builder #1 · Edit:? scripts\/a\.js 12 min ago · waits on: npm test$/.test(line)), lines.join("\n"));
  assert.ok(lines.some((line) => /long-run 14 min/.test(line)), lines.join("\n"));
  assert.deepEqual(p.file("background.json").length, 1, "the command is in background.json");
  assert.deepEqual(p.listed().map((entry) => entry.role), ["builder"], "a background command is no agent entry, so it blocks no ship");
});

test("a finished call, a failed call and a later tool use each clear 'waits on', in the same second as the last action", { timeout: 120000 }, (t) => {
  const p = world(t);
  const a = p.agent("a1");
  a.tool("Read", { file_path: "a.js" });
  const waits = () => linesOf(p, "--session", "s1").filter((line) => line.includes("waits on:"));
  a.starts("npm test");
  assert.equal(waits().length, 1);
  a.tool("Bash", { command: "npm test" });
  assert.deepEqual(waits(), [], "a success");
  a.starts("npm run lint");
  assert.equal(waits().length, 1);
  a.fail("Bash", { command: "npm run lint" });
  assert.deepEqual(waits(), [], "a failure");
  a.starts("sleep 5");
  assert.equal(waits().length, 1);
  a.tool("Read", { file_path: "b.js" });
  assert.deepEqual(waits(), [], "a later tool event of another kind");
});

test("a background command ends when its task is stopped by tool or after 2 hours; a long one is cut at 80 characters and scrubbed", { timeout: 120000 }, (t) => {
  const p = world(t);
  const a = p.agent("a1");
  const start = (id, command, min) => a.tool("Bash", { command, run_in_background: true }, min, { backgroundTaskId: id });
  start("bg1", "stopped-run", 14);
  start("bg2", "old-run", 121);
  start("bg3", `long-run token=hunter2zzz ${"x".repeat(120)}`, 13);
  const rows = () => linesOf(p).filter((line) => /-run/.test(line));
  assert.equal(rows().length, 2, `the 2 hour one is gone: ${rows()}`);
  assert.ok(rows().every((line) => !line.includes("old-run")), rows().join("\n"));
  const long = rows().find((line) => line.includes("long-run"));
  assert.ok(!long.includes("hunter2zzz"), "the secret is scrubbed");
  assert.ok(!long.includes("x".repeat(81)), `cut at 80: ${long}`);
  a.tool("TaskStop", { task_id: "bg1" });
  assert.ok(rows().every((line) => !line.includes("stopped-run")), "stopped by tool");
  assert.deepEqual(p.file("background.json").map((one) => one.command || one.cmd || "").filter((text) => text.includes("stopped-run")), []);
  assert.equal(p.listed().length, 1, "only the agent");
});

test("two sessions, a cloud entry and an old entry: the watch reports only its own session's quiet local agent", { timeout: 120000 }, (t) => {
  const p = world(t);
  p.agent("a1", "builder", "s1").tool("Edit", edit, 12);
  p.agent("b1", "test-writer", "s2").tool("Edit", edit, 12);
  p.write("agents-active.json", [...p.listed(),
    { role: "ux-reviewer", job: "#1 Story 1 é", since: ago(60), cloud: true, branch: "feature/x" },
    { role: "researcher", job: "#1 old", since: ago(30), pid: process.pid }]);
  const all = linesOf(p).join("\n");
  for (const role of ["builder", "test-writer", "ux-reviewer", "researcher"]) assert.match(all, new RegExp(role), `the list shows ${role}`);
  const watched = p.agents("--watch", "--session", "s1");
  assert.equal(watched.status, 0, watched.err);
  const text = watched.out.join("\n");
  assert.match(text, /builder #1/);
  for (const other of ["test-writer", "ux-reviewer", "researcher"]) assert.ok(!text.includes(other), `${other} is not this session's quiet agent: ${text}`);
});

test("the watch reports a quiet agent once; restarted it stays silent while the agent runs; a new action opens a new spell", { timeout: 120000 }, async (t) => {
  const p = world(t);
  const a = p.agent("a1");
  a.tool("Edit", edit, 12);
  const first = p.agents("--watch", "--session", "s1");
  assert.equal(first.status, 0, first.err);
  assert.match(first.out.join("\n"), /builder #1/);
  assert.ok(p.listed()[0].askedAt, "asked: askedAt is stored");
  a.tool("Edit", { file_path: "scripts/b.js" }, 11);
  assert.equal(p.listed()[0].askedAt, undefined, "a new action clears it");
  const second = p.agents("--watch", "--session", "s1");
  assert.equal(second.status, 0, `a new spell: ${second.err}`);
  assert.match(second.out.join("\n"), /builder #1/);
  const restarted = p.watching(t, "--watch", "--session", "s1");
  a.stop();
  const ended = await restarted;
  assert.deepEqual([ended.status, ended.out.trim()], [2, ""], "no second report for the same spell; nothing runs once the agent stopped");
});

test("an agent that has made no tool use yet is quiet from its start", { timeout: 120000 }, (t) => {
  const p = world(t);
  p.agent("a1");
  const watched = p.agents("--watch", "--session", "s1");
  assert.equal(watched.status, 0, watched.err);
  assert.match(watched.out.join("\n"), /builder #1/);
});

test("a background command is judged by age only, and the watch never lists itself", { timeout: 120000 }, (t) => {
  const p = world(t);
  p.conv("s1", "Bash", { command: "trickster agents --watch --session s1", run_in_background: true }, { backgroundTaskId: "w1" }, 20);
  const alone = p.agents("--watch", "--session", "s1");
  assert.deepEqual([alone.status, alone.out], [2, []], "the watch alone is nothing running");
  p.conv("s1", "Bash", { command: "long-run", run_in_background: true }, { backgroundTaskId: "bg1" }, 14);
  const old = p.agents("--watch", "--session", "s1");
  assert.equal(old.status, 0, old.err);
  assert.match(old.out.join("\n"), /long-run 14 min/);
  assert.ok(!old.out.join("\n").includes("--watch"), old.out.join("\n"));
});

test("quietMinutes 0 says the watch is off (exit 3) for a quiet agent; at the default, with nothing running, it exits 2", { timeout: 120000 }, (t) => {
  const p = world(t, 0);
  p.agent("a1").tool("Edit", edit, 30);
  const off = p.agents("--watch", "--session", "s1");
  assert.equal(off.status, 3, off.err);
  assert.match(`${off.out.join("\n")}${off.err}`, /off/i);
  const plain = world(t);
  assert.equal(plain.agents("--watch", "--session", "s1").status, 2, "default knob, nothing running");
});

test("a secret in a command never reaches the list, 'doing' or 'waits on'; a failed TaskStop ends no background command", { timeout: 120000 }, (t) => {
  const p = world(t);
  const a = p.agent("a1");
  const b = p.agent("b2", "test-writer");
  a.tool("Bash", { command: `curl -H "Authorization: Bearer ${"gh" + "p_"}abcdefghijklmnopqrstuvwxyz0123456789" x` });
  b.starts("deploy --password hunter2zzz -u user:passw0rd");
  a.tool("Bash", { command: "long-run", run_in_background: true }, 11, { backgroundTaskId: "bg9" });
  b.fail("TaskStop", { task_id: "bg9" });
  const text = linesOf(p).join("\n");
  for (const secret of ["ghp_abcdef", "hunter2zzz", "passw0rd"]) assert.ok(!text.includes(secret), `${secret} leaked: ${text}`);
  assert.equal(p.file("background.json").length, 1, "a failed stop leaves the row");
  assert.ok(!JSON.stringify(p.listed()).includes("ghp_abcdef"), "agents-active.json holds no token");
  p.conv("s1", "Bash", { command: "echo the watch is not hidden", run_in_background: true }, { backgroundTaskId: "w2" }, 0);
  assert.equal(p.file("background.json").length, 2, "an unrelated background command is listed");
});

test("#1346 B: an agent that handed back and used no tool since is not listed", { timeout: 120000 }, (t) => {
  const p = world(t);
  p.agent("a1").tool("Edit", edit, 1);
  p.agent("b2", "test-writer").tool("Edit", edit, 1);
  p.write("agents-active.json", p.listed().map((entry) => (entry.agentId === "a1" ? { ...entry, handed: true } : entry)));
  const text = linesOf(p).join("\n");
  assert.doesNotMatch(text, /builder #1/);
  assert.match(text, /test-writer #1/);
});

test("#1346 B: an agent stopped with its own command running waits for its run; the command's end notice takes both off the list", { timeout: 120000 }, (t) => {
  const p = world(t);
  const a = p.agent("a1");
  const transcript = path.join(p.state, "transcript.jsonl");
  fs.writeFileSync(transcript, "");
  p.feed("agents-status", { session_id: "s1", agent_id: "a1", agent_type: "trickster:builder", transcript_path: transcript, hook_event_name: "PostToolUse", tool_name: "Bash", tool_input: { command: "long-run", run_in_background: true }, tool_response: { backgroundTaskId: "bg1" } }, 14);
  a.stop();
  assert.match(linesOf(p).join("\n"), /builder #1\b.*waits for its run/);
  const notice = "<task-notification>\n<task-id>bg1</task-id>\n<status>completed</status>\n</task-notification>";
  fs.appendFileSync(transcript, `${JSON.stringify({ type: "user", message: { role: "user", content: notice } })}\n`);
  assert.doesNotMatch(linesOf(p).join("\n"), /long-run|builder #1/);
});

test("#1199 stopped-by-hand: successful TaskStop removes only its agent with its commands, or one command, from either conversation", { timeout: 120000 }, (t) => {
  const p = world(t);
  const a = p.agent("a1");
  const b = p.agent("b2", "test-writer");
  p.agent("c3", "spec-reviewer");
  const ids = () => p.listed().map((entry) => entry.agentId).sort();
  p.conv("s1", "Bash", { command: "long-run", run_in_background: true }, { backgroundTaskId: "bg1" });
  b.fail("TaskStop", { task_id: "a1" });
  p.feed("agents-status", { hook_event_name: "PostToolUseFailure", session_id: "s1", tool_name: "TaskStop", tool_input: { task_id: "c3" }, error: "exit 1" });
  assert.deepEqual(ids(), ["a1", "b2", "c3"], "failed stops from either conversation end nothing");
  p.conv("s1", "TaskStop", { task_id: "bg1" });
  assert.deepEqual(p.file("background.json"), [], "a command's row ends");
  assert.deepEqual(ids(), ["a1", "b2", "c3"], "a command's id removes no agent");
  a.tool("Bash", { command: "own-run", run_in_background: true }, 0, { backgroundTaskId: "bg2" });
  b.tool("Bash", { command: "other-run", run_in_background: true }, 0, { backgroundTaskId: "bg3" });
  p.conv("s1", "TaskStop", { task_id: "a1" }, "Successfully stopped task");
  assert.deepEqual(p.file("background.json").map((row) => row.id), ["bg3"], "the stopped agent's commands end with it, another agent's stay");
  assert.deepEqual(ids(), ["b2", "c3"], "the main conversation removes the stopped agent from storage");
  assert.doesNotMatch(linesOf(p).join("\n"), /builder #1/);
  b.tool("TaskStop", { task_id: "c3" }, 0, "Successfully stopped task");
  assert.deepEqual(ids(), ["b2"], "an agent can stop another agent");
  assert.doesNotMatch(linesOf(p).join("\n"), /spec-reviewer #1/);
});

test("#1199 stopped-by-hand: removal waits for the list's lock and keeps a concurrent entry", { timeout: 120000 }, async (t) => {
  const p = world(t);
  p.agent("a1");
  p.agent("b2", "test-writer");
  const lock = path.join(p.state, "agents-active.json.lock");
  fs.writeFileSync(lock, JSON.stringify({ pid: process.pid }));
  // Signal the lock attempt so the competing write needs no timing guess.
  const script = `const fs = require('node:fs'), path = require('node:path'), write = fs.writeFileSync;
    const dir = fs.realpathSync.native(path.dirname(process.argv[1])), name = path.basename(process.argv[1]);
    fs.writeFileSync = function(file, ...args) { if (path.basename(file) === name && fs.realpathSync.native(path.dirname(file)) === dir) process.stdout.write('waiting\\n'); return write.call(this, file, ...args); };
    process.exitCode = require(process.argv[2]).main();`;
  const child = spawn(process.execPath, ["-e", script, lock, path.join(ROOT, "scripts/hooks/agents-status.js")], {
    cwd: p.main, windowsHide: true, timeout: 20000, env: { ...process.env, ...p.env, CLAUDE_PROJECT_DIR: p.main },
  });
  t.after(() => { child.kill(); try { fs.rmSync(lock, { force: true }); } catch { /* a later cleanup still runs */ } });
  let output = "", errors = "";
  const ended = new Promise((resolve) => child.once("close", resolve));
  const waiting = new Promise((resolve, reject) => {
    child.stdout.on("data", (part) => { output += part; if (output.includes("waiting\n")) resolve(); });
    child.once("error", reject);
    child.once("close", () => reject(new Error(`hook ended before taking the list's lock: ${errors}`)));
  });
  child.stderr.on("data", (part) => { errors += part; });
  child.stdin.end(JSON.stringify({ cwd: p.main, hook_event_name: "PostToolUse", session_id: "s1", tool_name: "TaskStop", tool_input: { task_id: "a1" } }));
  await waiting;
  assert.deepEqual(p.listed().map((entry) => entry.agentId), ["a1", "b2"], "the held lock prevents removal");
  p.write("agents-active.json", [...p.listed(), { ...p.listed()[1], agentId: "c3" }]);
  fs.rmSync(lock);
  assert.equal(await ended, 0, errors);
  assert.deepEqual(p.listed().map((entry) => entry.agentId), ["b2", "c3"], "the locked read includes the concurrent entry");
});

test("#1199 refused-start: an unclaimed start is hidden without a write, then removed on another agent's tool use", { timeout: 120000 }, (t) => {
  const p = world(t);
  const a = p.agent("a1");
  p.feed("agents-status", { hook_event_name: "PreToolUse", session_id: "s1", tool_name: "Agent", tool_input: { subagent_type: "trickster:researcher", description: "refused-start", prompt: CARD } }, 6);
  p.write("agents-active.json", [...p.listed(),
    { role: "ux-reviewer", job: "#1 cloud", since: ago(6), cloud: true },
    { role: "imported", job: "#1 imported", since: ago(6), pid: process.pid },
    { role: "fresh", job: "#1 fresh", since: ago(1) },
    { role: "expired", job: "#1 expired", since: ago(13 * 60), agentId: "old" }]);
  const file = path.join(p.state, "agents-active.json"), before = fs.readFileSync(file, "utf8");
  const text = linesOf(p).join("\n");
  assert.doesNotMatch(text, /researcher #1|expired #1/, "even with no later list write, the refused start is hidden");
  for (const role of ["builder", "ux-reviewer", "imported", "fresh"]) assert.match(text, new RegExp(`${role} #1`));
  assert.equal(fs.readFileSync(file, "utf8"), before, "listing does not write the list");
  a.tool("Read", { file_path: "a.js" });
  assert.deepEqual(p.listed().map((entry) => entry.role), ["builder", "ux-reviewer", "imported", "fresh"], "a write drops only expired starts and entries over 12 hours");
});
