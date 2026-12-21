// After a red or timed-out attempt: kill what is still running in the job's clone (a test server a killed child left
// behind: the Windows tree kill misses a process whose parent already exited). Only a process whose working folder or
// command line is under the job's worktree; never one outside it, and never the caller or its ancestors (#633).
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const under = (text, roots) => roots.some((root) => text === root || text.startsWith(root + path.sep) || text.includes(root + path.sep));

function sweep(worktree) {
  if (!worktree || !fs.existsSync(worktree)) return; // #1028 R3: a clone that is gone has nothing to sweep
  // the real path and the recorded one: a process may have been started from either (8.3 short names, junctions)
  const roots = [...new Set([worktree, fs.realpathSync.native(worktree)])];
  if (process.platform === "win32") {
    const shell = path.join(process.env.SystemRoot || "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
    // cwd: with a private profile PowerShell writes its module cache into the working folder, here a checkout (#776, #788)
    // a slow Windows runner needs over 60 s for the process query (#979)
    execFileSync(shell, ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", path.join(__dirname, "sweep.ps1")],
      { windowsHide: true, timeout: 180000, cwd: os.tmpdir(), stdio: ["ignore", "ignore", "pipe"], env: { ...process.env, TRICKSTER_SWEEP: roots.join(";"), TRICKSTER_SWEEP_CALLER: String(process.pid) } });
    return;
  }
  const listing = execFileSync("ps", ["-axo", "pid=,ppid=,command="], { encoding: "utf8", windowsHide: true }).split("\n")
    .map((line) => /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(line)).filter(Boolean);
  const parents = new Map(listing.map(([, pid, parent]) => [Number(pid), Number(parent)]));
  const keep = new Set();
  for (let at = process.pid; at && !keep.has(at); at = parents.get(at)) keep.add(at);
  for (const [, pid, , command] of listing) {
    if (keep.has(Number(pid))) continue;
    let cwd = "";
    try { cwd = fs.readlinkSync(`/proc/${pid}/cwd`); } catch { /* not Linux, or not ours */ }
    if (under(cwd + path.sep, roots) || under(command, roots)) {
      try { process.kill(Number(pid), "SIGKILL"); } catch { /* already gone */ }
    }
  }
}

module.exports = { sweep };
