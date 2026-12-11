// The dashboard brought up at session start without asking (docs/specs/story-management.md, PR split 2c;
// docs/specs/switch-part-c.md Spec values 4 and 6): always from the SHA-checked pinned copy (`code` = hooks/pinned.js
// inspect(main): { dir, sha } or { problem }; a problem starts nothing and is the one line). None running -> started
// detached from the main checkout (it outlives the session) with its watcher; ours from another pinned SHA ->
// replaced outside Away; ours and current, or ours in Away at any SHA -> kept. Away starts one when none runs.
// One answering for another main checkout is never stopped. A pid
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
const { ownsPort, validPid } = require("./port-owner");

const real = (file) => { try { return fs.realpathSync.native(file).toLowerCase(); } catch { return null; } };
const sameFolder = (a, b) => Boolean(a && b) && real(a) !== null && real(a) === real(b);
const oneLine = (text) => String(text).replace(/\s+/g, " ").trim();
const failed = (reason) => ({ action: "failed", line: oneLine(`Dashboard not started: ${reason}`) });
// unscaled ms: a holder's longest hold is stop + start, so a second ensure waits that plus a stop's worth of headroom
const STOP = 10000, START = 90000;
const waits = Object.freeze({ stop: STOP, start: START, lock: STOP + START + STOP });

/** The real launcher: { alive(pid), ping(port) -> { pid, main, sha } | null, stop(pid), start(main, code) -> { pid, port, url } } */
function realLauncher(state, { stop = waits.stop, start = waits.start } = {}) {
  const pidFile = path.join(state, "dashboard.json");
  const waitFor = async (test, ms, why) => { for (const end = Date.now() + ms; Date.now() < end; await pauseAsync(100)) if (test()) return; throw new Error(why); };
  return {
    alive: pidAlive,
    owns: ownsPort,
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

async function decide({ main, state, mode, code, port, launcher }) {
  const record = readJson(path.join(state, "dashboard.json"), null, { warn: () => {} });
  let found = { ...record, port: record?.port }, answer = record?.pid && launcher.alive(record.pid) ? await launcher.ping(record.port) : null;
  let ours = Boolean(answer) && answer.pid === record.pid && sameFolder(answer.main, main);
  if (!ours && port) { // no pid file proves it: an orphan of this checkout may still hold the configured port (#841)
    answer = await launcher.ping(port);
    ours = Boolean(answer?.pid) && launcher.alive(answer.pid) && sameFolder(answer.main, main);
    found = { pid: answer?.pid, port, url: `http://127.0.0.1:${port}` };
  }
  if (ours && (mode === "Away" || answer.sha === code.sha)) return { action: "kept", line: `Dashboard: ${found.url}` };
  if (ours) {
    // the ping answer is self-reported: the pid must own the listening socket (and be a stoppable pid) before it is stopped
    const why = !validPid(found.pid) ? `pid ${found.pid} is not a process this command may stop` : await launcher.owns?.(found.pid, found.port);
    if (why) return failed(`the dashboard answering on port ${found.port} was not stopped: ${why}`);
    await launcher.stop(found.pid);
  }
  const started = await launcher.start(main, code);
  return { action: ours ? "replaced" : "started", line: `Dashboard: ${started.url}` };
}

/** { action: "started" | "replaced" | "kept" | "failed", line }; always one address or failure line */
async function ensureDashboard({ main, state, mode, code, port, launcher = realLauncher(state) }) {
  if (!code?.dir || !code.sha) return failed(code?.problem || code?.skip || "no verified pinned copy");
  try {
    const lock = path.join(state, "dashboard-ensure.lock");
    for (const end = Date.now() + scaled(waits.lock); ;) {
      const got = await tryMachineLock(lock, {});
      if (got.release) {
        try { return await decide({ main, state, mode, code, port, launcher }); } finally { await got.release(); }
      }
      if (Date.now() > end) return failed("another session's start did not finish (dashboard-ensure.lock)");
      if (!got.again) await pauseAsync(100);
    }
  } catch (error) { return failed(error?.message || error); }
}

module.exports = { ensureDashboard, realLauncher, waits };
