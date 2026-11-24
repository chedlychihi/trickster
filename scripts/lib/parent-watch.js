// A child process that never outlives its parent (spec Order 2): it checks every `everyMs` that the process that
// started it still runs and exits when it is gone, so a killed dashboard or check leaves no orphan behind.
// Tests: test/phase2-config.test.js.

/** true while a process with this pid runs (EPERM: it runs under another user) */
function pidAlive(pid) {
  try { process.kill(pid, 0); return true; } catch (error) { return error.code === "EPERM"; }
}

/** Starts the watch; the timer never keeps the process alive by itself */
function exitWithParent({ ppid = process.ppid, everyMs = 1000, isAlive = pidAlive, exit = (code) => process.exit(code) } = {}) {
  const check = () => { if (!isAlive(ppid)) exit(1); };
  const timer = setInterval(check, everyMs);
  timer.unref();
  return { timer, check };
}

module.exports = { pidAlive, exitWithParent };
