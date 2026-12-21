// Story #264: the machine lock reads this process's own start time without starting a child process (no PowerShell
// on Windows, which can take longer than its 10 s timeout under load); a stored start matches a queried one within 2 s.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const childProcess = require("node:child_process");
const { ROOT } = require("../helpers/project");

const MODULE = path.join(ROOT, "scripts", "lib", "process-start.js");
const starts = () => require(MODULE); // inside each test: one missing export fails its tests only
const { tryMachineLock } = require(path.join(ROOT, "scripts", "lib", "artifacts.js"));
const PER_SECOND = { win32: 10000000n, linux: 100n }[process.platform]; // Windows: UTC ticks; Linux: clock ticks
const shift = (start, seconds) => (BigInt(start) + BigInt(seconds) * PER_SECOND).toString();
const platformSkip = PER_SECOND ? false : "start times are compared as text on this platform";

function lockFile(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster é start "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  return path.join(dir, "lane.json");
}

function idleChild(t) {
  const child = childProcess.spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"], { shell: false, windowsHide: true, stdio: "ignore" });
  t.after(() => { try { child.kill("SIGKILL"); } catch { /* already gone */ } });
  return child;
}

test("ownStart starts no child process and resolves", { timeout: 15000, skip: platformSkip }, async (t) => {
  const real = childProcess.execFile;
  let calls = 0;
  childProcess.execFile = () => { calls += 1; throw new Error("ownStart started a child process"); };
  delete require.cache[MODULE];
  t.after(() => { childProcess.execFile = real; delete require.cache[MODULE]; });
  const fresh = require(MODULE);
  const own = await fresh.ownStart();
  assert.match(own, /^\d+$/);
  assert.equal(calls, 0);
});

test("the Windows query runs no cmdlet, so PowerShell loads no module (#776)", { skip: process.platform !== "win32" && "Windows only" }, async (t) => {
  const real = childProcess.execFile;
  let command = "";
  childProcess.execFile = (file, args, options, done) => { command = args.at(-1); done(null, "1"); };
  delete require.cache[MODULE];
  t.after(() => { childProcess.execFile = real; delete require.cache[MODULE]; });
  await require(MODULE).processStart(process.pid);
  assert.match(command, /GetProcessById/);
  assert.doesNotMatch(command, /[A-Za-z]+-[A-Za-z]+/);
});

test("the Windows query runs in the temp folder, never in the caller's folder (#776)", { skip: process.platform !== "win32" && "Windows only" }, async (t) => {
  // PowerShell writes Microsoft\Windows\PowerShell\ModuleAnalysisCache into its working folder when the profile is
  // private: in a checkout that is an untracked file, and the check ends "check source changed while running"
  const real = { execFile: childProcess.execFile, execFileSync: childProcess.execFileSync };
  const cwds = [];
  childProcess.execFile = (file, args, options, done) => { cwds.push(options.cwd); done(null, "1"); };
  childProcess.execFileSync = (file, args, options) => { cwds.push(options.cwd); return "621355968000000000"; };
  delete require.cache[MODULE];
  t.after(() => { Object.assign(childProcess, real); delete require.cache[MODULE]; });
  const { processStart, startedAtSync } = require(MODULE);
  await processStart(process.pid);
  startedAtSync(process.pid + 1000000);
  assert.deepEqual(cwds.map((cwd) => fs.realpathSync.native(cwd)), Array(2).fill(fs.realpathSync.native(os.tmpdir())));
});

// #788: the same file came from the other PowerShell children; a cold sweep on the runner lives long enough to write it
for (const [name, rel, start] of [
  ["the job sweep", "scripts/codex/sweep.js", (sweep, dir) => sweep.sweep(dir)],
  ["the lane CPU setter", "scripts/lib/cpu.js", (cpu) => { cpu.setAffinity(process.pid, 4, { SystemRoot: process.env.SystemRoot }); }],
  ["the PATH shim's broadcast", "scripts/install/shim.js", (shim, dir) => shim.installShim({ home: dir, platform: "win32", registry: { get: () => null, set: () => {} } })],
  ["the 8.3 name of the lost-worktree tests (#663)", "test/helpers/lost-worktree.js", (helper, dir) => { try { helper.shortOf(dir); } catch { /* the stand-in answers nothing */ } }],
]) test(`${name} runs PowerShell in the temp folder, never in the caller's folder (#788)`, { timeout: 15000, skip: process.platform !== "win32" && "Windows only" }, (t) => {
  const dir = path.dirname(lockFile(t));
  const file = path.join(ROOT, rel);
  const real = { execFile: childProcess.execFile, execFileSync: childProcess.execFileSync, spawnSync: childProcess.spawnSync };
  const cwds = [];
  for (const call of Object.keys(real)) childProcess[call] = (shell, args, options) => { assert.match(shell, /powershell/i); cwds.push(options.cwd || process.cwd()); };
  delete require.cache[file];
  t.after(() => { Object.assign(childProcess, real); delete require.cache[file]; });
  start(require(file), dir);
  assert.deepEqual(cwds.map((cwd) => fs.realpathSync.native(cwd)), [fs.realpathSync.native(os.tmpdir())]);
});

// #788: starting PowerShell alone (`-Command exit`) took 4.6 to 8.0 s on a PC with 2 of 20 CPUs usable, the query up to 11 s
test("the start query waits for a PowerShell that needs 11 s to answer (#788)", { timeout: 15000, skip: process.platform !== "win32" && "Windows only" }, async (t) => {
  const real = { execFile: childProcess.execFile, execFileSync: childProcess.execFileSync };
  const killed = () => Object.assign(new Error("spawn powershell.exe ETIMEDOUT"), { code: "ETIMEDOUT" });
  childProcess.execFile = (file, args, options, done) => (options.timeout < 11000 ? done(killed(), "") : done(null, "621355968010000000"));
  childProcess.execFileSync = (file, args, options) => {
    if (options.timeout < 11000) throw killed();
    return "621355968010000000";
  };
  delete require.cache[MODULE];
  t.after(() => { Object.assign(childProcess, real); delete require.cache[MODULE]; });
  assert.equal(await require(MODULE).processStart(process.pid), "621355968010000000");
  assert.equal(require(MODULE).startedAtSync(process.pid), 1000);
});

test("the derived own start and the queried start of this process agree within 2 s", { timeout: 30000, skip: platformSkip }, async () => {
  const { ownStart, processStart, sameStart } = starts();
  const own = await ownStart();
  const queried = await processStart(process.pid);
  assert.ok(queried, "the platform query read this process's start");
  assert.equal(sameStart(own, queried), true, `${own} vs ${queried}`);
});

test("a live holder whose queried start is 1 s from the stored one keeps the lock", { timeout: 15000, skip: platformSkip }, async (t) => {
  const file = lockFile(t);
  const holder = idleChild(t);
  const stored = await starts().ownStart(); // any start in the platform's unit
  fs.writeFileSync(file, JSON.stringify({ pid: holder.pid, startedAt: "2026-11-27T10:00:00.001Z", start: stored }));
  const real = starts().processStart;
  starts().processStart = async () => shift(stored, 1);
  t.after(() => { starts().processStart = real; });
  const result = await tryMachineLock(file, {});
  assert.equal(result.release, undefined, "the lock was not taken");
  assert.equal(result.again, undefined, "the lock was not freed as stale");
  assert.equal(result.holder.pid, holder.pid);
  assert.equal(JSON.parse(fs.readFileSync(file, "utf8")).pid, holder.pid, "the holder's lock is untouched");
});

test("a live pid whose queried start is 1 h from the stored one is PID reuse: the lock is freed", { timeout: 15000, skip: platformSkip }, async (t) => {
  const file = lockFile(t);
  const other = idleChild(t);
  const stored = await starts().ownStart();
  fs.writeFileSync(file, JSON.stringify({ pid: other.pid, startedAt: "2026-11-27T10:00:00.002Z", start: stored }));
  const real = starts().processStart;
  starts().processStart = async () => shift(stored, 3600);
  t.after(() => { starts().processStart = real; });
  const result = await tryMachineLock(file, {});
  assert.equal(result.again, true, "the stale lock was removed");
  assert.equal(fs.existsSync(file), false);
});

test("a lock this process wrote with an older version (the exact queried start) still counts as held", { timeout: 30000, skip: platformSkip }, async (t) => {
  const file = lockFile(t);
  const exact = await starts().processStart(process.pid);
  assert.ok(exact, "the platform query read this process's start");
  fs.writeFileSync(file, JSON.stringify({ pid: process.pid, startedAt: "2026-11-27T10:00:00.003Z", processStart: exact }));
  const result = await tryMachineLock(file, {});
  assert.equal(result.again, undefined, "the lock was not freed as stale");
  assert.equal(result.holder.pid, process.pid);
});

// The rule of every older version (artifacts.js tryMachineLock up to 0.1.4-dev.13): no `processStart`, no start check.
const oldRuleStale = (holder, queried) => Boolean(holder.processStart) && queried !== holder.processStart;

test("a lock this version writes stores `start`, not `processStart`, so an older version keeps the live holder", { timeout: 15000 }, async (t) => {
  const file = lockFile(t);
  const taken = await tryMachineLock(file, { worktree: "wt" });
  t.after(() => taken.release?.());
  const lock = JSON.parse(fs.readFileSync(file, "utf8"));
  assert.equal(lock.start, await starts().ownStart());
  assert.equal("processStart" in lock, false);
  assert.equal(oldRuleStale(lock, "the exact start an older version queries"), false);
});

// #753: a check record is running only while its own process lives, not whatever process Windows gave its pid to.
const CHECKS = path.join(ROOT, "scripts", "lib", "check-runs.js");

/** A record with one running lane, its `at` and its file time both `msAgo` old, read as the dashboard reads it */
function checkRun(t, pid, msAgo) {
  const dir = path.dirname(lockFile(t));
  const file = path.join(dir, "checks", "1-run.json");
  const at = new Date(Date.now() - msAgo);
  fs.mkdirSync(path.dirname(file));
  fs.writeFileSync(file, JSON.stringify({ at: at.toISOString(), pid, lanes: [{ name: "unit", status: "running" }] }));
  fs.utimesSync(file, at, at);
  return require(CHECKS).readChecks(dir)[0];
}

test("a check whose pid now belongs to a process started after the record is not running", { timeout: 30000, skip: platformSkip }, (t) => {
  const run = checkRun(t, idleChild(t).pid, 24 * 3600000);
  assert.equal(require(CHECKS).isRunning(run), false);
});

test("a check whose process started before the record is running", { timeout: 30000 }, (t) => {
  const run = checkRun(t, idleChild(t).pid, 0);
  assert.equal(require(CHECKS).isRunning(run), true);
});

test("a check whose process start cannot be read stays running", { timeout: 30000 }, (t) => {
  const run = checkRun(t, idleChild(t).pid, 24 * 3600000);
  const unreadable = () => { throw new Error("the start time cannot be read"); };
  const stubs = [[childProcess, "execFile"], [childProcess, "execFileSync"], [childProcess, "execSync"], [childProcess, "spawnSync"]]
    .map(([owner, name]) => [owner, name, owner[name], unreadable]);
  for (const [owner, name] of [[fs, "readFileSync"], [fs.promises, "readFile"]]) {
    const real = owner[name];
    stubs.push([owner, name, real, (file, ...rest) => (String(file).startsWith("/proc/") ? unreadable() : real(file, ...rest))]);
  }
  const fresh = () => { delete require.cache[CHECKS]; delete require.cache[MODULE]; };
  t.after(() => { for (const [owner, name, real] of stubs) owner[name] = real; fresh(); });
  for (const [owner, name, , stub] of stubs) owner[name] = stub;
  fresh(); // a module that took its reader at load takes the stub
  assert.equal(require(CHECKS).isRunning(run), true);
});
