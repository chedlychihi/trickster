// #851 part B (docs/specs/safety-before-release.md, Test plan "dead-lock"): a lock whose number another process holds
// now frees itself on Windows, or its refusal names the file to delete. The number is held by a real second process;
// the platform and its start time are faked (no PowerShell), and the waits run on a faked clock.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn, execFileSync } = require("node:child_process");

const T = { timeout: 120000 };
const HOUR = 3600000;
const CHILD = path.join(__dirname, "..", "helpers", "dead-lock-child.js");
const starts = require("../../scripts/lib/process-start");

function folder(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster é ü dead "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); } catch { /* left in temp */ } });
  return dir;
}

/** a real process that now holds the number a dead program's lock names */
function holder(t) {
  const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { cwd: os.tmpdir(), stdio: "ignore", windowsHide: true });
  t.after(() => { child.kill("SIGKILL"); });
  return child.pid;
}

/** the libs loaded anew, so they see the fakes however they import them; `started`: what the lookup answers */
function fake(t, { platform, started }) {
  const looked = [];
  t.mock.method(starts, "startedAtSync", (pid) => { looked.push(pid); return started(pid); });
  if (platform) {
    const real = Object.getOwnPropertyDescriptor(process, "platform");
    Object.defineProperty(process, "platform", { ...real, value: platform });
    t.after(() => Object.defineProperty(process, "platform", real));
  }
  const libs = ["stale-lock", "artifacts", "coordinator"].map((name) => require.resolve(`../../scripts/lib/${name}`));
  for (const file of libs) delete require.cache[file];
  return { looked, withLock: require(libs[1]).withLock, acquireCoordinator: require(libs[2]).acquireCoordinator };
}

/** a clock only the waiter's own pauses move: the 10 s wait takes no time */
function clock(t) {
  const real = Date.now;
  let ahead = 0, pauses = 0;
  t.mock.method(Date, "now", () => real() + ahead);
  return { timeoutMs: 10000, everyMs: 1000, pause: (ms) => { ahead += ms; if (++pauses > 200) throw new Error("the waiter never ends"); } };
}

const text = (pid, at) => JSON.stringify({ pid, ...(at === null ? {} : { at: new Date(at).toISOString() }) });
/** stories.json locked an hour ago (`at` null: no time in it) by a program whose number `pid` has now */
function locked(t, pid, at = Date.now() - HOUR) {
  const file = path.join(folder(t), "stories.json");
  const lock = `${file}.lock`;
  fs.writeFileSync(lock, text(pid, at));
  return { file, lock, before: fs.readFileSync(lock, "utf8") };
}

test("withLock takes over a lock older than the process that holds its number now", { ...T, skip: process.platform === "win32" ? false : "Windows only: only there is a process start compared with a lock" }, (t) => {
  const pid = holder(t);
  const { file, lock } = locked(t, pid);
  const { withLock } = fake(t, { started: () => Date.now() - 1000 });
  assert.equal(withLock(file, () => "ran", clock(t)), "ran");
  assert.equal(fs.existsSync(lock), false);
});

// started: the holder's start after the lock's time, in ms (null: unreadable); at: "now", null (no time) or an hour ago
for (const [name, given] of [
  ["its holder started before the lock", { started: -2 * HOUR }],
  ["it is younger than 60 s", { at: "now", started: 5000 }],
  ["it has no time in it", { at: null, started: 0 }],
  ["the start cannot be read", { started: null }],
  ["the wait is under 10 s (no lookup)", { started: 5000, timeoutMs: 9999 }],
]) {
  test(`(guard) withLock keeps a lock held when ${name}`, T, (t) => {
    const pid = holder(t);
    const now = Date.now();
    const at = given.at === null ? null : given.at === "now" ? now : now - HOUR;
    const { file, lock, before } = locked(t, pid, at);
    const { withLock, looked } = fake(t, { platform: "win32", started: () => (given.started === null ? null : (at ?? now) + given.started) });
    const options = { ...clock(t), ...(given.timeoutMs ? { timeoutMs: given.timeoutMs } : {}) };
    assert.throws(() => withLock(file, () => assert.fail("the work ran"), options), new RegExp(`is locked by pid ${pid}`));
    assert.equal(fs.readFileSync(lock, "utf8"), before);
    if (given.timeoutMs) assert.deepEqual(looked, []);
  });
}

for (const platform of ["linux", "darwin"]) {
  test(`${platform}: a dead lock stays held and each refusal names the file to delete`, T, (t) => {
    const pid = holder(t);
    const { file, lock, before } = locked(t, pid);
    const { withLock, acquireCoordinator } = fake(t, { platform, started: () => Date.now() });
    assert.throws(() => withLock(file, () => assert.fail("the work ran"), clock(t)),
      { message: `${file} is locked by pid ${pid} (if that is not a trickster process, delete ${lock})` });
    assert.equal(fs.readFileSync(lock, "utf8"), before);
    const coordinator = path.join(path.dirname(file), "coordinator.json");
    fs.writeFileSync(coordinator, text(pid, Date.now() - HOUR));
    assert.throws(() => acquireCoordinator(coordinator),
      { message: `Another coordinator (pid ${pid}) runs on this clone: wait for it (if that is not a trickster process, delete ${coordinator})` });
    fs.writeFileSync(coordinator, "");
    assert.throws(() => acquireCoordinator(coordinator),
      { message: `Another coordinator (pid unknown) runs on this clone: wait for it (if no trickster command is running, delete ${coordinator})` });
  });
}

/** `take` meets a dead lock that a live program replaces while the slow lookup runs: the new lock stays where it is */
function replaced(t, name, take) {
  const pid = holder(t);
  const lock = path.join(folder(t), name);
  fs.writeFileSync(lock, text(pid, Date.now() - HOUR));
  let fresh = null;
  const libs = fake(t, { platform: "win32", started: () => {
    if (fresh === null) { fresh = text(process.pid, Date.now()); fs.writeFileSync(lock, fresh); }
    return Date.now();
  } });
  const rename = t.mock.method(fs, "renameSync");
  assert.throws(() => take(libs, lock), /is locked by pid \d+|Another coordinator/);
  assert.ok(fresh !== null, "the start of the holder was never looked up");
  assert.equal(rename.mock.callCount(), 0, "the live lock was moved");
  assert.equal(fs.readFileSync(lock, "utf8"), fresh);
}

test("withLock never moves a lock that was replaced during the lookup", T, (t) => {
  replaced(t, "stories.json.lock", ({ withLock }, lock) => withLock(lock.slice(0, -5), () => assert.fail("the work ran"), clock(t)));
});

test("the coordinator never moves a lock that was replaced during the lookup", T, (t) => {
  replaced(t, "coordinator.json", ({ acquireCoordinator }, lock) => acquireCoordinator(lock));
});

test("two waiters on one dead lock both run their work, one after the other", T, async (t) => {
  const pid = holder(t);
  const dir = folder(t);
  fs.writeFileSync(path.join(dir, "state.json.lock"), text(pid, Date.now() - HOUR));
  const run = (role) => new Promise((resolve) => {
    const child = spawn(process.execPath, [CHILD, dir, role, String(pid)], { cwd: os.tmpdir(), stdio: ["ignore", "ignore", "pipe"], windowsHide: true });
    t.after(() => { if (child.exitCode === null) child.kill("SIGKILL"); });
    let stderr = "";
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("close", (code) => resolve({ code, stderr }));
  });
  const results = await Promise.all([run("a"), run("b")]);
  assert.deepEqual(results.map((one) => one.code), [0, 0], results.map((one) => one.stderr).join("\n"));
  assert.deepEqual(fs.readFileSync(path.join(dir, "log.txt"), "utf8").trim().split("\n"), ["a-in", "a-out", "b-in", "b-out"]);
  assert.equal(fs.existsSync(path.join(dir, "state.json.lock")), false);
});

test("withLock leaves a lock that is another's when the work ends", T, (t) => {
  const file = path.join(folder(t), "stories.json");
  const { withLock } = fake(t, { started: () => null });
  const other = text(holder(t), Date.now());
  withLock(file, () => fs.writeFileSync(`${file}.lock`, other));
  assert.equal(fs.existsSync(`${file}.lock`) && fs.readFileSync(`${file}.lock`, "utf8"), other);
});

test("a sweep that meets a held lock names the file to delete", T, (t) => {
  const dir = folder(t);
  const lock = path.join(dir, "cleanup.lock");
  fs.writeFileSync(lock, text(process.pid, Date.now()));
  const out = require("../../scripts/story/cleanup").sweep({ root: dir, state: dir, config: {} }, { dry: false }).join("\n");
  assert.ok(out.startsWith(`Another sweep is running (pid ${process.pid}): nothing removed`), out);
  assert.ok(out.includes(`delete ${lock}`), out);
});

test("update that meets a held lock names the file to delete", T, (t) => {
  const root = folder(t);
  execFileSync("git", ["init", "-q", root], { windowsHide: true });
  const { trustDir } = require("../../scripts/lib/main-checkout");
  const pid = holder(t);
  const lock = path.join(trustDir(root), "update.lock");
  fs.mkdirSync(path.dirname(lock), { recursive: true });
  fs.writeFileSync(lock, text(pid, Date.now()));
  fake(t, { started: () => null });
  const real = Date.now;
  let ahead = 0; // every look at the clock is 5 s later: update's own 10 s wait takes no time
  t.mock.method(Date, "now", () => real() + (ahead += 5000));
  const file = require.resolve("../../scripts/install/update");
  delete require.cache[file];
  assert.throws(() => require(file).update(root), (error) => {
    assert.match(error.message, new RegExp(`^another trickster update is running in this clone \\(pid ${pid}\\): let it finish`));
    assert.ok(error.message.includes(`delete ${lock}`), error.message);
    return true;
  });
});
