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
  os.cpus = () => Array.from({ length: total }, () => ({ ...one }));
}
