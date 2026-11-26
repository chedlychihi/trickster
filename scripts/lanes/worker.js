const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { exitWithParent } = require("../lib/parent-watch");

let child;
let stopping = false;
let timeout;
const windows = process.platform === "win32";
const OUTPUT_LIMIT = 64 * 1024;

function killTree() {
  if (!child?.pid) return;
  if (windows) {
    const taskkill = path.join(process.env.SystemRoot || "C:\\Windows", "System32", "taskkill.exe");
    const result = spawnSync(taskkill, ["/T", "/F", "/PID", String(child.pid)], {
      shell: false, windowsHide: true, encoding: "utf8", timeout: 10000,
    });
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error(`taskkill failed (${result.status}): ${(result.stderr || result.stdout).trim()}`);
  } else {
    try { process.kill(-child.pid, "SIGKILL"); } catch (error) { if (error.code !== "ESRCH") throw error; }
  }
}

// shortcut: only the runner's death is watched; a hard-killed worker (taskkill /F on its pid, SIGKILL) leaves the
// lane's processes running, because nothing is left to kill them. Upgrade: a job object (Windows) or a reaper process.
function abandon() {
  if (stopping) return;
  stopping = true;
  try { killTree(); } catch (error) {
    child?.kill("SIGKILL");
    process.stderr.write(`${error.message}\n`);
  } finally { process.exit(1); }
}
exitWithParent({ everyMs: 100, exit: abandon });
process.on("disconnect", abandon);
process.on("SIGINT", abandon);
process.on("SIGTERM", abandon);

// {stop: true}: the runner's AbortSignal. The runner keeps the channel open (disconnect() would stop its close event).
process.on("message", (message) => { if (message?.stop) abandon(); });
process.once("message", ({ stop, command, executable: direct, args: argv, input, root, env, timeoutMinutes }) => {
  if (stop) return;
  // Lane commands are the user's approved text and must use the platform shell's quoting.
  const upperEnv = Object.fromEntries(Object.entries(env).map(([name, value]) => [name.toUpperCase(), value]));
  const executable = windows ? (upperEnv.COMSPEC || path.join(upperEnv.SYSTEMROOT || "C:\\Windows", "System32", "cmd.exe")) : "/bin/sh";
  const args = windows ? ["/d", "/s", "/c", `"${command}"`] : ["-c", command];
  child = spawn(direct || executable, direct ? argv : args, { cwd: root, env, shell: false,
    windowsVerbatimArguments: windows && !direct, detached: !windows, windowsHide: true, stdio: [direct ? "pipe" : "ignore", "pipe", "pipe"] });
  require("../lib/priority").lowerWhenAway(child, root);
  if (direct) { child.stdin.on("error", () => {}); child.stdin.end(input || ""); }
  let output = "";
  let reason;
  let error;
  // Only the tail is kept: it holds the summary, and the output goes over IPC and into checks/*.json for retentionDays.
  const collect = (chunk) => { output = (output + chunk).slice(-OUTPUT_LIMIT); };
  child.stdout.setEncoding("utf8"); child.stderr.setEncoding("utf8");
  child.stdout.on("data", collect); child.stderr.on("data", collect);
  child.on("error", (err) => { error = err.message; });
  timeout = setTimeout(() => {
    reason = "timeout";
    try { killTree(); } catch (err) {
      error = err.message;
      child.kill("SIGKILL");
      child.stdout.destroy(); child.stderr.destroy();
    }
  }, timeoutMinutes * 60000);
  child.on("close", (code, signal) => {
    clearTimeout(timeout);
    stopping = true;
    // A lane that exits normally may leave background processes. POSIX: its process group goes too. Windows: the shell
    // is gone, so taskkill /T can no longer find its tree; leftovers live on (spec, Known gaps).
    if (!windows) try { process.kill(-child.pid, "SIGKILL"); } catch (err) { if (err.code !== "ESRCH") error ??= err.message; }
    if (process.connected) process.send({ code, signal, output, reason, error }, () => process.exit(0));
    else process.exit(1);
  });
});
