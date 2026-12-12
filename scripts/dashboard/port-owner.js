// Who listens on a local TCP port, asked of the operating system (#841). A dashboard's /api/ping answer is
// self-reported, so no process is stopped on it alone: the named pid must own the LISTEN socket on that port.
// win32: `netstat -ano -p TCP`; linux: /proc/net/tcp(6) inode matched in /proc/<pid>/fd; darwin: lsof. Argument arrays only.
// Any failure or mismatch is a reason string (fail closed); null means proven. `provenOurs` is the one place that
// decides a stop: launch.js (pid file and orphan) and ensure.js both use it. Tests: test/dashboard-orphan.test.js.
const fs = require("node:fs");
const { execFile } = require("node:child_process");

/** a pid that may be stopped: a real process id, never init or this process (its parent may be the dashboard a self-update replaces: the other proofs still decide) */
const validPid = (pid) => Number.isInteger(pid) && pid > 1 && pid !== process.pid;

const run = (file, args) => new Promise((resolve, reject) => {
  execFile(file, args, { windowsHide: true, timeout: 15000, maxBuffer: 8 * 1024 * 1024 }, (error, stdout) => (error ? reject(error) : resolve(String(stdout))));
});

// "127.0.0.1:7777", "0.0.0.0:7777", "[::1]:7777", "[::]:7777", "*:7777": a socket reachable on this machine's loopback
const onPort = (address, port) => {
  const at = address.lastIndexOf(":");
  return /^(127\.0\.0\.1|0\.0\.0\.0|\[::1?\]|\*)$/.test(address.slice(0, at)) && Number(address.slice(at + 1)) === port;
};
// /proc/net/tcp hex addresses (little-endian words): 127.0.0.1, 0.0.0.0, ::1, ::
const PROC_LOCAL = new Set(["0100007F", "00000000", "00000000000000000000000001000000", "00000000000000000000000000000000"]);

async function win32(pid, port) {
  // the state word is localised: a listening row is the one whose foreign address is the zero address
  const out = await run("netstat", ["-ano", "-p", "TCP"]);
  return out.split(/\r?\n/).some((line) => {
    const cols = line.trim().split(/\s+/);
    return cols.length >= 5 && /^(0\.0\.0\.0|\[::\]|\*):0$/.test(cols[2]) && onPort(cols[1], port) && Number(cols[cols.length - 1]) === pid;
  });
}

function linux(pid, port) {
  const inodes = new Set();
  for (const table of ["/proc/net/tcp", "/proc/net/tcp6"]) {
    let text = "";
    try { text = fs.readFileSync(table, "utf8"); } catch { continue; }
    for (const line of text.split("\n").slice(1)) {
      const cols = line.trim().split(/\s+/);
      const [host, hex] = (cols[1] || "").split(":");
      if (cols[3] === "0A" && PROC_LOCAL.has(host) && parseInt(hex, 16) === port) inodes.add(cols[9]);
    }
  }
  return fs.readdirSync(`/proc/${pid}/fd`).some((fd) => {
    try { const m = /^socket:\[(\d+)\]$/.exec(fs.readlinkSync(`/proc/${pid}/fd/${fd}`)); return Boolean(m) && inodes.has(m[1]); } catch { return false; }
  });
}

async function darwin(pid, port) {
  const out = await run("lsof", ["-nP", `-iTCP:${port}`, "-sTCP:LISTEN", "-Fpn"]);
  let current = null;
  return out.split(/\r?\n/).some((line) => {
    if (line.startsWith("p")) current = Number(line.slice(1));
    return line.startsWith("n") && current === pid && onPort(line.slice(1), port);
  });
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

/**
 * Is `answer` (the ping on `port`) this checkout's dashboard, running as `pid`? { ours, stopWhy() }: `ours` is the
 * identity (the answer names that pid and this main: enough to keep it), `stopWhy()` null only when that pid may be
 * stopped: a valid pid that owns the listening socket (`owns` is required: none given means stop nothing).
 */
function provenOurs(answer, { pid, port, main, same, owns }) {
  const ours = Boolean(answer?.pid) && answer.pid === pid && same(answer.main, main);
  const stopWhy = async () => {
    if (!validPid(pid)) return `pid ${pid} is not a process this command may stop`;
    return typeof owns === "function" ? owns(pid, port) : "no check of the port owner is available";
  };
  return { ours, stopWhy };
}

module.exports = { ownsPort, validPid, provenOurs };
