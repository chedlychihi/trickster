// A child process that never outlives its parent (spec Order 2): it checks every `everyMs` that the process that
// started it still runs and exits when it is gone, so a killed dashboard or check leaves no orphan behind. The spawner
// passes its own pid in TRICKSTER_PARENT_PID: process.ppid is no use, because a child that starts after its parent
// died (or an orphan on Linux) has ppid 1, which always looks alive. Tests: test/lib/phase2-config.test.js.

const PARENT_ENV = "TRICKSTER_PARENT_PID";

/** true while a process with this pid runs (EPERM: it runs under another user) */
function pidAlive(pid) {
  try { process.kill(pid, 0); return true; } catch (error) { return error.code === "EPERM"; }
}

/**
 * Starts the watch; the timer never keeps the process alive by itself. Throws without the spawner's pid.
 * shortcut: on Windows a pid can go to a new process soon after its owner ends, and the watch then sees a live
 * parent; compare the parent's start time when an orphan shows up that way.
 */
function exitWithParent({ env = process.env, ppid = Number(env[PARENT_ENV]), everyMs = 1000, isAlive = pidAlive, exit } = {}) {
  if (!Number.isInteger(ppid) || ppid <= 0) throw new Error(`exitWithParent: the spawner must pass its pid in ${PARENT_ENV} (got ${JSON.stringify(env[PARENT_ENV] ?? null)})`);
  const check = () => {
    if (isAlive(ppid)) return;
    clearInterval(timer);
    if (exit) return exit(1);
    process.exitCode = 1;
    process.kill(process.pid, "SIGTERM"); // an open handle (a browser pipe) would keep the orphan alive otherwise
  };
  const timer = setInterval(check, everyMs);
  timer.unref();
  return { timer, check };
}

module.exports = { PARENT_ENV, pidAlive, exitWithParent };
