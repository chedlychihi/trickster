// Lane runner: starts the lane commands with their environment and collects each result.
const path = require("node:path");
const { spawn } = require("node:child_process");
const { performance } = require("node:perf_hooks");
const { trustDir } = require("../lib/main-checkout");
const { PARENT_ENV } = require("../lib/parent-watch");
const { approve } = require("./approval");
const { scrubEnvironment } = require("./environment");
const { cpuCap, laneMask, laneCpus, setAffinity } = require("../lib/cpu");
const { started } = require("./schedule");
const { lowerPriority } = require("../lib/priority");
const { acquireLane } = require("../lib/artifacts");
const { timesSetup, readTimes } = require("./slowest");
const { readFails } = require("./file-fails");
const { scrub } = require("../checks/secrets");
const { watch } = require("./tree-kill");

/** The lane worker (worker.js): runs one command and kills its whole tree at its timeout or when this process or the
 * IPC channel goes (a disconnect is how the screenshot lane stops its server) */
function spawnWorker() {
  // Windows: a non-detached child sits in libuv's kill-on-close job, so a killed runner took the worker down before
  // it could taskkill the lane, and the lane's grandchildren (silent breakaway) lived on. Detached, the worker sees
  // the runner go (IPC disconnect, parent watch) and kills the whole tree itself.
  return spawn(process.execPath, [path.join(__dirname, "worker.js")], {
    env: { ...scrubEnvironment(process.env, ["TRICKSTER_TREE_KILL"]), [PARENT_ENV]: String(process.pid) }, shell: false, detached: process.platform === "win32",
    windowsHide: true, stdio: ["ignore", "ignore", "pipe", "ipc"],
  });
}

// owner: whose config limits the run; agent: it is one whatever the environment says (a Codex job or review, #1260)
function attempt(root, lane, env, signal, onTail, side = 1, log = null, owner = { root }) {
  return new Promise((resolve) => {
    const start = performance.now();
    const times = timesSetup(env);
    // ownReporters (`tests run`): the lane names its reporters itself; with these beside them node warns of too many (#1260)
    env = { ...(lane.ownReporters ? { ...times.env, NODE_OPTIONS: env.NODE_OPTIONS ?? "" } : times.env), TRICKSTER_RUN_WATCHED: "1" };
    const run = require("./run-watch").planRun(owner, lane);
    const worker = spawnWorker();
    const abort = () => { if (worker.connected) worker.send({ stop: true }); }; // not disconnect(): it keeps "close" from firing
    signal?.addEventListener("abort", abort, { once: true });
    let result;
    const reaper = watch(worker.pid);
    let diagnostic = "", stopOutput = "";
    worker.stderr.on("data", (chunk) => { diagnostic += chunk; });
    worker.on("message", (message) => { if (typeof message?.chunk === "string") log?.write(message.chunk); else if (Array.isArray(message?.tail)) onTail?.(message.tail); else if (typeof message?.note === "string") console.log(message.note); else if (typeof message?.stopOutput === "string") stopOutput = scrub(message.stopOutput); else if (result === undefined && message && "lanePid" in message) reaper.record(message); else result = message; });
    worker.on("error", (error) => { result = { error: error.message }; });
    worker.on("close", async () => {
      if (result === undefined) await reaper.reap(); // the worker died with no result: kill the lane it left (#340)
      signal?.removeEventListener("abort", abort);
      result ??= { error: diagnostic || "lane worker stopped before reporting a result" };
      if (result.stopped) console.log(result.stopped);
      const match = lane.failCount ? new RegExp(lane.failCount).exec(result.output || "") : null;
      const failCount = match?.[1] !== undefined && /^\d+$/.test(match[1]) ? Number(match[1]) : (result.code === 0 ? 0 : 1);
      resolve({ ...result, failed: readFails(times, root), fileTimes: readTimes(times, root), output: result.output || (signal?.aborted ? stopOutput : ""), failCount, seconds: (performance.now() - start) / 1000,
        status: signal?.aborted ? "stopped" : result.code === 0 && !result.reason && !result.error && failCount === 0 ? "green" : "red" });
    });
    worker.on("spawn", async () => {
      if (signal?.aborted) { abort(); return; }
      if (lane.lowerPriority) lowerPriority(worker); // agent work in Away only (#318); lanes never set it (#281)
      const cap = cpuCap(), mask = laneMask(cap); // read per lane: a cap lifted mid-run is seen by the next lane (#223)
      if (mask) await setAffinity(worker.pid, mask); // before the command starts: the worker's children inherit it
      if (signal?.aborted) return; // the abort listener already told the worker to stop
      if (worker.connected) worker.send({ root, ...started(lane, laneCpus(cap), side), executable: lane.executable,
        input: lane.input, timeoutMinutes: lane.timeoutMinutes ?? 15, env, run });
    });
  });
}

// `keep`: names put back after the scrub for this run only (the custom local check keeps the heavy-slot marker, #375)
const kept = (scrubbed, env, keep) => ({ ...scrubbed, ...Object.fromEntries(keep.filter((name) => env[name] !== undefined).map((name) => [name, env[name]])) });
/** on a CPU-capped machine a lane's product timeouts scale by 3 (#323); a value kept through env.pass wins, and
 * `side` lanes at once raise a smaller one (#706) */
function withLoadFactor(env, side) {
  const now = env.TRICKSTER_LOAD_FACTOR ?? (cpuCap().capped ? "3" : undefined);
  const factor = side > 1 && !(Number(now) >= side) ? String(side) : now;
  return factor === undefined ? env : { ...env, TRICKSTER_LOAD_FACTOR: factor };
}

const withoutTimes = ({ fileTimes, failed, ...rest }) => rest; // reporter evidence stays out of the cache and attempts

async function runLane(root, lane, { trust = trustDir(root), pass = [], env = process.env, keep = [],
  reuse, save, onWait = console.log, signal, onTail, watch, side = 1, log, untracked } = {}) {
  if (!trust) throw new Error(`not in a git checkout: ${root}`);
  if (lane.testGlob && !lane.args) throw new Error(`${lane.name}: a testGlob lane runs only after expandLane (its test files are checked there)`);
  const startedAt = new Date().toISOString();
  const stopped = () => ({ name: lane.name, status: "stopped", startedAt, seconds: 0, attempts: [] });
  if (signal?.aborted) return stopped();
  if (!await approve(trust, lane.command, { pass, lane: lane.name, root, testGlob: lane.testGlob, untracked })) return { name: lane.name, status: "red", reason: "unapproved", startedAt, seconds: 0, attempts: [] };
  const start = performance.now();
  let lock, waited;
  const writer = log ? require("./log-writer").createLogWriter(log, { env }) : null; // the live log of this part (#947)
  const waiting = (line) => { waited ??= line; onWait(line); };
  try {
    if (lane.lock !== false) lock = await acquireLane(lane.lockGroup ?? lane.name, { lane: lane.name, root, waitSeconds: lane.lockWaitSeconds ?? 1800, onWait: waiting, signal });
  } catch (error) {
    if (signal?.aborted) return stopped();
    return { name: lane.name, status: "red", reason: "lock timeout", output: error.message, startedAt,
      seconds: (performance.now() - start) / 1000, attempts: [], ...(waited ? { waited } : {}) };
  }
  try {
    if (signal?.aborted) return stopped();
    const reused = await reuse?.(); // after acquiring: another worktree may have just saved a green result
    const cached = reused?.status ? reused : null;
    // { command }: run that narrower command (#375); { parts }: such commands in turn, up to the first red (#700)
    const parts = reused?.parts || [reused];
    let one = cached, ran = 0;
    for (; !cached && ran < parts.length && (!one || one.status === "green"); ran += 1) {
      const seen = watch?.(); // #704: the test history, around each attempt
      const next = await attempt(root, { ...lane, ...parts[ran] }, withLoadFactor(kept(scrubEnvironment(env, pass), env, keep), side), signal, onTail, side, writer);
      seen?.(next);
      one = one ? { ...next, output: `${one.output || ""}${next.output || ""}`, fileTimes: { ...one.fileTimes, ...next.fileTimes } } : next;
    }
    if (!cached) await save?.(withoutTimes(one), one, ran < parts.length); // publish before releasing the lock
    return { ...one, name: lane.name, command: lane.command, startedAt, seconds: (performance.now() - start) / 1000,
      attempts: cached ? [] : [withoutTimes(one)], ...(waited ? { waited, output: `${waited}\n${one.output || ""}` } : {}) };
  } finally { writer?.end(); await lock?.release(); }
}

module.exports = { runLane, attempt, spawnWorker };
