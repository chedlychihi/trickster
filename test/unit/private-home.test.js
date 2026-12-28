// The test helpers give each test process a private home (#275 fix round 1): `trickster update` refreshes the PATH
// shim in the home, and doctor reads it, so a test run never touches the owner's real ~/.trickster. Also: doctor's
// old-runner note leaves its exit code as it was. The user Path is never read or written (a stub registry).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, ROOT, minimalConfig, DEV_CHANNEL, HOME, shimRunner } = require("../helpers/project");

const RUNNER_SRC = path.join(ROOT, "scripts", "install", "shim-run.js");
const STALE = 'process.stderr.write("OLD-RUNNER\\n"); process.exitCode = 1;\n';
const real = (dir) => fs.realpathSync.native(dir).toLowerCase();
const noPath = { get() { throw new Error("the user Path was read"); }, set() { throw new Error("the user Path was written"); } };
const remove = (dir) => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } };
const temp = (t) => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster home é ")); t.after(() => remove(dir)); return dir; };

/** A shim installed in `home` with a runner from an older version: its runner path */
function staleShim(home) {
  const { dir } = require(path.join(ROOT, "scripts", "install", "shim.js")).installShim({ home, registry: { get: () => ({ value: path.join(home, ".trickster", "bin"), type: "REG_EXPAND_SZ" }), set: noPath.set }, broadcast: () => {} });
  const runner = path.join(dir, shimRunner());
  fs.writeFileSync(runner, STALE);
  return runner;
}

/** Fails unless `home` is the helpers' private home: a folder in the temp folder, never the user's real profile */
function assertPrivate(home, label) {
  assert.ok(HOME, "the helpers export their private HOME");
  assert.equal(home, HOME, `${label} is the helpers' private home`);
  assert.notEqual(real(home), real(os.userInfo().homedir), `${label} is not the real home`);
  assert.ok(real(home).startsWith(real(os.tmpdir())), `${label} (${home}) is in the temp folder`);
}

test("the test helpers point HOME, USERPROFILE and os.homedir() at a private temp home", () => {
  assertPrivate(process.env.HOME, "HOME");
  assertPrivate(process.env.USERPROFILE, "USERPROFILE");
  assertPrivate(os.homedir(), "os.homedir()");
});

test("trickster update run with the test's own env refreshes the private home's shim, never a home outside the test", (t) => {
  assertPrivate(os.homedir(), "os.homedir()"); // before any write: a real home is never touched
  const outside = temp(t);
  const outsideRunner = staleShim(outside);
  const runner = staleShim(os.homedir());
  t.after(() => remove(path.join(os.homedir(), ".trickster")));
  const { sourceRepo } = require("../helpers/source");
  const p = project(t, { config: minimalConfig({ ...DEV_CHANNEL, branches: { base: "main" } }) });
  const done = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "update", "--source", sourceRepo(t).dir], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000 });
  assert.equal(done.status, 0, done.stdout + done.stderr);
  assert.equal(fs.readFileSync(runner, "utf8"), fs.readFileSync(RUNNER_SRC, "utf8"), "the private home's runner refreshed");
  assert.equal(fs.readFileSync(outsideRunner, "utf8"), STALE, "the home outside the run is untouched");
});

test("doctor's exit code is the same with and without the old-runner note", (t) => {
  const p = project(t);
  const doctor = (home) => spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "doctor"], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, HOME: home, USERPROFILE: home } });
  const stale = temp(t);
  staleShim(stale);
  const noted = doctor(stale);
  const plain = doctor(temp(t));
  assert.match(noted.stdout, /trickster-shim(?:-win)?\.js/, noted.stdout);
  assert.doesNotMatch(plain.stdout, /trickster-shim(?:-win)?\.js/, plain.stdout);
  assert.equal(noted.status, plain.status, noted.stdout + noted.stderr);
});
