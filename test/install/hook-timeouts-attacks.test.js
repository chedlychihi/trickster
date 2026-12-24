// #410 attack list (docs/specs/hook-timeouts.md "Attacks", security spec pass): what the combined shell-gates hook must not
// weaken. A1 order and a bounded pr-format read, A2 one try/catch per gate, A3 a prompting result never ends the loop, A4 one
// JSON object and never an allow, A6 every input field reaches the gates, A10 one node start; B1 pinned.js's own timeout.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const { spawnSync, execFileSync } = require("node:child_process");
const { copyTree } = require("../helpers/project");

const ROOT = path.join(__dirname, "..", "..");
const GATES = path.join(ROOT, "scripts", "hooks", "shell-gates.js");
const folder = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster é gates "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } catch { /* never throws */ } });
  return dir;
};
// the process runs in another folder with no CLAUDE_PROJECT_DIR (a session sets it): only the input's cwd can reach a gate
const { CLAUDE_PROJECT_DIR: _unset, ...ENV } = process.env;
const gates = (cwd, input, timeout = 60000) => spawnSync(process.execPath, [GATES], {
  input: typeof input === "string" ? input : JSON.stringify({ hook_event_name: "PreToolUse", tool_name: "Bash", cwd, ...input }), cwd: os.tmpdir(), env: ENV, encoding: "utf8", windowsHide: true, timeout,
});
const HUNG_MS = 20000; // a gate that has not answered by now is hung
const bash = (command, more = {}) => ({ tool_input: { command, ...more } });

// ---------- A1: git-flags first, pr-format last and bounded
test("A1: with pr-format and git-flags both refusing, shell-gates answers with git-flags' message (git-flags runs first)", (t) => {
  const run = gates(folder(t), bash('gh pr create --title "/x" --body-file b.md && git commit --no-verify -m x'));
  assert.equal(run.status, 2, run.stderr);
  assert.match(run.stderr, /skips git hooks/);
  assert.doesNotMatch(run.stderr, /MSYS_NO_PATHCONV/);
});

test("A1: pr-format reads a --body-file only when it is a regular file under 1 MB (readBody)", (t) => {
  const { readBody } = require("../../scripts/hooks/pr-format");
  const dir = folder(t);
  fs.mkdirSync(path.join(dir, "sub"));
  fs.writeFileSync(path.join(dir, "ok.md"), "## A\n- é\n");
  fs.writeFileSync(path.join(dir, "big.md"), Buffer.alloc(1024 * 1024 + 1, "x"));
  assert.equal(readBody(dir, "ok.md"), "## A\n- é\n");
  assert.equal(readBody(dir, "sub"), null, "a directory is not read");
  assert.equal(readBody(dir, "big.md"), null, "a file over the cap is not read");
  assert.equal(readBody(dir, "missing.md"), null);
  // the device and UNC namespaces are never opened (SMB would send the user's NTLM hash; a pipe never ends): null before any stat
  const started = Date.now();
  for (const unc of ["\\\\192.0.2.1\\s\\b.md", "//192.0.2.1/s/b.md", "\\\\.\\pipe\\x", "\\\\?\\C:\\x"]) assert.equal(readBody(dir, unc), null, unc);
  assert.ok(Date.now() - started < 2000, "returned without touching the network");
});

test("A1: a --body-file that is a named pipe nobody writes to cannot make a later `git commit --no-verify` pass", { skip: process.platform !== "win32" && "named pipes: Windows" }, async (t) => {
  const dir = folder(t);
  fs.writeFileSync(path.join(dir, "trickster.config.json"), JSON.stringify({ version: 1 }));
  const pipe = `\\\\.\\pipe\\trk-${process.pid}-${Date.now()}`;
  const server = net.createServer(() => {});
  t.after(() => server.close());
  await new Promise((resolve) => server.listen(pipe, resolve));
  // spawnSync would block this process, which holds the pipe server: the hook runs asynchronously
  const child = require("node:child_process").spawn(process.execPath, [GATES], { cwd: dir, windowsHide: true, stdio: ["pipe", "ignore", "pipe"] });
  t.after(() => child.kill());
  let stderr = "";
  child.stderr.on("data", (chunk) => { stderr += chunk; });
  child.stdin.end(JSON.stringify({ hook_event_name: "PreToolUse", tool_name: "Bash", cwd: dir, tool_input: { command: `gh pr create --title x --body-file ${pipe} ; git commit --no-verify -m x` } }));
  const code = await new Promise((resolve) => { const timer = setTimeout(() => resolve("hung"), HUNG_MS); child.on("close", (status) => { clearTimeout(timer); resolve(status); }); });
  assert.equal(code, 2, `refused within 20 s (stderr: ${stderr})`);
  assert.match(stderr, /skips git hooks/);
  // the pipe alone (nothing else refuses): pr-format never reads it, so the hook answers 0 within 20 s
  const alone = require("node:child_process").spawn(process.execPath, [GATES], { cwd: dir, windowsHide: true, stdio: ["pipe", "ignore", "ignore"] });
  t.after(() => alone.kill());
  alone.stdin.end(JSON.stringify({ hook_event_name: "PreToolUse", tool_name: "Bash", cwd: dir, tool_input: { command: `gh pr create --title x --body-file ${pipe}` } }));
  const status = await new Promise((resolve) => { const timer = setTimeout(() => resolve("hung"), HUNG_MS); alone.on("close", (done) => { clearTimeout(timer); resolve(done); }); });
  assert.equal(status, 0, "the pipe is never read");
});

// ---------- A2: runGates, one try/catch per gate
test("A2: runGates runs every gate: a throwing gate never skips the next; 2 only when a gate refused; a throw leaves one stderr line", () => {
  const { runGates } = require("../../scripts/hooks/shell-gates");
  const io = () => { const seen = { err: [], out: [] }; return { seen, err: (text) => seen.err.push(text), out: (text) => seen.out.push(text) }; };
  const boom = { name: "boom", check: () => { throw new Error("kaboom"); } };
  const refuse = { name: "refuse", check: () => ({ code: 2, message: "Blocked: no" }) };
  const fine = { name: "fine", check: () => ({ code: 0 }) };
  const a = io();
  assert.equal(runGates({}, [boom, refuse], a), 2);
  assert.ok(a.seen.err.join("").includes("Blocked: no"));
  const b = io();
  assert.equal(runGates({}, [boom, fine], b), 0);
  assert.equal(b.seen.err.length, 1, "one line for the throw");
  assert.match(b.seen.err[0], /boom/);
  assert.equal(runGates({}, [fine, refuse, boom], io()), 2, "a later throw never undoes a refusal");
  // a prompting result (code 0 with context) never ends the loop, and on a refusal stdout stays empty
  const ctx = { name: "ctx", check: () => ({ code: 0, context: "c" }) };
  const c = io();
  assert.equal(runGates({}, [ctx, refuse], c), 2);
  assert.deepEqual(c.seen.out, [], "on exit 2 stderr only");
  const d = io();
  assert.equal(runGates({}, [ctx, fine], d), 0);
  assert.equal(d.seen.out.length, 1, "exactly one JSON object");
  assert.ok(JSON.stringify(JSON.parse(d.seen.out[0])).includes('"c"'));
});

test("A2: input `null` passes (exit 0) like each gate alone, never a crash exit 1", (t) => {
  assert.equal(gates(folder(t), "null").status, 0);
  assert.equal(gates(folder(t), '{"tool_input":null,"tool_name":"Bash"}').status, 0);
});

// ---------- A3 + A4: a prompting trap never ends the loop; stdout is one JSON object and never an allow
test("A3: `git reset --hard origin/main` alone passes with exactly one JSON context object; followed by `git commit --no-verify` it is refused", (t) => {
  const cwd = folder(t);
  const alone = gates(cwd, bash("git reset --hard origin/main"));
  assert.equal(alone.status, 0, alone.stderr);
  const one = JSON.parse(alone.stdout);
  assert.equal(typeof one.hookSpecificOutput.additionalContext, "string");
  const chained = gates(cwd, bash("git reset --hard origin/main && git commit --no-verify -m x"));
  assert.equal(chained.status, 2, chained.stdout);
  assert.match(chained.stderr, /skips git hooks/);
  assert.equal(chained.stdout, "", "on a refusal stderr only");
});

test("A4: shell-gates never allows: a lone trickster change answers ask (#1317), no other command gets a decision", (t) => {
  const cwd = folder(t);
  const keys = (value) => (value && typeof value === "object" ? Object.entries(value).flatMap(([key, inner]) => [key, ...keys(inner)]) : []);
  for (const command of ["ls", "git status", "git reset --hard origin/main", "git merge --no-commit origin/main", 'echo "gh pr create --body x"']) {
    const run = gates(cwd, bash(command));
    assert.equal(run.status, 0, `${command}: ${run.stderr}`);
    if (run.stdout.trim()) {
      const parsed = JSON.parse(run.stdout); // one object, not two glued together
      assert.deepEqual(keys(parsed).filter((key) => ["permissionDecision", "decision"].includes(key)), [], command);
    }
  }
  assert.ok(run_reset_has_output(cwd), "the prompting trap's context is kept");
  const change = gates(cwd, bash("trickster setup --allow"));
  assert.equal(change.status, 0, change.stderr);
  assert.ok(change.stdout.trim(), "a change is answered");
  const said = JSON.parse(change.stdout);
  assert.equal(said.hookSpecificOutput.permissionDecision, "ask");
  assert.ok(!keys(said).includes("decision"));
});
const run_reset_has_output = (cwd) => gates(cwd, bash("git reset --hard origin/main")).stdout.trim().length > 0;

// ---------- A6: every input field reaches the gates
test("A6: agent_id reaches git-flags (a subagent's `trickster setup` is refused); a missing tool_name still checks both shells; run_in_background reaches shell-traps", (t) => {
  const cwd = folder(t);
  const setup = gates(cwd, { agent_id: "a1", ...bash("trickster setup --answers a.json") });
  assert.equal(setup.status, 2, setup.stderr);
  assert.match(setup.stderr, /never runs trickster setup/);
  assert.equal(gates(cwd, bash("trickster setup --answers a.json")).status, 0, "the main conversation may");
  const noTool = JSON.stringify({ hook_event_name: "PreToolUse", tool_input: { command: "git commit -n -m x" } });
  assert.equal(gates(cwd, noTool).status, 2);
  assert.equal(gates(cwd, bash("sleep 5", { run_in_background: true })).status, 0);
  assert.equal(gates(cwd, bash("sleep 5")).status, 2);
});

test("A6: cwd reaches pr-format: a project with a PR template refuses a body missing a heading", (t) => {
  const dir = folder(t);
  fs.writeFileSync(path.join(dir, "trickster.config.json"), JSON.stringify({ version: 1 }));
  fs.mkdirSync(path.join(dir, ".github"));
  fs.writeFileSync(path.join(dir, ".github", "pull_request_template.md"), "## What changed\n- what changed, in one line each\n\n## How it was tested\n- the commands and their counts\n");
  fs.writeFileSync(path.join(dir, "body.md"), "## What changed\n- the cart total\n");
  const run = gates(dir, bash('gh pr create --title "Cart" --body-file body.md'));
  assert.equal(run.status, 2, run.stderr);
  assert.match(run.stderr, /missing "## How it was tested"/);
});

// ---------- A10: one node start in fact
test("A10: shell-gates runs the four gates in its own process (no child_process in it)", () => {
  assert.doesNotMatch(fs.readFileSync(GATES, "utf8"), /child_process/);
});

// ---------- B1: pinned.js's own timeout
const PARTS = ["bin", "scripts", "hooks", ".claude-plugin", "package.json"];
const SLOW = "const fs = require('node:fs');\nsetTimeout(() => { fs.writeFileSync(process.env.SLOW_MARKER, 'ran on'); }, 3000);\nsetTimeout(() => {}, 8000); // ends by itself: no process is left after a test\n";

test("B1: a hook that runs past pinned.js's timeout refuses a git commit, push or merge, and lets any other command pass with a visible line", (t) => {
  const dir = folder(t);
  const main = path.join(dir, "my project");
  fs.mkdirSync(main);
  const git = (...args) => execFileSync("git", ["-c", "core.autocrlf=false", ...args], { cwd: main, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  git("init", "-q", "-b", "main");
  fs.writeFileSync(path.join(main, "trickster.config.json"), JSON.stringify({ version: 1, trickster: pkg.version }));
  fs.writeFileSync(path.join(main, ".gitignore"), ".trickster/\n");
  const { hashDir } = require(path.join(ROOT, "hooks", "pinned.js"));
  const copy = path.join(main, ".trickster", "pkg", `v${pkg.version}`);
  for (const part of PARTS) copyTree(path.join(ROOT, part), path.join(copy, part));
  fs.writeFileSync(path.join(copy, "scripts", "hooks", "slow.js"), SLOW);
  fs.writeFileSync(path.join(main, ".trickster", "pkg", `v${pkg.version}.json`), JSON.stringify({ version: pkg.version, commit: "0".repeat(40), sha256: hashDir(copy) }));
  const marker = path.join(dir, "slow-ran");
  const fire = (command) => spawnSync(process.execPath, [path.join(ROOT, "hooks", "pinned.js"), "slow"], {
    cwd: main, encoding: "utf8", windowsHide: true, timeout: 30000,
    input: JSON.stringify({ hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command } }),
    env: { ...process.env, CLAUDE_PROJECT_DIR: main, TRICKSTER_HOOK_TIMEOUT_MS: "1500", SLOW_MARKER: marker },
  });
  for (const command of ["git commit -m x", "git push origin feature/x", "gh pr merge 5", "gh api -X PUT repos/o/r/pulls/5/merge"]) { // #824: the merge calls too
    const run = fire(command);
    assert.equal(run.status, 2, `${command}: ${run.stderr}`);
    assert.match(run.stderr, /time/i);
  }
  const other = fire("ls");
  assert.equal(other.status, 0, other.stderr);
  assert.match(other.stderr, /slow.+time|time.+slow/i, "a visible line naming the hook and the timeout");
  // the timeout kills the hook's own process too (bin/trickster.js's spawn is bounded): it never gets to its 3 s write
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 4000);
  assert.equal(fs.existsSync(marker), false, "the hook was stopped, not left running");
});

// ---------- review round 1
test("R1: a gate that throws on a git commit or push refuses (exit 2); on another command the loop goes on with a stderr line", () => {
  const { runGates } = require("../../scripts/hooks/shell-gates");
  const io = () => { const seen = { err: [] }; return { seen, err: (text) => seen.err.push(text), out: () => {} }; };
  const boom = { name: "boom", check: () => { throw new Error("kaboom"); } };
  const fine = { name: "fine", check: () => ({ code: 0 }) };
  for (const command of ["git commit --no-verify -m x", "git push origin feature/x"]) {
    const seen = io();
    assert.equal(runGates({ tool_input: { command } }, [boom, fine], seen), 2, command);
    assert.match(seen.seen.err.join(""), /boom/);
  }
  assert.equal(runGates({ tool_input: { command: "ls" } }, [boom, fine], io()), 0);
});

test("R1: TRICKSTER_HOOK_TIMEOUT_MS must be a finite number; the bin's bound is at least 1 ms (0 would mean no limit)", () => {
  const { hookMs } = require("../../hooks/pinned.js");
  assert.equal(hookMs({ TRICKSTER_HOOK_TIMEOUT_MS: "Infinity" }), 50000);
  assert.equal(hookMs({ TRICKSTER_HOOK_TIMEOUT_MS: "abc" }), 50000);
  assert.equal(hookMs({}), 50000);
  assert.equal(hookMs({ TRICKSTER_HOOK_TIMEOUT_MS: "1" }), 1);
  const run = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "hook", "shell-gates"], {
    input: JSON.stringify({ hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command: "ls" } }),
    env: { ...ENV, TRICKSTER_HOOK_TIMEOUT_MS: "1" }, encoding: "utf8", windowsHide: true, timeout: 30000,
  });
  assert.equal(run.status, 124, `a 1 ms limit kills the hook, not "no limit": ${run.stderr}`);
});

test("R1: readBody refuses a link to a regular file", (t) => {
  const { readBody } = require("../../scripts/hooks/pr-format");
  const dir = folder(t);
  fs.writeFileSync(path.join(dir, "ok.md"), "## A\n");
  try { fs.symlinkSync(path.join(dir, "ok.md"), path.join(dir, "link.md")); } catch (error) { t.skip(`no symlink here (${error.code})`); return; }
  assert.equal(readBody(dir, "ok.md"), "## A\n");
  assert.equal(readBody(dir, "link.md"), null);
});
