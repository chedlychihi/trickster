// #849 (docs/specs/stale-lock-lows.md): the lows of the #823 stale-lock takeover. A takeover that cannot prove whose
// file it renamed puts the file back; the aside's age counts from the takeover; the sweep has its own test.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { takeOverStale, withLock } = require("../../scripts/lib/artifacts");

const DEAD = 4194307; // a pid no process can hold
const HOUR = 3600000;

function folder(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tri é ü lows "));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }));
  return dir;
}
const age = (file, ms) => fs.utimesSync(file, new Date(Date.now() - ms), new Date(Date.now() - ms));
const live = () => JSON.stringify({ pid: process.pid, at: "live" });
const stale = () => JSON.stringify({ pid: DEAD, at: "old" });

/** reads of an aside file go through `onAside`; every other read is real */
function watchAside(t, onAside) {
  const real = fs.readFileSync;
  t.mock.method(fs, "readFileSync", (file, ...rest) => (String(file).includes(".stale-") ? onAside(file, real) : real(file, ...rest)));
}

test("a read error on the renamed lock is a lost race: the file goes back, nothing is removed", { timeout: 20000 }, (t) => {
  const dir = folder(t);
  const lock = path.join(dir, "state.json.lock");
  fs.writeFileSync(lock, live()); // a faster waiter's live lock; the scanner blocks the read
  watchAside(t, () => { throw Object.assign(new Error("EBUSY: resource busy or locked"), { code: "EBUSY" }); });
  assert.equal(takeOverStale(lock, stale()), false);
  t.mock.restoreAll();
  assert.equal(fs.readFileSync(lock, "utf8"), live(), "the live lock is back under its name");
});

test("an empty stale text does not match a fresh empty lock (a half-written new lock)", { timeout: 20000 }, (t) => {
  const dir = folder(t);
  const lock = path.join(dir, "state.json.lock");
  fs.writeFileSync(lock, "");
  assert.equal(takeOverStale(lock, ""), false);
  assert.ok(fs.existsSync(lock), "the fresh empty lock stays");
});

test("an empty lock older than 2 s is taken over", { timeout: 20000 }, (t) => {
  const dir = folder(t);
  const lock = path.join(dir, "state.json.lock");
  fs.writeFileSync(lock, "");
  age(lock, 10000);
  assert.equal(takeOverStale(lock, ""), true);
  assert.deepEqual(fs.readdirSync(dir), [], "no lock and no aside left");
});

test("the aside's mtime is the takeover time, not the lock's age", { timeout: 20000 }, (t) => {
  const dir = folder(t);
  const lock = path.join(dir, "state.json.lock");
  fs.writeFileSync(lock, stale());
  age(lock, 2 * HOUR);
  let seen = null;
  watchAside(t, (file, real) => { seen = Date.now() - fs.statSync(file).mtimeMs; return real(file, "utf8"); });
  assert.equal(takeOverStale(lock, stale()), true);
  assert.ok(seen !== null && seen < 60000, `the aside looked ${seen} ms old`);
});

test("the sweep removes only this lock's asides older than 1 hour", { timeout: 20000 }, (t) => {
  const dir = folder(t);
  const names = { old: "state.json.lock.stale-1-aa", fresh: "state.json.lock.stale-2-bb", other: "other.json.lock.stale-3-cc", plain: "state.json.lock.keep" };
  for (const name of Object.values(names)) fs.writeFileSync(path.join(dir, name), "x");
  for (const name of [names.old, names.other, names.plain]) age(path.join(dir, name), 2 * HOUR);
  fs.writeFileSync(path.join(dir, "state.json.lock"), stale());
  assert.equal(withLock(path.join(dir, "state.json"), () => "ran", { isAlive: () => false, pause: () => {} }), "ran");
  assert.deepEqual(fs.readdirSync(dir).sort(), [names.fresh, names.other, names.plain].sort());
});

/** the link-back fails with `code` (a filesystem without hard links, a scanner); the lock under test is a live one */
function linkFails(t, code) {
  t.mock.method(fs, "linkSync", (...args) => { throw Object.assign(new Error(`${code}: link`), { code }); });
}
const survivors = (dir) => fs.readdirSync(dir).map((name) => fs.readFileSync(path.join(dir, name), "utf8"));

for (const code of ["EPERM", "EBUSY"]) {
  test(`a link-back refused with ${code} keeps the file (an aside) and loses the takeover`, { timeout: 20000 }, (t) => {
    const dir = folder(t);
    const lock = path.join(dir, "state.json.lock");
    fs.writeFileSync(lock, live());
    linkFails(t, code);
    assert.equal(takeOverStale(lock, stale()), false);
    t.mock.restoreAll();
    assert.deepEqual(survivors(dir), [live()], "the only copy of the live lock is not deleted");
  });
}

test("a read error plus a refused link-back keeps the file", { timeout: 20000 }, (t) => {
  const dir = folder(t);
  const lock = path.join(dir, "state.json.lock");
  fs.writeFileSync(lock, live());
  watchAside(t, () => { throw Object.assign(new Error("EBUSY"), { code: "EBUSY" }); });
  linkFails(t, "EPERM");
  assert.equal(takeOverStale(lock, stale()), false);
  t.mock.restoreAll();
  assert.deepEqual(survivors(dir), [live()]);
});

test("a link-back that meets EEXIST keeps the third waiter's lock and drops the aside", { timeout: 20000 }, (t) => {
  const dir = folder(t);
  const lock = path.join(dir, "state.json.lock");
  fs.writeFileSync(lock, live());
  const real = fs.linkSync;
  t.mock.method(fs, "linkSync", (from, to) => { fs.writeFileSync(to, "third"); return real(from, to); });
  assert.equal(takeOverStale(lock, stale()), false);
  t.mock.restoreAll();
  assert.deepEqual(survivors(dir), ["third"]);
});

test("a failed removal of the aside never throws and keeps the takeover result", { timeout: 20000 }, (t) => {
  const dir = folder(t);
  const lock = path.join(dir, "state.json.lock");
  fs.writeFileSync(lock, stale());
  const real = fs.rmSync;
  t.mock.method(fs, "rmSync", (file, ...rest) => {
    if (String(file).includes(".stale-")) throw Object.assign(new Error("EBUSY: rm"), { code: "EBUSY" });
    return real(file, ...rest);
  });
  assert.equal(takeOverStale(lock, stale()), true);
});

// #879 (docs/specs/small-fixes-1134.md, Spec value 4): on win32 a live pid whose process started after the lock is another program
const AT = "2026-12-22T10:00:00.000Z";

/** takes a coordinator lock written `at`, its pid alive and that process started `after` ms later (null: unreadable) */
function acquire(t, { platform = "win32", after, at = AT }) {
  const starts = require("../../scripts/lib/process-start");
  t.mock.method(starts, "startedAtSync", () => (after === null ? null : Date.parse(AT) + after));
  const real = Object.getOwnPropertyDescriptor(process, "platform");
  Object.defineProperty(process, "platform", { ...real, value: platform });
  t.after(() => Object.defineProperty(process, "platform", real));
  const file = require.resolve("../../scripts/lib/coordinator");
  delete require.cache[file];
  const lock = path.join(folder(t), "coordinator.lock");
  fs.writeFileSync(lock, JSON.stringify({ pid: DEAD, ...(at ? { at } : {}) }));
  return () => require(file).acquireCoordinator(lock, { isAlive: () => true });
}

test("win32: a live pid whose process started over 2 s after the lock is stale, the lock is taken", { timeout: 120000 }, (t) => {
  assert.equal(typeof acquire(t, { after: 5000 })(), "function");
});

for (const [name, given] of [["linux", { platform: "linux", after: 5000 }], ["darwin", { platform: "darwin", after: 5000 }],
  ["win32, started before the lock", { after: -60000 }], ["win32, started within 2 s after it", { after: 1500 }],
  ["win32, unreadable start", { after: null }], ["win32, no at", { after: 5000, at: null }]]) {
  test(`(guard) a live pid's lock stays held: ${name}`, { timeout: 120000 }, (t) => {
    assert.throws(acquire(t, given), /Another coordinator/);
  });
}
