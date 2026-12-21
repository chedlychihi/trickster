// A hard-killed lane worker leaves its lane running: the worker reports the lane's pid and start, and the runner kills
// that tree at a close with no result (story #340, docs/specs/worker-reaper.md).
const fs = require("node:fs");
const starts = require("../lib/process-start"); // through the module: a test stubs processStart
const { pidAlive } = require("../lib/parent-watch");
const { killTree, treeGone, WAIT_MS } = require("./tree-kill");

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
      if (left.length) process.stderr.write(`lane process ${pid} left: still alive after ${WAIT_MS} ms: ${left.join(", ")}\n`);
    } catch (error) { process.stderr.write(`lane process ${pid} left: ${error.message}\n`); }
  };
  return { record, reap };
}

module.exports = { watch, laneStart };
