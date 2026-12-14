// CPU load sampling, used to size how many lanes run at once.
const os = require("node:os");
const path = require("node:path");
const { execFile } = require("node:child_process");

/** The CPUs this process may use against the machine's (#86): a cap (a game booster's affinity) under half is named. */
function cpuCap({ usable = os.availableParallelism(), total = os.cpus().length } = {}) {
  return { usable, total, capped: usable < total / 2 };
}

const counts = (cap) => `${cap.usable} of ${cap.total} CPUs usable`;

/** The check's start line on a capped machine; "" otherwise. */
function capWarning(cap) {
  return cap.capped ? `warning: ${counts(cap)}; tests run slower and lanes may time out` : "";
}

/** A lane's reason: a timeout on a capped machine says the machine is under load; any other reason is kept. */
function capReason(reason, cap) {
  return reason === "timeout" && cap.capped ? "timeout (machine under load)" : reason;
}

// shortcut: at most 52 CPUs, so the mask stays an exact Number; a bigger machine's lanes use CPUs 2-51
const maskCpus = (cap) => Math.min(cap.total, 52);

/** A capped Windows process's lane mask (#223): every CPU except 0-1, where a game booster pins this app; else null. */
function laneMask(cap, platform = process.platform) {
  return platform === "win32" && cap.capped && cap.total > 2 ? 2 ** maskCpus(cap) - 4 : null;
}

/** The processors a lane may use: the mask's on a capped Windows machine, else this process's (#706) */
const laneCpus = (cap, platform = process.platform) => (laneMask(cap, platform) ? maskCpus(cap) - 2 : cap.usable);

/** Doctor's line on a capped machine; "" otherwise. */
function capLine(cap, platform = process.platform) {
  if (!cap.capped) return "";
  const lanes = laneMask(cap, platform) ? `; check lanes run on CPUs 2-${maskCpus(cap) - 1}` : "";
  return `machine under load: ${counts(cap)}${lanes}`;
}

/** Sets a child's CPU affinity; resolves once done. TRICKSTER_AFFINITY names a node script run in the setter's place (the
 * tests' seam). A failure (the child gone, access denied) is one warning line: the lane runs on as it is. */
function setAffinity(pid, mask, env = process.env) {
  const powershell = path.join(env.SystemRoot || "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  const [file, args] = env.TRICKSTER_AFFINITY ? [process.execPath, [env.TRICKSTER_AFFINITY, String(pid), String(mask)]]
    : [powershell, ["-NoProfile", "-NonInteractive", "-Command", `(Get-Process -Id ${Number(pid)} -ErrorAction Stop).ProcessorAffinity = ${Number(mask)}`]];
  return new Promise((resolve) => {
    execFile(file, args, { encoding: "utf8", windowsHide: true, timeout: 10000, cwd: os.tmpdir() }, (error, stdout, stderr) => {
      if (error) process.stderr.write(`warning: could not widen lane ${pid}'s CPUs (${String(stderr || error.message).replace(/\s+/g, " ").trim()}); it runs on as it is\n`);
      resolve();
    });
  });
}

module.exports = { cpuCap, capWarning, capReason, laneMask, laneCpus, capLine, setAffinity };
