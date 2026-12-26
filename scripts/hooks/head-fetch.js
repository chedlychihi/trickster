// One `git fetch` of a PR head ref for the stop hook (#858), run as `node head-fetch.js <root> <spec> <ms>`.
// A hook cannot kill a git child tree from a synchronous call, which kills git and not the helper git started, so this runner owns the
// fetch: on the bound it kills the whole tree (taskkill /T on Windows, the process group elsewhere). Exit 0: fetched; 1: git
// failed (its stderr is passed on); 2: cut.
const { spawn, spawnSync } = require("node:child_process");
const path = require("node:path");
const { redact } = require("../lib/address");

const [root, spec, ms] = process.argv.slice(2);
const windows = process.platform === "win32";
const flags = ["http.lowSpeedLimit=1", "http.lowSpeedTime=6", "gc.auto=0", "maintenance.auto=false"].flatMap((one) => ["-c", one]);
const child = spawn("git", [...flags, "fetch", "--quiet", "--no-tags", "origin", spec], {
  cwd: root, env: { ...process.env, GIT_TERMINAL_PROMPT: "0", GCM_INTERACTIVE: "Never" }, stdio: ["ignore", "ignore", "pipe"], windowsHide: true, detached: !windows,
});
let err = "";
let cut = false;
child.stderr.on("data", (chunk) => { err = (err + chunk).slice(-8000); });
const kill = () => {
  try {
    if (windows) spawnSync(path.join(process.env.SystemRoot || "C:\\Windows", "System32", "taskkill.exe"), ["/T", "/F", "/PID", String(child.pid)], { windowsHide: true, timeout: 5000, stdio: "ignore" });
    else process.kill(-child.pid, "SIGKILL");
  } catch (error) { err += ` kill: ${require("../checks/secrets").errorLine(error)}`; }
};
const timer = setTimeout(() => { cut = true; kill(); }, Number(ms) || 8000);
child.on("error", (error) => { clearTimeout(timer); process.stderr.write(require("../checks/secrets").errorLine(error)); process.exitCode = 1; });
child.on("close", (code) => {
  clearTimeout(timer);
  if (!cut && !windows) kill(); // a helper that outlived git (the group is ours)
  process.stderr.write(cut ? `cut after ${ms} ms` : redact(err).trim().slice(-400)); // redacted before the cut: a cut address has no scheme to find
  process.exitCode = cut ? 2 : code === 0 ? 0 : 1;
});
