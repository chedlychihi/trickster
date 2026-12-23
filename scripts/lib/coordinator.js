// One coordinator per clone (skill orchestrate): a lock file holding a live pid, so two orchestrator runs never
// reconcile or hand out work at once; a dead holder's lock is removed, as is a reused pid's lock on Windows. A lock read before its writer wrote the pid
// (empty, or half written) counts as held until repaired, never moved aside: moving it would let a
// second coordinator in. Tests: test/story/phase4-tests-first.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { lockHolder, takeOverStale } = require("./artifacts");
const { reusedPid } = require("./stale-lock");
const { pidAlive } = require("./parent-watch");
const { readState } = require("./state-read");
const MISSING = Symbol("missing coordinator");

const pidIn = (file) => {
  try { const row = readState(file, MISSING); return row === MISSING ? null : row?.pid ?? "unknown"; } catch { return "unknown"; } // unreadable is held, never ours to remove
};

/** Takes the lock → its release (which never removes another's lock); a live holder: an error naming its pid */
function acquireCoordinator(file, { pid = process.pid, isAlive = pidAlive } = {}) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  for (let attempt = 0; attempt < 3; attempt += 1) {
    let fd;
    try { fd = fs.openSync(file, "wx"); } catch (error) {
      if (error.code !== "EEXIST") throw error;
      if (pidIn(file) === "unknown") throw new Error(`Another coordinator (pid unknown) runs on this clone: wait for it (if no trickster command is running, delete ${file})`);
      const holder = lockHolder(file, isAlive);
      if (holder.pid === null) continue; // released meanwhile: try again
      // a lock replaced during the lookup (null) stays held
      if (!holder.stale && !reusedPid(holder, file)) throw new Error(`Another coordinator (pid ${holder.pid}) runs on this clone: wait for it (if that is not a trickster process, delete ${file})`);
      takeOverStale(file, holder.text, fs); // a lost race costs this attempt; the next sees the new live holder
      continue;
    }
    try { fs.writeFileSync(fd, JSON.stringify({ pid, at: new Date().toISOString() })); } finally { fs.closeSync(fd); }
    return () => { if (pidIn(file) === pid) fs.rmSync(file, { force: true }); };
  }
  throw new Error(`Could not take the coordinator lock (${file})`);
}

module.exports = { acquireCoordinator };
