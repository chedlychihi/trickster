// The dashboard brought up at session start without asking (docs/specs/story-management.md, PR split 2c;
// docs/specs/switch-part-c.md Spec values 4 and 6): always from the SHA-checked pinned copy (`code` = hooks/pinned.js
// inspect(main): { dir, sha } or { problem }; a problem starts nothing and is the one line). None running -> started
// detached from the main checkout (it outlives the session) with its watcher; ours from another pinned SHA ->
// replaced; ours and current -> kept; one answering for another main checkout is never stopped; never in Away. A pid
// file whose pid is dead, or that no dashboard answers for, is stale: replaced, its pid never stopped (Windows reuses
// pids). One ensure at a time per clone (<state>/dashboard-ensure.lock): a second waits, then finds the first's.
// `trickster dashboard --ensure` runs it (skill orchestrate, session start). Tests: test/story-readers.test.js,
// test/switch-part-c-start.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { readJson, tryMachineLock, pauseAsync } = require("../lib/artifacts");
const { pidAlive } = require("../lib/parent-watch");
const { scaled } = require("../lib/load-factor");
const { backgroundEnv } = require("../lib/background");

const real = (file) => { try { return fs.realpathSync.native(file).toLowerCase(); } catch { return null; } };
const sameFolder = (a, b) => Boolean(a && b) && real(a) !== null && real(a) === real(b);
const oneLine = (text) => String(text).replace(/\s+/g, " ").trim();
// unscaled ms: a holder's longest hold is stop + start, so a second ensure waits that plus a stop's worth of headroom
const STOP = 10000, START = 90000;
const waits = Object.freeze({ stop: STOP, start: START, lock: STOP + START + STOP });

/** The real launcher: { alive(pid), ping(port) -> { pid, main, sha } | null, stop(pid), start(main, code) -> { pid, port, url } } */
function realLauncher(state, { stop = waits.stop, start = waits.start } = {}) {
  const pidFile = path.join(state, "dashboard.json");
  const waitFor = async (test, ms, why) => { for (const end = Date.now() + ms; Date.now() < end; await pauseAsync(100)) if (test()) return; throw new Error(why); };
  return {
    alive: pidAlive,
    ping: (port) => require("./launch").ping(port),
    stop: async (pid) => {
      try { process.kill(pid); } catch (error) { if (error.code !== "ESRCH") throw error; }
      await waitFor(() => !pidAlive(pid), scaled(stop), `the running dashboard (pid ${pid}) did not stop`);
    },
    start: async (main, code) => {
      // the pinned copy's own CLI, never this process's folder (a worktree's or the plugin's)
      const child = spawn(process.execPath, [path.join(code.dir, "bin", "trickster.js"), "dashboard", "--watcher"], { cwd: main, env: backgroundEnv(), detached: true, stdio: "ignore", windowsHide: true });
      require("../lib/background").atNormal(child);
      let exited = null;
      child.on("error", (error) => { exited ??= error.message; });
      child.on("exit", (status) => { exited ??= `exited (code ${status})`; });
      child.unref();
      // on a busy PC it can take over 20 s to start: wait on its pid file or its exit, with headroom
      let record;
      const started = () => Number.isInteger(child.pid) && record?.pid === child.pid; // a failed spawn has no pid
      try {
        await waitFor(() => { record = readJson(pidFile, null, { warn: () => {} }); return started() || exited !== null; }, scaled(start), `the dashboard did not start within ${start / 1000} s (trickster dashboard shows why)`);
      } catch (error) {
        if (exited === null) child.kill(); // still ours: no exit event yet
        throw error;
      }
      if (!started()) throw new Error(`the dashboard ${exited} before it started (trickster dashboard shows why)`);
      return { pid: record.pid, port: record.port, url: record.url };
    },
  };
}

async function decide({ main, state, code, launcher }) {
  const record = readJson(path.join(state, "dashboard.json"), null, { warn: () => {} });
  const answer = record?.pid && launcher.alive(record.pid) ? await launcher.ping(record.port) : null;
  const ours = Boolean(answer) && answer.pid === record.pid && sameFolder(answer.main, main);
  if (ours && answer.sha === code.sha) return { action: "kept", line: `Dashboard: ${record.url}` };
  try {
    if (ours) await launcher.stop(record.pid);
    const started = await launcher.start(main, code);
    return { action: ours ? "replaced" : "started", line: `Dashboard: ${started.url}` };
  } catch (error) { return { action: "failed", line: oneLine(`Dashboard not started: ${error.message}`) }; }
}

/** { action: "started" | "replaced" | "kept" | "skipped" | "failed", line } ; line is one chat line ("" when skipped) */
async function ensureDashboard({ main, state, mode, code, launcher = realLauncher(state) }) {
  if (mode === "Away") return { action: "skipped", line: "" };
  if (!code?.dir || !code.sha) return { action: "failed", line: oneLine(`Dashboard not started: ${code?.problem || code?.skip || "no verified pinned copy"}`) };
  const lock = path.join(state, "dashboard-ensure.lock");
  for (const end = Date.now() + scaled(waits.lock); ;) {
    const got = await tryMachineLock(lock, {});
    if (got.release) {
      try { return await decide({ main, state, code, launcher }); } finally { await got.release(); }
    }
    if (Date.now() > end) return { action: "failed", line: "Dashboard not started: another session's start did not finish (dashboard-ensure.lock)" };
    if (!got.again) await pauseAsync(100);
  }
}

module.exports = { ensureDashboard, realLauncher, waits };
