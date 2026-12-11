// Who listens on a local TCP port, asked of the operating system (#841). A dashboard's /api/ping answer is
// self-reported, so no process is stopped on it alone: the named pid must own the LISTEN socket on that port.
// win32: `netstat -ano -p TCP`; linux: /proc/net/tcp(6) inode matched in /proc/<pid>/fd; darwin: lsof. Argument arrays only.
// Any failure or mismatch is a reason string (fail closed); null means proven. Tests: test/dashboard-orphan.test.js.
const fs = require("node:fs");
const { execFile } = require("node:child_process");

/** a pid that may be stopped: a real process id, never init, this process or its parent */
const validPid = (pid) => Number.isInteger(pid) && pid > 1 && pid !== process.pid && pid !== process.ppid;

const run = (file, args) => new Promise((resolve, reject) => {
  execFile(file, args, { windowsHide: true, timeout: 15000, maxBuffer: 8 * 1024 * 1024 }, (error, stdout) => (error ? reject(error) : resolve(String(stdout))));
});

const listeningPort = (address, port) => /^(127\.0\.0\.1|0\.0\.0\.0|\[::1?\]|\*)$/.test(address.slice(0, address.lastIndexOf(":"))) && Number(address.slice(address.lastIndexOf(":") + 1)) === port;

async function win32(pid, port) {
  const out = await run("netstat", ["-ano", "-p", "TCP"]);
  return out.split(/\r?\n/).some((line) => {
    const cols = line.trim().split(/\s+/);
    return cols[3] === "LISTENING" && listeningPort(cols[1] || "", port) && Number(cols[4]) === pid;
  });
}

function linux(pid, port) {
  const inodes = new Set();
  for (const table of ["/proc/net/tcp", "/proc/net/tcp6"]) {
    let text = "";
    try { text = fs.readFileSync(table, "utf8"); } catch { continue; }
    for (const line of text.split("\n").slice(1)) {
      const cols = line.trim().split(/\s+/);
      if (cols[3] === "0A" && parseInt((cols[1] || "").split(":")[1], 16) === port) inodes.add(cols[9]);
    }
  }
  return fs.readdirSync(`/proc/${pid}/fd`).some((fd) => {
    try { const m = /^socket:\[(\d+)\]$/.exec(fs.readlinkSync(`/proc/${pid}/fd/${fd}`)); return Boolean(m) && inodes.has(m[1]); } catch { return false; }
  });
}

async function darwin(pid, port) {
  const out = await run("lsof", ["-nP", `-iTCP:${port}`, "-sTCP:LISTEN", "-t"]);
  return out.split(/\s+/).includes(String(pid));
}

/** null when `pid` owns the LISTEN socket on `port`; else why not (a sentence) */
async function ownsPort(pid, port, platform = process.platform) {
  if (!validPid(pid)) return `pid ${pid} is not a process this command may stop`;
  if (!Number.isInteger(port) || port < 1) return `port ${port} cannot be checked`;
  const asks = { win32, linux, darwin }[platform];
  if (!asks) return `no way to check the port owner on ${platform}`;
  try { return (await asks(pid, port)) ? null : `pid ${pid} does not own the listening socket on port ${port}`; }
  catch (error) { return `the owner of port ${port} could not be checked (${error.code || error.message})`; }
}

module.exports = { ownsPort, validPid };
