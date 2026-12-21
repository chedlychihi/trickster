// #274: deadPid() of helpers/new-api-sample.js gives a pid no process can hold. An exited child's pid was reused under load
// (two unit lanes at once), so the dashboard saw the "dead" run alive and the Running now test went red.
const test = require("node:test");
const assert = require("node:assert/strict");
const childProcess = require("node:child_process");

const HELPER = require.resolve("../helpers/new-api-sample");

/** new-api-sample loaded fresh with child_process.spawn counting its calls; both restored after the test */
function countingSpawns(t) {
  const real = childProcess.spawn;
  const calls = [];
  childProcess.spawn = (...args) => { calls.push(args); return real(...args); };
  delete require.cache[HELPER];
  t.after(() => { childProcess.spawn = real; delete require.cache[HELPER]; });
  return { deadPid: require(HELPER).deadPid, calls };
}

test("deadPid gives a pid no process holds: process.kill(pid, 0) throws ESRCH", { timeout: 30000 }, async (t) => {
  const { deadPid } = countingSpawns(t);
  const pid = await deadPid(t);
  assert.throws(() => process.kill(pid, 0), { code: "ESRCH" });
});

test("deadPid spawns no child (an exited child's pid can be reused under load)", { timeout: 30000 }, async (t) => {
  const { deadPid, calls } = countingSpawns(t);
  await deadPid(t);
  assert.equal(calls.length, 0);
});
