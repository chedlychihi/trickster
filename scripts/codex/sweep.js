// After a red or timed-out attempt: kill what is still running in the job's clone (a test server a killed child left
// behind: the Windows tree kill misses a process whose parent already exited). Only a process whose working folder or
// command line is under the job's worktree; never one outside it.
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const under = (text, roots) => roots.some((root) => text === root || text.startsWith(root + path.sep) || text.includes(root + path.sep));

function sweep(worktree) {
  // the real path and the recorded one: a process may have been started from either (8.3 short names, junctions)
  const roots = [...new Set([worktree, fs.realpathSync.native(worktree)])];
  if (process.platform === "win32") {
    const shell = path.join(process.env.SystemRoot || "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
    execFileSync(shell, ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", path.join(__dirname, "sweep.ps1")],
      { windowsHide: true, timeout: 60000, stdio: "ignore", env: { ...process.env, TRICKSTER_SWEEP: roots.join(";") } });
    return;
  }
  const listing = execFileSync("ps", ["-axo", "pid=,command="], { encoding: "utf8", windowsHide: true }).split("\n");
  for (const line of listing) {
    const [, pid, command] = /^\s*(\d+)\s+(.*)$/.exec(line) || [];
    if (!pid || Number(pid) === process.pid) continue;
    let cwd = "";
    try { cwd = fs.readlinkSync(`/proc/${pid}/cwd`); } catch { /* not Linux, or not ours */ }
    if (under(cwd + path.sep, roots) || under(command, roots)) {
      try { process.kill(Number(pid), "SIGKILL"); } catch { /* already gone */ }
    }
  }
}

module.exports = { sweep };
