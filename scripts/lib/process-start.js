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

const EPOCH_TICKS = 621355968000000000n; // .NET UTC ticks at 1970-01-01
const TOLERANCE = { win32: 20000000n, linux: 200n }; // 2 s: Windows ticks are 100 ns, Linux clock ticks 10 ms (USER_HZ 100)

/** Two starts of one process: digits within 2 s on Windows and Linux (a derived vs a queried start), else equal text. */
function sameStart(a, b) {
  const limit = TOLERANCE[process.platform];
  if (!limit || !/^\d+$/.test(String(a)) || !/^\d+$/.test(String(b))) return a === b;
  const diff = BigInt(a) - BigInt(b);
  return (diff < 0n ? -diff : diff) <= limit;
}

// Windows: derived from the clock, never a PowerShell child (it can outlast its timeout under load); Linux: a file read.
let own;
const ownStart = () => (own ??= process.platform === "win32"
  ? Promise.resolve((BigInt(Math.round(Date.now() - process.uptime() * 1000)) * 10000n + EPOCH_TICKS).toString())
  : processStart(process.pid).then((value) => {
    if (!value) { own = null; throw new Error("Cannot read this process's start time for the machine lock"); }
    return value;
  }));

module.exports = { processStart, ownStart, sameStart };
