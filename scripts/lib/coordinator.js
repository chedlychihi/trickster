// One coordinator per clone (skill orchestrate): a lock file holding a live pid, so two orchestrator runs never
// reconcile or hand out work at once; a dead holder's lock is removed. Tests: test/phase4-tests-first.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { readJson } = require("./artifacts");
const { pidAlive } = require("./parent-watch");

/** Takes the lock → its release (which never removes another's lock); a live holder: an error naming its pid */
function acquireCoordinator(file, { pid = process.pid, isAlive = pidAlive } = {}) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  for (let attempt = 0; attempt < 2; attempt += 1) {
    let fd;
    try { fd = fs.openSync(file, "wx"); } catch (error) {
      if (error.code !== "EEXIST") throw error;
      const previous = readJson(file, null, { warn: () => {} });
      if (previous?.pid && isAlive(previous.pid)) throw new Error(`Another coordinator (pid ${previous.pid}) runs on this clone: wait for it (${file})`);
      fs.rmSync(file, { force: true });
      continue;
    }
    try { fs.writeFileSync(fd, JSON.stringify({ pid, at: new Date().toISOString() })); } finally { fs.closeSync(fd); }
    return () => { if (readJson(file, null, { warn: () => {} })?.pid === pid) fs.rmSync(file, { force: true }); };
  }
  throw new Error(`Could not take the coordinator lock (${file})`);
}

module.exports = { acquireCoordinator };
