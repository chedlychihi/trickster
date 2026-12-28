// Retro intake (#395, docs/features/how-trickster-learns.md, tests plan 9, 19, 20): `trickster hook <name>` records blocked-tool for
// an agent's blocked call and passes stdin, stdout, stderr and the exit code through byte for byte; a hook never waits
// on the store's lock for the writer. A fake hook sits beside the real ones in a temp copy of this package (never the
// real codex or a real hook script of this checkout); the store's lock is held by this live process.
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { intake, notRecorded, packageCopy } = require("../helpers/retro-intake");

const FAKE_HOOK = [
  'const crypto = require("node:crypto");',
  "const chunks = [];",
  'process.stdin.on("data", (chunk) => chunks.push(chunk));',
  'process.stdin.on("end", () => {',
  "  const input = Buffer.concat(chunks);",
  '  process.stdout.write("OUT é\\r\\n" + crypto.createHash("sha256").update(input).digest("hex") + " " + input.length);',
  '  process.stderr.write("first line ü\\r\\nsecond line");',
  "  process.exitCode = Number(process.env.FAKE_EXIT || 0);",
  "});",
].join("\n");
const STDERR = Buffer.from("first line ü\r\nsecond line");
const stdoutFor = (input) => Buffer.from(`OUT é\r\n${crypto.createHash("sha256").update(input).digest("hex")} ${input.length}`);
const AGENT = { agent_id: "a-1", agent_type: "trickster:builder", tool_name: "Bash" };

/** `trickster hook fake-exit` from the temp package copy: the raw bytes out, in project p */
function run(pkg, p, input, exit, env = {}) {
  const started = Date.now();
  const done = spawnSync(process.execPath, [pkg.cli, "hook", "fake-exit"], { input, cwd: p.main, windowsHide: true, timeout: 120000,
    env: { ...process.env, ...p.env, CLAUDE_PROJECT_DIR: p.main, FAKE_EXIT: String(exit), ...env } });
  return { ...done, ms: Date.now() - started };
}
function setup(t) {
  const p = intake(t, { story: false });
  const pkg = packageCopy(t);
  pkg.addHook("fake-exit", FAKE_HOOK);
  return { p, pkg };
}

// ---- 9: blocked-tool

test("a hook exiting 2 on an input with agent_id leaves blocked-tool; exit code, stdout and stderr stay as the hook gave them", (t) => {
  const { p, pkg } = setup(t);
  const input = Buffer.from(JSON.stringify({ ...AGENT, cwd: p.main }));
  const done = run(pkg, p, input, 2);
  assert.equal(done.status, 2);
  assert.ok(done.stdout.equals(stdoutFor(input)), "stdout byte for byte");
  assert.ok(done.stderr.equals(STDERR), `stderr byte for byte: ${done.stderr}`);
  const found = p.entries().filter((entry) => entry.signal === "blocked-tool");
  assert.equal(found.length, 1, JSON.stringify(p.entries()));
  assert.equal(found[0].subject, "fake-exit");
  assert.match(found[0].evidence, /builder/);
  assert.match(found[0].evidence, /first line ü/);
  assert.deepEqual(p.sessionStories().map((item) => item.id), [found[0].story], "on the session's retro story");
});

test("a hook exiting 2 on an input without agent_id leaves no entry", (t) => {
  const { p, pkg } = setup(t);
  const done = run(pkg, p, Buffer.from(JSON.stringify({ tool_name: "Bash", cwd: p.main })), 2);
  assert.equal(done.status, 2);
  assert.deepEqual(p.entries(), []);
});

// ---- 20: passthrough

test("hook() without agent_id: a 200 kB stdin reaches the hook whole, stdout and stderr come back byte for byte, the exit code is kept", (t) => {
  const { p, pkg } = setup(t);
  const input = Buffer.from(JSON.stringify({ tool_name: "Bash", cwd: p.main, pad: "é".repeat(100000) }));
  assert.ok(input.length > 200000);
  for (const exit of [0, 1, 2]) {
    const done = run(pkg, p, input, exit);
    assert.equal(done.status, exit, `exit ${exit}`);
    assert.ok(done.stdout.equals(stdoutFor(input)), `exit ${exit}: stdout byte for byte (the hook saw ${input.length} bytes)`);
    assert.ok(done.stderr.equals(STDERR), `exit ${exit}: stderr byte for byte`);
  }
});

// ---- 19: the writer never makes a hook wait

const MARGIN = 9000; // the writer's wait is 2000 ms; the store's default wait (10 s) must not be taken. Behaviour first: the one stderr line.

test("hook() with the store's lock held: the hook's exit code stays 2, one stderr line, no long wait", (t) => {
  const { p, pkg } = setup(t);
  p.holdLock(t);
  const done = run(pkg, p, Buffer.from(JSON.stringify({ ...AGENT, cwd: p.main })), 2);
  assert.equal(done.status, 2);
  assert.ok(done.stderr.toString().startsWith(STDERR.toString()), "the hook's stderr is first and whole");
  assert.equal(notRecorded(done.stderr.toString()).length, 1, done.stderr.toString());
  assert.ok(done.ms < MARGIN, `${done.ms} ms`);
});

test("known-errors with the store's lock held: exit 0, its context printed, one stderr line, no long wait", (t) => {
  const p = intake(t, { story: false });
  p.holdLock(t);
  const started = Date.now();
  const done = p.hook("known-errors", { hook_event_name: "PostToolUseFailure", session_id: "s1", tool_name: "Bash", tool_input: { command: "npm run x" }, error: "Cannot find module 'left-pad'" },
    { TRICKSTER_KNOWN_ERRORS_STATE: path.join(p.dir, "seen.json") });
  assert.equal(done.status, 0);
  assert.match(done.stdout, /Known error: /);
  assert.equal(notRecorded(done.stderr).length, 1, done.stderr);
  assert.ok(Date.now() - started < MARGIN);
});

test("agents-status with the store's lock held: a refused start still exits 2 with its Blocked line, plus one stderr line", (t) => {
  const p = intake(t, { story: false, config: { prGate: { testsFirst: ["feature"] } } });
  p.holdLock(t);
  const started = Date.now();
  const done = p.hook("agents-status", { hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: "builder", prompt: "Build the cart, no story named" } });
  assert.equal(done.status, 2, done.stderr);
  assert.match(done.stderr, /^Blocked: a builder start names no story/m);
  assert.equal(notRecorded(done.stderr).length, 1, done.stderr);
  assert.ok(Date.now() - started < MARGIN);
});
