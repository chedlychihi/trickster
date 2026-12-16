// OS process identity, independent of wall-clock rounding and PID reuse. Only startedAtSync blocks the event loop.
const fs = require("node:fs/promises");
const path = require("node:path");
const { execFile, execFileSync } = require("node:child_process");
const { readFileSync } = require("node:fs");

const os = require("node:os");

// cwd is the temp folder: a private profile makes PowerShell write Microsoft\Windows\PowerShell\ModuleAnalysisCache into its
// working folder, an untracked file in a checkout that ends a check with "source changed while running" (#776)
// The query's limit. PowerShell's own start is the cost: 5 to 14 s on a PC with 2 of 20 CPUs usable, under 1 s on a free one (#788)
const QUERY_MS = 20000;
const query = (file, args) => new Promise((resolve) => {
  execFile(file, args, { encoding: "utf8", windowsHide: true, timeout: QUERY_MS, cwd: os.tmpdir() },(error, stdout) => resolve(error ? null : stdout.trim() || null));
});

const powershell = () => path.join(process.env.SystemRoot || "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
// .NET, never a cmdlet: Get-Process loads a module first, and with no module cache (a private profile) that outlasts the limits (#776)
const startArgs = (pid) => ["-NoProfile", "-NonInteractive", "-Command", `[Diagnostics.Process]::GetProcessById(${pid}).StartTime.ToUniversalTime().Ticks.ToString()`];
const statTicks = (stat) => stat.slice(stat.lastIndexOf(")") + 2).split(/\s+/)[19]; // field 22: start ticks since boot

async function processStart(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return null;
  if (process.platform === "win32") {
    return query(powershell(), startArgs(pid));
  }
  if (process.platform === "linux") {
    try { return statTicks(await fs.readFile(`/proc/${pid}/stat`, "utf8")); }
    catch { return null; }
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

const read = new Map(); // pid -> { at, ms }: a reader asks on every draw, a Windows read starts PowerShell

const lives = (pid) => { try { process.kill(pid, 0); return true; } catch (error) { return error.code === "EPERM"; } };

/** When the pid's process started, in epoch ms, for a synchronous reader; null when it cannot be read. A read start is kept
 * 10 min while the process lives (gone: dropped, null; a number Windows gave to another program is noticed after the 10 min);
 * an unreadable one 60 s. */
function startedAtSync(pid) {
  const kept = read.get(pid);
  if (kept) {
    if (!lives(pid)) { read.delete(pid); return null; }
    if (Date.now() - kept.at < (kept.ms === null ? 60000 : 600000)) return kept.ms;
  }
  let ms = null;
  try {
    if (process.platform === "win32") {
      const ticks = execFileSync(powershell(), startArgs(pid), { encoding: "utf8", windowsHide: true, timeout: QUERY_MS, cwd: os.tmpdir(), stdio: ["ignore", "pipe", "ignore"] }).trim();
      ms = Number((BigInt(ticks) - EPOCH_TICKS) / 10000n);
    } else if (process.platform === "linux") {
      const boot = Number(/^btime (\d+)/m.exec(readFileSync("/proc/stat", "utf8"))[1]);
      ms = (boot + Number(statTicks(readFileSync(`/proc/${pid}/stat`, "utf8"))) / 100) * 1000;
    } // shortcut: macOS gives the start as local text, so it stays unread; parse it when a macOS user needs it
  } catch { ms = null; } // unreadable: the caller keeps its old answer
  read.set(pid, { at: Date.now(), ms });
  return ms;
}

/** pid -> start in epoch ms (null: unreadable) of the live ones among `pids`; Windows: one PowerShell for all of them */
function startsOf(pids) {
  const live = pids.filter(lives);
  if (process.platform !== "win32" || !live.length) return new Map(live.map((pid) => [pid, startedAtSync(pid)]));
  const out = new Map(live.map((pid) => [pid, null]));
  const each = `foreach ($id in ${live.map(Number).join(",")}) { try { "$id " + [Diagnostics.Process]::GetProcessById($id).StartTime.ToUniversalTime().Ticks.ToString() } catch { continue } }`;
  let text;
  try { text = execFileSync(powershell(), ["-NoProfile", "-NonInteractive", "-Command", each], { encoding: "utf8", windowsHide: true, timeout: QUERY_MS, cwd: os.tmpdir(), stdio: ["ignore", "pipe", "ignore"] }); } catch { text = ""; }
  for (const [, pid, ticks] of text.matchAll(/^(\d+) (\d+)\r?$/gm)) out.set(Number(pid), Number((BigInt(ticks) - EPOCH_TICKS) / 10000n));
  return out;
}

// Windows: derived from the clock, never a PowerShell child (it can outlast its timeout under load); Linux: a file read.
let own;
const ownStart = () => (own ??= process.platform === "win32"
  ? Promise.resolve((BigInt(Math.round(Date.now() - process.uptime() * 1000)) * 10000n + EPOCH_TICKS).toString())
  : processStart(process.pid).then((value) => {
    if (!value) { own = null; throw new Error("Cannot read this process's start time for the machine lock"); }
    return value;
  }));

module.exports = { processStart, ownStart, sameStart, startedAtSync, startsOf, QUERY_MS };
