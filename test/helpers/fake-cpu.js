// The CPU cap tests' two fakes (#223); the machine's own affinity is never read or set.
// Preloaded (NODE_OPTIONS --require): FAKE_CPUS "<usable>/<total>" is what os reports to the process (its cap).
// Run as TRICKSTER_AFFINITY (node <this> <pid> <mask>): each call is appended as one JSON line to FAKE_AFFINITY_LOG.
const fs = require("node:fs");
const os = require("node:os");

// Run as the setter with the preload still in NODE_OPTIONS, the preload cached this file and node never runs it again as
// main: argv[1] tells the setter apart.
const same = (file) => { try { return fs.realpathSync.native(file) === fs.realpathSync.native(__filename); } catch { return false; } };
if (require.main === module || (process.argv[1] && same(process.argv[1]))) {
  const [pid, mask] = process.argv.slice(2);
  fs.appendFileSync(process.env.FAKE_AFFINITY_LOG, `${JSON.stringify({ pid: Number(pid), mask: Number(mask) })}\n`);
} else if (process.env.FAKE_CPUS) {
  const [usable, total] = process.env.FAKE_CPUS.split("/").map(Number);
  const one = os.cpus()[0];
  os.availableParallelism = () => usable;
  // FAKE_BUSY "<percent>": every os.cpus() call returns counters advanced by that share (equal rows read as a zero delta)
  const busy = process.env.FAKE_BUSY === undefined ? null : Number(process.env.FAKE_BUSY);
  os.cpus = busy === null ? () => Array.from({ length: total }, () => ({ ...one })) : cpuClock(() => total, () => share(busy));
}

/** The per-call counter step of a CPU `busy` percent busy (integer): 1000 ticks, user and idle only */
function share(busy) { return { user: 10 * busy, idle: 10 * (100 - busy) }; }

/** An os.cpus() whose counters advance by `step()` ({ user, nice, sys, idle, irq }) at every call, `total()` rows */
function cpuClock(total, step) {
  const sum = { user: 0, nice: 0, sys: 0, idle: 0, irq: 0 };
  return () => {
    for (const [key, value] of Object.entries(step())) sum[key] += value;
    return Array.from({ length: total() }, () => ({ model: "fake", speed: 1, times: { ...sum } }));
  };
}
module.exports = { cpuClock, share };
