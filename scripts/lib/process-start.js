// OS process identity, independent of wall-clock rounding and PID reuse. Queries never block the event loop.
const fs = require("node:fs/promises");
const path = require("node:path");
const { execFile } = require("node:child_process");

const query = (file, args) => new Promise((resolve) => {
  execFile(file, args, { encoding: "utf8", windowsHide: true, timeout: 10000 }, (error, stdout) => resolve(error ? null : stdout.trim() || null));
});

async function processStart(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return null;
  if (process.platform === "win32") {
    const powershell = path.join(process.env.SystemRoot || "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
    return query(powershell, ["-NoProfile", "-NonInteractive", "-Command", `(Get-Process -Id ${pid} -ErrorAction Stop).StartTime.ToUniversalTime().Ticks.ToString()`]);
  }
  if (process.platform === "linux") {
    try {
      const stat = await fs.readFile(`/proc/${pid}/stat`, "utf8");
      return stat.slice(stat.lastIndexOf(")") + 2).split(/\s+/)[19]; // field 22: start ticks since boot
    } catch { return null; }
  }
  return query("ps", ["-p", String(pid), "-o", "lstart="]);
}

let own;
const ownStart = () => (own ??= processStart(process.pid).then((value) => {
  if (!value) { own = null; throw new Error("Cannot read this process's start time for the machine lock"); }
  return value;
}));

module.exports = { processStart, ownStart };
