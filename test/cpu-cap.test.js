// Story #86: a CPU affinity cap (fewer than half the machine's CPUs usable) is named at the check's start and in a
// lane's timeout reason; an uncapped machine prints what it printed before. The counts are injected, never the
// machine's own.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { ROOT } = require("./helpers/project");

const lib = () => require(path.join(ROOT, "scripts", "lib", "cpu.js")); // inside each test: a missing module fails its tests only
const CAPPED = { usable: 2, total: 20 };
const FREE = { usable: 20, total: 20 };

test("a capped machine gets the start warning naming the counts", { timeout: 5000 }, () => {
  const { cpuCap, capWarning } = lib();
  const cap = cpuCap(CAPPED);
  assert.equal(cap.capped, true);
  assert.equal(capWarning(cap), "warning: 2 of 20 CPUs usable: a CPU affinity cap (a game booster that optimizes this app?); "
    + "tests run slower and lanes may time out");
});

test("a capped machine's lane timeout names the cap in its reason", { timeout: 5000 }, () => {
  const { cpuCap, capReason } = lib();
  assert.equal(capReason("timeout", cpuCap(CAPPED)), "timeout (2 of 20 CPUs usable: a CPU affinity cap)");
});

test("a capped machine keeps every other reason as it is", { timeout: 5000 }, () => {
  const { cpuCap, capReason } = lib();
  assert.equal(capReason("lock timeout", cpuCap(CAPPED)), "lock timeout");
  assert.equal(capReason(undefined, cpuCap(CAPPED)), undefined);
});

test("an uncapped machine gets neither the warning nor a changed reason", { timeout: 5000 }, () => {
  const { cpuCap, capWarning, capReason } = lib();
  const cap = cpuCap(FREE);
  assert.equal(cap.capped, false);
  assert.equal(capWarning(cap), "");
  assert.equal(capReason("timeout", cap), "timeout");
});

test("exactly half the CPUs usable is not a cap", { timeout: 5000 }, () => {
  const { cpuCap, capWarning } = lib();
  assert.equal(capWarning(cpuCap({ usable: 10, total: 20 })), "");
});
