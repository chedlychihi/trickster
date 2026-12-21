// Kills one lane's process tree and reaps a hard-killed worker's lane; shared by the lane worker and the runner (story #340, docs/specs/worker-reaper.md).
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const starts = require("../lib/process-start"); // through the module: a test stubs processStart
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

const EPOCH_TICKS = 621355968000000000n; // .NET UTC ticks at 1970-01-01

/** The lane's start for the worker to send at the spawn event: Windows from the clock (no PowerShell per lane), else read; null: unreadable */
const laneStart = (pid) => (process.platform === "win32"
  ? Promise.resolve((BigInt(Date.now()) * 10000n + EPOCH_TICKS).toString())
  : starts.processStart(pid).catch(() => null));

/** Linux: the lane's parent must be the worker (field 4 of /proc/<pid>/stat) */
function childOf(pid, parent) {
  if (process.platform !== "linux") return true; // Windows has no cheap parent check: the start compared at close is the guard
  try {
    const stat = fs.readFileSync(`/proc/${pid}/stat`, "utf8");
    return Number(stat.slice(stat.lastIndexOf(")") + 2).split(/\s+/)[1]) === parent;
  } catch { return false; }
}

/** Watches one worker: record() takes its first valid lanePid message, reap() runs at a result-less close */
function watch(workerPid) {
  let lane = null, seen = false;
  const record = ({ lanePid: pid, start }) => {
    if (seen) return;
    seen = true;
    if (!Number.isSafeInteger(pid) || pid <= 1 || pid > 2 ** 31 - 1 || pid === process.pid || pid === workerPid) return;
    if (typeof start !== "string" || !/^\d+$/.test(start) || !childOf(pid, workerPid)) return;
    lane = { pid, start };
  };
  const reap = async () => {
    if (!lane) return;
    const { pid } = lane;
    let left;
    try {
      const posix = process.platform !== "win32";
      if (!pidAlive(pid)) {
        if (!posix) return;
        try { process.kill(-pid, "SIGKILL"); } catch (error) { if (error.code !== "ESRCH") throw error; } // a shell gone, its group may live
        left = await treeGone([-pid]);
      } else {
        const now = await starts.processStart(pid).catch(() => null);
        if (!now || !starts.sameStart(now, lane.start)) return; // pid reuse or unreadable: fail closed
        left = await treeGone(killTree(pid));
      }
      if (left.length) process.stderr.write(`lane process ${pid} left: still alive after ${waitMs()} ms: ${left.join(", ")}\n`);
    } catch (error) { process.stderr.write(`lane process ${pid} left: ${error.message}\n`); }
  };
  return { record, reap };
}

module.exports = { killTree, treeGone, watch, laneStart, get WAIT_MS() { return waitMs(); } };
