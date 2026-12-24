// Lane worker: runs one lane command as a child, streams its output and reports its result.
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { exitWithParent } = require("../lib/parent-watch");
const { killTree, treeGone, WAIT_MS, laneStart } = require("./tree-kill");

let child;
let memory; // the run's watch (run-watch.js, #1260)
let stopping = false;
let output = ""; // the live output (last 64 KB), also read by abandon()
let timeout;
let tailTimer = null;
let stopTimer;
let timesFolder; // the lane's trickster-times-* folder: the runner removes it, this worker when the runner died (#711)
// The runner reads this pipe; once it died, a write fails with EPIPE as an 'error' event that, unhandled, killed the worker
// before it removed the times folder (#711). The report is lost with the runner: keep why, never crash.
let reportLost;
process.stderr.on("error", (error) => { reportLost = error.message; });
const windows = process.platform === "win32";
const OUTPUT_LIMIT = 64 * 1024;
const lastLines = () => output.split(/\r?\n/).filter((line) => line.trim()).slice(-TAIL_LINES);
// bytes, not UTF-16 characters; a cut drops the first partial line, so no secret keeps only its second half
const byteTail = (text, bytes) => {
  const all = Buffer.from(text), cut = all.subarray(-bytes).toString("utf8");
  return all.length > bytes ? cut.replace(/^[^\n]*\n/, "") : cut;
};
const STOP_OUTPUT = 16000; // the output a stopped lane keeps (docs/specs/red-evidence.md, value 5)
const TAIL_LINES = 6; // the live tail the dashboard's In flight console shows (docs/specs/board-redesign.md)
const TAIL_MS = 1000; // at most one tail message a second
const LIVE_MAX = 3 * 1024 * 1024; // the output sent on for the runner's log file (it keeps 2 MB, #947); the rest only fills `output`
/** Removes the times folder once the lane tree is gone; only a trickster-times-* folder, never throws */
function removeTimes() {
  try {
    if (timesFolder && path.basename(timesFolder).startsWith("trickster-times-")) fs.rmSync(timesFolder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  } catch (error) { try { process.stderr.write(`times folder left: ${error.message}\n`); } catch { timesFolder = undefined; /* the runner is gone: nothing more to report */ } }
}

/** The lane's tree, and what the watch saw of it whose parent is gone */
const killRun = () => (memory ? memory.end(() => killTree(child?.pid)) : killTree(child?.pid));

/** Waits for the killed tree and names the survivors on stderr */
async function gone(pids) {
  const alive = await treeGone(pids);
  if (alive.length) process.stderr.write(`lane processes still alive after ${WAIT_MS} ms: ${alive.join(", ")}\n`);
}

function abandon() {
  if (stopping) return;
  stopping = true;
  clearTimeout(timeout);
  clearTimeout(tailTimer);
  let killed = false;
  const kill = async () => {
    if (killed) return;
    killed = true;
    let pids = [];
    try { pids = await killRun(); } catch (error) {
      child?.kill("SIGKILL");
      process.stderr.write(`${error.message}\n`);
    }
    gone(pids).then(() => { removeTimes(); finish(1); });
  };
  // the last 16,000 bytes go first and are written before the kill; a stop right after the first output keeps it
  stopTimer = setTimeout(kill, 1000); stopTimer.unref(); // the send callback may never come: the lane's tree dies anyway
  try { if (process.connected && output) process.send({ stopOutput: byteTail(output, STOP_OUTPUT) }, kill); else kill(); } catch { kill(); }
}
const parentWatch = exitWithParent({ everyMs: 100, exit: abandon });
function finish(code) {
  clearTimeout(timeout);
  clearTimeout(tailTimer);
  clearTimeout(stopTimer);
  clearInterval(parentWatch.timer);
  memory?.close();
  child?.stdin?.destroy(); child?.stdout?.destroy(); child?.stderr?.destroy(); child?.unref();
  process.exitCode = code;
  if (process.connected) process.disconnect();
}
process.on("disconnect", abandon);
process.on("SIGINT", abandon);
process.on("SIGTERM", abandon);

// {stop: true}: the runner's AbortSignal. The runner keeps the channel open (disconnect() would stop its close event).
process.on("message", (message) => { if (message?.stop) abandon(); });
process.once("message", ({ stop, command, executable: direct, args: argv, input, root, env, timeoutMinutes, run }) => {
  if (stop) return;
  if (env?.TRICKSTER_FILE_TIMES) timesFolder = path.dirname(env.TRICKSTER_FILE_TIMES);
  // Lane commands are the user's approved text and must use the platform shell's quoting.
  const upperEnv = Object.fromEntries(Object.entries(env).map(([name, value]) => [name.toUpperCase(), value]));
  const executable = windows ? (upperEnv.COMSPEC || path.join(upperEnv.SYSTEMROOT || "C:\\Windows", "System32", "cmd.exe")) : "/bin/sh";
  const args = windows ? ["/d", "/s", "/c", `"${command}"`] : ["-c", command];
  child = spawn(direct || executable, direct ? argv : args, { cwd: root, env, shell: false,
    windowsVerbatimArguments: windows && !direct, detached: !windows, windowsHide: true, stdio: [direct ? "pipe" : "ignore", "pipe", "pipe"] });
  if (direct) { child.stdin.on("error", () => {}); child.stdin.end(input || ""); }
  let reason;
  let error;
  let reaped;
  let sent = 0;
  const live = (chunk) => { if (stopping || !process.connected || sent >= LIVE_MAX) return; sent += chunk.length; try { process.send({ chunk }); } catch { sent = LIVE_MAX; } };
  // Only the tail is kept: it holds the summary, and the output goes over IPC and into checks/*.json for retentionDays.
  const sendTail = () => { tailTimer = null; if (!stopping && process.connected) process.send({ tail: lastLines() }); };
  const collect = (chunk) => { output = (output + chunk).slice(-OUTPUT_LIMIT); tailTimer ??= setTimeout(sendTail, TAIL_MS); live(chunk); };
  child.stdout.setEncoding("utf8"); child.stderr.setEncoding("utf8");
  child.stdout.on("data", collect); child.stderr.on("data", collect);
  child.on("error", (err) => { error = err.message; });
  // the runner kills this tree if this worker dies hard (#340); sent at the spawn event, so a spawn error sends nothing
  child.on("spawn", async () => {
    const start = await laneStart(child.pid);
    if (start && process.connected && !stopping) try { process.send({ lanePid: child.pid, start }); } catch (error) { reportLost ??= error.message; /* the lane runs on, nothing is reaped */ }
  });
  // a stopped run: red with this reason, never a status of its own (the merge gate stops only on red, #1260)
  const end = (why) => {
    if (reason || stopping) return;
    reason = why;
    clearTimeout(timeout);
    reaped = (async () => {
      try { await gone(await killRun()); } catch (err) {
        error = err.message;
        child.kill("SIGKILL");
        child.stdout.destroy(); child.stderr.destroy();
      }
    })();
  };
  const say = (note) => { if (!stopping && process.connected) process.send({ note }); };
  if (run) memory = require("./run-watch").watchRun(run, { pid: child.pid, root, minutes: timeoutMinutes, onMemory: () => end("memory"), say });
  timeout = setTimeout(() => end("timeout"), timeoutMinutes * 60000);
  child.on("close", async (code, signal) => {
    if (stopping) return; // abandon() is killing the tree and exits once it is gone
    clearTimeout(timeout);
    clearTimeout(tailTimer);
    stopping = true;
    await reaped;
    // A lane that exits normally may leave background processes. POSIX: its process group goes too. Windows: the shell
    // is gone, so taskkill /T can no longer find its tree; leftovers live on (spec, Known gaps).
    if (!windows) try { process.kill(-child.pid, "SIGKILL"); } catch (err) { if (err.code !== "ESRCH") error ??= err.message; }
    const stopped = reason && memory ? memory.stopped(reason) : undefined;
    if (process.connected) process.send({ code, signal, output, reason, error, stopped }, () => finish(0));
    else finish(1);
  });
});
