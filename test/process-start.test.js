// Story #264: the machine lock reads this process's own start time without starting a child process (no PowerShell
// on Windows, which can take longer than its 10 s timeout under load); a stored start matches a queried one within 2 s.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const childProcess = require("node:child_process");
const { ROOT } = require("./helpers/project");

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
