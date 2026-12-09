// #823 (docs/specs/stale-lock-race.md): a stale lock is taken over by one waiter only. Two child processes
// (test/helpers/stale-lock-child.js) read the same stale lock before either removes it; the events they log must
// never show both inside at once. The in-process tests pin the rename and its Windows retry through withLock's `io`.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { withLock } = require("../../scripts/lib/artifacts");

const CHILD = path.join(__dirname, "..", "helpers", "stale-lock-child.js");
const DEAD = 4194307; // a pid no process can hold

function folder(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster é ü stale "));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }));
  return dir;
}
const staleText = () => JSON.stringify({ pid: DEAD, at: new Date().toISOString() });
const events = (dir) => fs.readFileSync(path.join(dir, "log.txt"), "utf8").split("\n").filter(Boolean);

function start(t, mode, dir, role) {
  const child = spawn(process.execPath, [CHILD, mode, dir, role], { stdio: ["ignore", "ignore", "pipe"], windowsHide: true });
  let stderr = "";
  child.stderr.on("data", (chunk) => { stderr += chunk; });
  t.after(() => { try { child.kill("SIGKILL"); } catch { /* gone */ } });
  const done = new Promise((resolve) => child.on("close", (code) => resolve({ code, stderr })));
  return done;
}
async function until(check, ms = 10000) {
  const end = Date.now() + ms;
  while (!check() && Date.now() < end) await new Promise((resolve) => setTimeout(resolve, 20));
  assert.ok(check(), "the awaited marker never appeared");
}

/** b reads the stale lock and waits; a takes the lock; b is released into its takeover while a is inside */
async function twoWaiters(t, mode, staleFile) {
  const dir = folder(t);
  fs.writeFileSync(path.join(dir, staleFile), staleText());
  const b = start(t, mode, dir, "b");
  await until(() => fs.existsSync(path.join(dir, "b-read")));
  const a = start(t, mode, dir, "a");
  const results = await Promise.all([a, b]);
  return { dir, results };
}

test("withLock: two waiters on one stale lock never hold it at once", { timeout: 60000 }, async (t) => {
  const { dir, results } = await twoWaiters(t, "withLock", "state.json.lock");
  assert.deepEqual(results.map((one) => one.code), [0, 0], results.map((one) => one.stderr).join("\n"));
  assert.deepEqual(events(dir), ["a-in", "a-out", "b-in", "b-out"]);
});

test("coordinator: two waiters on one stale lock never both acquire it", { timeout: 60000 }, async (t) => {
  const { dir, results } = await twoWaiters(t, "coordinator", "coordinator.json");
  assert.deepEqual(results.map((one) => one.code), [0, 0], results.map((one) => one.stderr).join("\n"));
  assert.deepEqual(events(dir), ["a-in", "b-refused", "a-out"]);
});

function spyIo(dir, { failFirst } = {}) {
  const calls = [];
  const io = { ...fs, renameSync(from, to) {
    calls.push([from, to]);
    if (failFirst && calls.length === 1) throw Object.assign(new Error("EPERM: operation not permitted, rename"), { code: failFirst });
    return fs.renameSync(from, to);
  } };
  return { io, calls };
}
const here = (file) => path.join(fs.realpathSync.native(path.dirname(file)), path.basename(file));

test("withLock: takes a stale lock over by renaming it to a unique name, then removes that file", { timeout: 20000 }, (t) => {
  const dir = folder(t);
  const lock = path.join(dir, "state.json.lock");
  fs.writeFileSync(lock, staleText());
  const { io, calls } = spyIo(dir);
  const ran = withLock(path.join(dir, "state.json"), () => "ran", { io, isAlive: () => false, pause: () => {} });
  assert.equal(ran, "ran");
  assert.equal(calls.length, 1, "one rename of the stale lock");
  assert.equal(here(calls[0][0]), here(lock));
  assert.ok(path.basename(calls[0][1]).startsWith("state.json.lock.stale-"), calls[0][1]);
  assert.deepEqual(fs.readdirSync(dir), [], "no renamed file and no lock left");
});

test("withLock: a rename refused with EPERM counts as a lost race and is retried", { timeout: 20000 }, (t) => {
  const dir = folder(t);
  fs.writeFileSync(path.join(dir, "state.json.lock"), staleText());
  const { io, calls } = spyIo(dir, { failFirst: "EPERM" });
  const ran = withLock(path.join(dir, "state.json"), () => "ran", { io, isAlive: () => false, pause: () => {}, timeoutMs: 5000 });
  assert.equal(ran, "ran");
  assert.equal(calls.length, 2, "the refused rename, then the retry");
});
