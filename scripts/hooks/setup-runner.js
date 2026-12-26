// The detached setup-check runner (setup-check.js starts it Spec values 2; the dashboard
// start: docs/specs/dashboard-session-start.md): it holds <state>/setup-check.lock with its pid and start, runs the check
// (argument array, no shell; none in Away) and stops it by its pid at the timeout (no result then), else writes
// <state>/setup-check.json { top, lines, at } atomically. Then it runs `ensure` (the pinned `dashboard --ensure`) the same
// way; a failed or timed-out start adds one line behind the lines not shown yet. Tests: test/install/switch-part-c-setup.test.js,
// test/unit/dashboard-start-runner.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { writeJson, removeLock } = require("../lib/artifacts");
const { ownStart } = require("../lib/process-start");
const { lockPid, noticeLines, oneLine } = require("./setup-check");

/** { out, err, code } of one argv, or null at the timeout; its own children go with it: on Windows libuv's kill-on-close job, elsewhere its process group */
const run = (argv, cwd, timeoutMs) => new Promise((resolve) => {
  const group = process.platform !== "win32";
  const child = spawn(argv[0], argv.slice(1), { cwd, stdio: ["ignore", "pipe", "pipe"], windowsHide: true, detached: group });
  let out = "", err = "";
  const timer = setTimeout(() => { try { if (group) process.kill(-child.pid); else child.kill(); } catch { err = "gone already"; } resolve(null); }, timeoutMs);
  child.stdout.on("data", (chunk) => { out += chunk; });
  child.stderr.on("data", (chunk) => { err += chunk; });
  child.on("error", () => { clearTimeout(timer); resolve(null); });
  child.on("close", (code) => { clearTimeout(timer); resolve({ out, err, code }); });
});
const lastLine = (text) => String(text).split(/\r?\n/).map((line) => line.trim()).filter(Boolean).pop();

/** Adds `line` to the waiting lines of this checkout (a file of another checkout is replaced: its lines are not shown here) */
function addLine(state, top, line) {
  const file = path.join(state, "setup-check.json");
  let lines = [];
  try { const saved = JSON.parse(fs.readFileSync(file, "utf8")); if (saved?.top === top && Array.isArray(saved.lines)) lines = saved.lines; } catch { lines = []; } // none waiting
  writeJson(file, { top, lines: [...lines, oneLine(line)], at: new Date().toISOString() });
}

async function main([job]) {
  const { state, top, timeoutMs, check, ensure, ensureTimeoutMs } = JSON.parse(job);
  const lock = path.join(state, "setup-check.lock");
  const mine = { pid: process.pid, startedAt: new Date().toISOString(), start: await ownStart() };
  // a write Windows denies to the end: the check runs all the same, under the lock the hook wrote
  try { writeJson(lock, mine); } catch (error) { process.stderr.write(`setup-check.lock not written: ${require("../checks/secrets").errorLine(error)}\n`); }
  try {
    const done = check ? await run(check, top, timeoutMs) : null;
    let found = null;
    try { found = JSON.parse(done?.out); } catch { found = null; } // timed out or not JSON: no result
    if (found) writeJson(path.join(state, "setup-check.json"), { top, lines: noticeLines(found), at: new Date().toISOString() });
    if (ensure) {
      const ended = await run(ensure, top, ensureTimeoutMs);
      if (!ended) addLine(state, top, `Dashboard not started: no answer in ${Math.round(ensureTimeoutMs / 1000)} s`);
      else if (ended.code !== 0) addLine(state, top, lastLine(ended.out) || lastLine(ended.err) || `Dashboard not started: exit code ${ended.code}`);
    }
  } finally {
    // by pid, not by text: on a busy PC the hook's own write of this pid (setup-check.js) can land after ours (#926)
    if (lockPid(lock) === process.pid) await removeLock(lock, fs.readFileSync(lock, "utf8"));
  }
}

if (require.main === module) main(process.argv.slice(2)).then(() => { process.exitCode = 0; }, () => { process.exitCode = 1; });
