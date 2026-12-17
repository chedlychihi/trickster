// Child of test/lib/stale-lock-race.test.js (#823): one waiter on a stale lock. argv: mode (withLock | coordinator),
// folder, role (a | b). Waiter b stops inside its stale reading (the isAlive call) until waiter a is inside the lock,
// so both waiters read the same stale lock before either takes it over. Markers are files in the folder; every wait
// has a deadline. Events go to log.txt, one line each.
const fs = require("node:fs");
const path = require("node:path");
const { withLock } = require("../../scripts/lib/artifacts");
const { acquireCoordinator } = require("../../scripts/lib/coordinator");
const { pidAlive } = require("../../scripts/lib/parent-watch");

const [mode, dir, role] = process.argv.slice(2);
const DEAD = 4194307; // a pid no process can hold
const mark = (name) => fs.writeFileSync(path.join(dir, name), "");
const log = (line) => fs.appendFileSync(path.join(dir, "log.txt"), `${line}\n`);
const nap = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
function waitFor(names, ms = 8000) {
  const end = Date.now() + ms;
  while (Date.now() < end && !names.some((name) => fs.existsSync(path.join(dir, name)))) nap(10);
}
let barrier = role === "b";
const isAlive = (pid) => {
  if (pid !== DEAD) return pidAlive(pid);
  if (barrier) { barrier = false; mark("b-read"); waitFor(["a-in"]); }
  return false;
};
// The critical section: a stays inside until b has either entered (the bug) or been turned away (the fix).
const inside = () => {
  log(`${role}-in`); mark(`${role}-in`);
  if (role === "a") waitFor(["b-in", "b-waits", "b-refused"]);
  log(`${role}-out`);
};

if (mode === "withLock") {
  const pause = (ms) => { if (role === "b") mark("b-waits"); nap(ms); };
  withLock(path.join(dir, "state.json"), inside, { timeoutMs: 15000, everyMs: 20, isAlive, pause });
} else {
  const lock = path.join(dir, "coordinator.json");
  let release;
  try { release = acquireCoordinator(lock, { pid: process.pid, isAlive }); } catch (error) {
    if (!/^Another coordinator/.test(error.message)) throw error;
    log("b-refused"); mark("b-refused");
  }
  if (release) { inside(); release(); }
}
