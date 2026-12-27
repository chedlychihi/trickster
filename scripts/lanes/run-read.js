// #1260 (docs/specs/pc-stays-usable-data.md, "Reading a run"): the process table with each process's memory, parent,
// start and test file. Windows: one PowerShell stays open for the run; Linux: /proc. Used by run-watch.js.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");

const QUERY_MS = 30000; // one reading; the first one also starts PowerShell

const testFile = /\.test\.[cm]?js$/;
/** The test file a process runs: never the `node --test` that starts them */
const testOf = (args) => (args.includes("--test") ? null : args.find((arg) => testFile.test(arg)) ?? null);
const splitWindows = (line) => (line.match(/"[^"]*"|[^\s"]+/g) || []).map((arg) => arg.replace(/^"|"$/g, ""));

// .NET, never a cmdlet (#776). One PowerShell answers a line on stdin with one table; stdin's end ends it.
const SCRIPT = `$s = [wmisearcher]'SELECT ProcessId,ParentProcessId,PrivatePageCount,CreationDate,CommandLine FROM Win32_Process'
while ($null -ne [Console]::In.ReadLine()) {
  try {
    foreach ($p in $s.Get()) {
      $c = [string]$p['CommandLine']; $t = 0
      if ($c.Contains('.test.')) { $c = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($c)) } else { $c = '' }
      if ($p['CreationDate']) { $t = [Management.ManagementDateTimeConverter]::ToDateTime($p['CreationDate']).ToUniversalTime().Ticks }
      [Console]::Out.WriteLine(('{0} {1} {2} {3} {4}' -f $p['ProcessId'], $p['ParentProcessId'], $p['PrivatePageCount'], $t, $c))
    }
    [Console]::Out.WriteLine('END')
  } catch { [Console]::Out.WriteLine('FAIL ' + ($_.Exception.GetBaseException().Message -replace '\s+', ' ')) }
}`;

/** One PowerShell that answers each line on stdin */
function powershell() {
  const exe = path.join(process.env.SystemRoot || "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  return spawn(exe, ["-NoProfile", "-NonInteractive", "-Command", SCRIPT], { cwd: os.tmpdir(), windowsHide: true, stdio: ["pipe", "pipe", "ignore"] });
}

/** Windows: the process table as [{ pid, parent, start, bytes, test }]; bytes: private, on disk too */
function windowsReader(start = powershell) {
  let child = null, pending = null, text = "";
  const settle = (error, table) => {
    const one = pending;
    pending = null;
    text = "";
    if (!one) return;
    clearTimeout(one.timer);
    if (error) one.reject(error); else one.resolve(table);
  };
  const close = (why = "the reader ended") => {
    const old = child;
    child = null;
    if (old) { old.stdin.destroy(); old.stdout.destroy(); old.kill(); old.unref(); }
    settle(new Error(why));
  };
  const parse = () => {
    const end = /^(END|FAIL)(?: (.*?))?\r?$/m.exec(text);
    if (!end) return;
    // the next reading gets a new PowerShell: a broken connection to Windows never heals in the old one
    if (end[1] === "FAIL") return close(`Windows did not list its processes${end[2] ? `: ${end[2]}` : ""}`);
    const table = [...text.matchAll(/^(\d+) (\d+) (\d+) (\d+) (\S*)\r?$/gm)].map(([, pid, parent, bytes, start, command]) =>
      ({ pid: Number(pid), parent: Number(parent), start, bytes: Number(bytes), test: command ? testOf(splitWindows(Buffer.from(command, "base64").toString("utf8"))) : null }));
    settle(null, table);
  };
  const open = () => {
    child = start();
    child.stdin.on("error", () => {});
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (data) => { text += data; parse(); });
    const own = child; // a late event of an ended reader must not end its successor
    for (const event of ["error", "exit"]) own.on(event, () => { if (child === own) close(); });
  };
  const read = () => {
    if (pending) return pending.promise;
    const one = {};
    one.promise = new Promise((resolve, reject) => { one.resolve = resolve; one.reject = reject; });
    pending = one;
    if (!child) open();
    one.timer = setTimeout(() => close(), QUERY_MS);
    child.stdin.write("\n");
    return one.promise;
  };
  return { read, close };
}

/** Linux: /proc; bytes are the anonymous memory in RAM and in swap */
async function linuxTable() {
  const table = [];
  for (const name of fs.readdirSync("/proc")) {
    if (!/^\d+$/.test(name)) continue;
    try {
      const stat = fs.readFileSync(`/proc/${name}/stat`, "utf8");
      const fields = stat.slice(stat.lastIndexOf(")") + 2).split(/\s+/);
      const status = fs.readFileSync(`/proc/${name}/status`, "utf8");
      const kb = (key) => Number(new RegExp(`^${key}:\\s+(\\d+)`, "m").exec(status)?.[1] ?? 0);
      const args = fs.readFileSync(`/proc/${name}/cmdline`, "utf8").split("\0");
      table.push({ pid: Number(name), parent: Number(fields[1]), start: fields[19], bytes: (kb("RssAnon") + kb("VmSwap")) * 1024, test: testOf(args) });
    } catch { continue; } // gone meanwhile
  }
  return table;
}

const reader = () => (process.platform === "win32" ? windowsReader() : { read: linuxTable, close() {} });

module.exports = { reader, testFile, windowsReader };
