// Child of test/lib/dead-lock.test.js (#851): one of two waiters on one dead lock. argv: folder, role (a | b), the pid
// that now holds the lock's number. Platform and start-time lookup are faked: no PowerShell. Both waiters stop inside
// the lookup until both are there, so both judge the same dead text; b then stays until a holds the lock, so b's
// takeover is the lost one. The clock jumps only before the lookup: no wait here depends on a real time limit.
const fs = require("node:fs");
const path = require("node:path");
const { performance } = require("node:perf_hooks");

const [dir, role, holder] = process.argv.slice(2);
const mark = (name) => fs.writeFileSync(path.join(dir, name), "");
const nap = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
function waitFor(names) {
  const end = performance.now() + 30000;
  while (!names.every((name) => fs.existsSync(path.join(dir, name)))) {
    if (performance.now() > end) throw new Error(`${role}: no ${names.join(", ")}`);
    nap(10);
  }
}
const realNow = Date.now;
let ahead = 0;
let looked = false;
Date.now = () => realNow() + ahead;
Object.defineProperty(process, "platform", { value: "win32" });
require("../../scripts/lib/process-start").startedAtSync = (pid) => {
  if (pid !== Number(holder)) return null;
  looked = true;
  mark(`${role}-looking`);
  waitFor(["a-looking", "b-looking"]);
  if (role === "b") waitFor(["a-in"]);
  return realNow();
};
const { withLock } = require("../../scripts/lib/artifacts");

const log = (line) => fs.appendFileSync(path.join(dir, "log.txt"), `${line}\n`);
const pause = () => {
  if (!looked) ahead += 5000;
  else if (role === "b") mark("b-waits");
  nap(10);
};
// a stays inside until b is waiting on a's lock
withLock(path.join(dir, "state.json"), () => {
  log(`${role}-in`); mark(`${role}-in`);
  if (role === "a") waitFor(["b-waits"]);
  log(`${role}-out`);
}, { timeoutMs: 10000, pause });
