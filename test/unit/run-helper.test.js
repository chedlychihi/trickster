// #836 (docs/specs/one-git-helper.md, Test plan 1): the one subprocess helper scripts/lib/run.js.
// Interface held: DEFAULT_TIMEOUT_MS, run(file, args, opts) -> stdout, RunError { name, code: exit|timeout|spawn, status, stderr },
// git(root, ...args), gitWith(ms | () => ms). run.js is required inside each test so a missing module fails that test only.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const MODULE = path.join(__dirname, "..", "..", "scripts", "lib", "run.js");
const lib = () => { assert.ok(fs.existsSync(MODULE), "scripts/lib/run.js is not built"); return require(MODULE); };
const T = { timeout: 60000 };
const NODE = process.execPath;

const tmp = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster run é ü "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  return dir;
};
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
/** poll until `done()` or the deadline; never a fixed wait */
const until = async (done, ms = 15000) => { const end = Date.now() + ms; while (!done() && Date.now() < end) await new Promise((r) => setTimeout(r, 50)); return done(); };
/** a child that records its pid in `file`, then hangs */
const HANG = ["-e", "require('fs').writeFileSync(process.argv[1], String(process.pid)); setInterval(() => {}, 1000)"];
const caught = (fn) => { try { fn(); } catch (error) { return error; } assert.fail("expected a throw"); };

test("default bound is a finite positive number of ms", T, () => {
  const { DEFAULT_TIMEOUT_MS } = lib();
  assert.ok(Number.isInteger(DEFAULT_TIMEOUT_MS) && DEFAULT_TIMEOUT_MS > 0 && DEFAULT_TIMEOUT_MS <= 600000, String(DEFAULT_TIMEOUT_MS));
});

test("the default timeout kills a hung child and throws code timeout", T, async (t) => {
  const { run } = lib();
  const file = path.join(tmp(t), "pid.txt");
  const before = process.env.TRICKSTER_RUN_TIMEOUT_MS;
  process.env.TRICKSTER_RUN_TIMEOUT_MS = "800";
  t.after(() => { if (before === undefined) delete process.env.TRICKSTER_RUN_TIMEOUT_MS; else process.env.TRICKSTER_RUN_TIMEOUT_MS = before; });
  let pid = 0;
  t.after(() => { if (pid && alive(pid)) { try { process.kill(pid, "SIGKILL"); } catch { /* gone */ } } });
  const error = caught(() => run(NODE, [...HANG, file]));
  assert.equal(error.code, "timeout");
  pid = Number(fs.readFileSync(file, "utf8"));
  assert.ok(await until(() => !alive(pid)), `child ${pid} still running after the timeout`);
});

test("an option timeout beats the default", T, (t) => {
  const { run } = lib();
  const file = path.join(tmp(t), "pid.txt");
  let pid = 0;
  t.after(() => { if (pid && alive(pid)) { try { process.kill(pid, "SIGKILL"); } catch { /* gone */ } } });
  const started = Date.now();
  const error = caught(() => run(NODE, [...HANG, file], { timeout: 600 }));
  try { pid = Number(fs.readFileSync(file, "utf8")); } catch { /* never started */ }
  assert.equal(error.code, "timeout");
  assert.ok(Date.now() - started < 30000, "the option bound was not used");
});

test("a failing exit is a RunError with code exit, status and stderr", T, () => {
  const { run, RunError } = lib();
  const error = caught(() => run(NODE, ["-e", "process.stderr.write('SECRET-BYTES'); process.exit(3)"]));
  assert.ok(error instanceof RunError && error instanceof Error);
  assert.equal(error.name, "RunError");
  assert.equal(error.code, "exit");
  assert.equal(error.status, 3);
  assert.equal(error.stderr, "SECRET-BYTES");
});

test("the error message never carries stderr or later arguments", T, () => {
  const { run } = lib();
  const error = caught(() => run(NODE, ["-e", "process.stderr.write('SECRET-BYTES'); process.exit(1)", "https://user:TOKEN@example.com/r.git"]));
  assert.doesNotMatch(error.message, /SECRET-BYTES|TOKEN/);
  assert.match(error.message, /failed/);
});

test("a missing binary is a RunError with code spawn", T, () => {
  const { run } = lib();
  const error = caught(() => run("trickster-no-such-binary-836", ["x"]));
  assert.equal(error.name, "RunError");
  assert.equal(error.code, "spawn");
});

test("returns stdout raw and passes tricky arguments unchanged (no shell)", T, () => {
  const { run } = lib();
  const args = ["a b", 'say "hi"', "x&y", "%PATH%", "a^b", "p|q", "été ü", "it's", ""];
  const out = run(NODE, ["-e", "process.stdout.write(JSON.stringify(process.argv.slice(1)) + '\\n')", ...args]);
  assert.deepEqual(JSON.parse(out), args);
  assert.ok(out.endsWith("\n"), "stdout is returned raw, not trimmed");
});

test("runs in the given cwd with spaces and non-ASCII letters, and feeds input", T, (t) => {
  const { run } = lib();
  const dir = tmp(t);
  const out = run(NODE, ["-e", "process.stdout.write(process.cwd() + '|' + require('fs').readFileSync(0, 'utf8'))"], { cwd: dir, input: "from input" });
  const [cwd, input] = out.split("|");
  assert.equal(fs.realpathSync.native(cwd), fs.realpathSync.native(dir));
  assert.equal(input, "from input");
});

/** a repo in a folder with spaces and non-ASCII letters */
const repo = (t) => {
  const dir = tmp(t);
  const git = (...a) => assert.equal(spawnSync("git", a, { cwd: dir, windowsHide: true }).status, 0, a.join(" "));
  git("init", "-q", "-b", "main"); git("config", "user.email", "t@example.com"); git("config", "user.name", "T");
  fs.writeFileSync(path.join(dir, "f é.txt"), "x\n"); git("add", "-A"); git("commit", "-q", "-m", "first");
  return dir;
};

test("git(root, ...args) reads a repo in a folder with spaces and non-ASCII letters", T, (t) => {
  const { git } = lib();
  const dir = repo(t);
  assert.equal(git(dir, "log", "-1", "--format=%s").trim(), "first");
  assert.match(git(dir, "ls-files", "-z"), /f é\.txt/);
});

test("git outside a repo is a RunError with code exit", T, (t) => {
  const { git } = lib();
  const error = caught(() => git(tmp(t), "rev-parse", "--show-toplevel"));
  assert.equal(error.name, "RunError");
  assert.equal(error.code, "exit");
});

test("gitWith takes a bound in ms or a function giving it per call, same error shape", T, (t) => {
  const { gitWith } = lib();
  const dir = repo(t);
  const calls = [];
  assert.equal(gitWith(() => { calls.push(1); return 20000; })(dir, "rev-parse", "--abbrev-ref", "HEAD").trim(), "main");
  assert.equal(gitWith(20000)(dir, "rev-parse", "--abbrev-ref", "HEAD").trim(), "main");
  assert.equal(calls.length, 1, "the function is asked once per call");
  assert.equal(caught(() => gitWith(20000)(dir, "no-such-subcommand-836")).code, "exit");
});
