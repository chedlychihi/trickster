// Kills one lane's process tree; shared by the lane worker and the runner (a hard-killed worker, story #340).
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { pidAlive } = require("../lib/parent-watch");

// TRICKSTER_TREE_KILL names a module { waitMs, kill(pid) -> pids } used in the real tree kill's place (the tests' fake); read per call.
const fake = () => (process.env.TRICKSTER_TREE_KILL ? require(path.resolve(process.env.TRICKSTER_TREE_KILL)) : null);
const waitMs = () => fake()?.waitMs ?? 10000;

/** Kills the tree of pid and returns its pids (POSIX: the negative group id, alive while any member runs) */
function killTree(pid) {
  const double = fake();
  if (double) return double.kill(pid);
  if (process.platform === "win32") {
    const taskkill = path.join(process.env.SystemRoot || "C:\\Windows", "System32", "taskkill.exe");
    const result = spawnSync(taskkill, ["/T", "/F", "/PID", String(pid)], {
      shell: false, windowsHide: true, encoding: "utf8", timeout: 10000,
    });
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error(`taskkill failed (${result.status}): ${(result.stderr || result.stdout).trim()}`);
    // Each line names a killed pid and its parent, in any language: the numbers are the tree plus the caller.
    const pids = new Set((result.stdout.match(/\d+/g) || []).map(Number).filter((one) => one !== process.pid));
    return [...pids.add(pid)];
  }
  try { process.kill(-pid, "SIGKILL"); } catch (error) { if (error.code !== "ESRCH") throw error; }
  return [-pid];
}

/** A tree kill returns before its processes are gone: resolves once none of pids runs, or after the wait with the survivors; writes nothing */
async function treeGone(pids) {
  const deadline = Date.now() + waitMs();
  let alive = pids.filter(pidAlive);
  while (alive.length && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 50));
    alive = alive.filter(pidAlive);
  }
  return alive;
}

module.exports = { killTree, treeGone, get WAIT_MS() { return waitMs(); } };
