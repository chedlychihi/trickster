// #916: run one Node test file, collect its test times and inherited git trace, then remove the private trace.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { performance } = require("node:perf_hooks");
const { pathToFileURL } = require("node:url");
const { spawn, execFile } = require("node:child_process");
const { chooseCause, limitMs } = require("./why-cause");
const { allLanes, matches } = require("./plan");
const { runnerWords, expandLane } = require("./globs");
const { startedAtSync, startsOf, QUERY_MS } = require("../lib/process-start");
const { isApproved, testParts } = require("./approval");

const flat = (text) => require("../checks/secrets").scrub(text).replace(/\s+/g, " ").trim();
const seconds = (ms) => `${Math.round(ms / 10) / 100} s`;

function runner(lane) {
  const words = runnerWords(lane.command), at = words.indexOf("--test");
  if (!/^node(?:\.exe)?$/i.test(path.basename(words[0] || "")) || at < 0 || lane.junit) return null;
  // Legacy lanes list their files in command; testGlob lanes keep just the runner and flags.
  const end = words.findIndex((word, index) => index > at && /^(?:test[\\/]|.*[*?])/.test(word));
  const args = words.slice(1, end < 0 ? undefined : end);
  for (let i = 0; i < args.length; i += 1) {
    if (/^--test-reporter(?:-destination)?(?:=|$)/.test(args[i])) args.splice(i--, args[i].includes("=") ? 1 : 2);
  }
  return { executable: words[0], args };
}

function events(folder) {
  return fs.readdirSync(folder).filter((name) => name.endsWith(".jsonl")).flatMap((name) => {
    return fs.readFileSync(path.join(folder, name), "utf8").split("\n").flatMap((line) => { try { return [JSON.parse(line)]; } catch { return []; } });
  });
}

/** CreationDate of a Win32_Process row (PowerShell 5.1 writes "/Date(ms)/") in ms, or null */
const createdAt = (row) => { const ms = /Date\((-?\d+)\)/.exec(String(row.CreationDate))?.[1]; return ms === undefined ? null : Number(ms); };

/** Stop the POSIX group, or the Windows descendants individually, without a shell or taskkill. */
async function stop(child, folder) {
  const running = () => child.exitCode === null && child.signalCode === null;
  if (process.platform !== "win32") {
    try { process.kill(-child.pid, "SIGKILL"); } catch (error) { if (error.code !== "ESRCH" && error.code !== "EPERM") throw error; }
  }
  const traced = new Map();
  for (const event of events(folder)) {
    if (event.type === "spawn") traced.set(event.pid, event.at);
    if (event.type === "exit") traced.delete(event.pid);
  }
  const win = process.platform === "win32";
  let rows = [];
  if (win && (traced.size || running())) {
    // One query: native descendants and children that emptied their environment, with their start times.
    const shell = path.join(process.env.SystemRoot || "C:\\Windows", "System32/WindowsPowerShell/v1.0/powershell.exe");
    rows = await new Promise((resolve) => execFile(shell, ["-NoProfile", "-NonInteractive", "-Command",
      "Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,CreationDate | ConvertTo-Json -Compress"],
    { windowsHide: true, timeout: QUERY_MS, cwd: folder, maxBuffer: 8 * 1024 * 1024 }, (error, stdout) => {
      try { resolve(error ? [] : [].concat(JSON.parse(stdout))); } catch { resolve([]); }
    }));
  }
  const made = new Map(rows.map((row) => [row.ProcessId, createdAt(row)]));
  // A number can belong to another program by now: kill a traced pid only when its process started when the trace says (2 s).
  // Windows: a traced pid the WMI query did not answer for (timed out on a loaded PC) is asked without WMI (#979).
  const starts = win ? startsOf([...traced.keys()].filter((pid) => !made.has(pid))) : null;
  const startOf = (pid) => win ? made.get(pid) ?? starts.get(pid) ?? null : startedAtSync(pid);
  const active = new Set([...traced].filter(([pid, at]) => {
    const start = Number.isFinite(at) ? startOf(pid) : null;
    return start !== null && Math.abs(start - at) <= 2000;
  }).map(([pid]) => pid));
  if (win) {
    const parents = new Set(active);
    if (running()) parents.add(child.pid);
    let previous;
    do {
      previous = parents.size;
      for (const row of rows) {
        const parent = made.get(row.ParentProcessId), mine = made.get(row.ProcessId);
        // a row is a child only when created at or after its parent (a reused parent number is not its parent)
        if (parents.has(row.ParentProcessId) && parent != null && mine != null && mine >= parent) { parents.add(row.ProcessId); active.add(row.ProcessId); }
      }
    } while (parents.size > previous);
  }
  for (const pid of [...active].reverse()) try { process.kill(pid, "SIGKILL"); } catch (error) { if (error.code !== "ESRCH") throw error; }
  if (running()) child.kill("SIGKILL");
}

async function measure(ctx, input, { limitMs: bound, held } = {}) {
  const root = fs.realpathSync.native(ctx.root), target = fs.realpathSync.native(path.resolve(root, input));
  const file = path.relative(root, target).replace(/\\/g, "/");
  if (!file || file.startsWith("../") || path.isAbsolute(file) || !fs.statSync(target).isFile()) throw new Error("tests why needs one file inside the project");
  const headOf = (one) => { try { return runner(one); } catch { return null; } }; // shell-based and other runners are unsupported
  // Only a file a lane lists runs, as check.js expands it: a testGlob lane's tracked matches, a legacy lane's own paths.
  const listed = allLanes(ctx.config).flatMap((one) => {
    try {
      if (!one.testGlob) return testParts(one.command)?.paths.includes(file) ? [{ lane: one, command: one.command }] : [];
      const full = expandLane(root, { ...one, part: undefined });
      return testParts(full.command).paths.includes(file) ? [{ lane: one, command: full.command }] : [];
    } catch { return []; } // a lane that does not expand lists nothing
  }).map((one) => ({ ...one, head: headOf(one.lane) }));
  const approvedOf = (one) => isApproved(ctx.trust, one.command, ctx.config.env.pass, root, one.lane.testGlob);
  const chosen = listed.find((one) => one.head && approvedOf(one)) || listed.find((one) => one.head) || listed[0];
  if (!chosen) {
    const other = allLanes(ctx.config).find((one) => matches(file, one.files));
    if (other && !headOf(other)) return { code: 0, text: `${file}: this lane does not use Node's runner; no measurement` };
    return { code: 1, text: `${file}: no approved lane runs this file; no measurement` };
  }
  const { lane, head } = chosen;
  if (!head) return { code: 0, text: `${file}: this lane does not use Node's runner; no measurement` };
  if (!approvedOf(chosen)) return { code: 1, text: `${file}: lane ${lane.name} is not approved; no measurement` };
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "trickster-why-"));
  let child, timer, over = false, stopping;
  const start = performance.now(), budget = bound ?? limitMs(lane);
  try {
    const env = require("./environment").scrubEnvironment(process.env, ctx.config.env.pass);
    delete env.NODE_TEST_CONTEXT;
    env.NODE_OPTIONS = `--require=${JSON.stringify(path.join(__dirname, "why-trace.js"))}`;
    env.TRICKSTER_WHY_TRACE = folder;
    env.TRICKSTER_WHY_DEADLINE = String(Date.now() + budget);
    if (held) env.TRICKSTER_HEAVY_HELD = String(held);
    let output = "", error;
    child = spawn(head.executable, [...head.args, `--test-reporter=${pathToFileURL(path.join(__dirname, "why-reporter.js")).href}`, file], {
      cwd: root, env, detached: process.platform !== "win32", windowsHide: true, stdio: ["ignore", "pipe", "ignore"],
    });
    child.stdout.on("data", (chunk) => { output = (output + chunk).slice(-8 * 1024 * 1024); });
    const code = await new Promise((resolve) => {
      child.on("error", (err) => { error = err.message; });
      child.on("close", resolve);
      timer = setTimeout(() => { over = true; stopping = stop(child, folder); stopping.catch(() => child.kill("SIGKILL")); }, budget);
    });
    clearTimeout(timer);
    await stopping;
    const ms = performance.now() - start;
    if (over || ms >= budget) return { code: 124, text: `${file}: measuring run over its limit (${seconds(budget)}); child and descendants stopped` };
    if (code !== 0 || error) return { code: 1, text: flat(`${file}: measuring run failed (${error || `exit ${code}`})`) };
    const { tests, testMs } = JSON.parse(output);
    const git = events(folder).filter((event) => event.type === "git"), gitMs = git.reduce((sum, event) => sum + event.ms, 0);
    const cause = chooseCause({ ms, tests, gitMs, commands: git.map((event) => event.command), testMs });
    const top = [...tests].sort((a, b) => b.ms - a.ms).slice(0, 3).map((one) => `${one.name} (${seconds(one.ms)})`).join(", ");
    const name = cause.name || (cause.cause === "git" ? `git: ${cause.top.join(", ")}` : cause.cause);
    return { code: 0, text: flat(`${file}: ${seconds(ms)}, ${tests.length} tests; slowest: ${top || "none"}; at least ${git.length} git starts (${seconds(gitMs)}); ${name}: ${cause.fix}`) };
  } finally {
    clearTimeout(timer);
    try { if (child?.pid) await stop(child, folder); }
    finally { fs.rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); }
  }
}

module.exports = { measure, stop };
