// Keep or replace only a proven dashboard of this clone. Shared by launch and the session runner; never restart after Away expires.
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { readJson, tryMachineLock, pauseAsync } = require("../lib/artifacts");
const { pidAlive } = require("../lib/parent-watch");
const { scaled } = require("../lib/load-factor");
const { backgroundEnv } = require("../lib/background");
const { ownsPort, provenOurs } = require("./port-owner");
const { readKey } = require("./key");
const { lookupPorts, firstFound } = require("./ports");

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
    ping: (port) => require("./launch").ping(port, 1500, readKey(state)), // the key goes only to a port that proves it holds it (#900)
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
  const look = async (pid, at, found) => { const answer = await launcher.ping(at); return { ...provenOurs(answer, { pid, port: at, main, same: sameFolder, owns: launcher.owns }), found, answer }; };
  // the one lookup (ports.js, Spec value 7): the record's port, the derived ports, legacy 7777; an orphan of this checkout may hold any (#841)
  const lookup = lookupPorts({ config: { dashboard: { port } }, record: record?.pid && launcher.alive(record.pid) ? record : null, root: main });
  const proof = await firstFound(lookup.ports, async (at) => {
    const answer = await launcher.ping(at);
    if (!answer?.pid || !launcher.alive(answer.pid) || (answer.proven === false && !lookup.loose.has(at))) return null; // on a guessed port only a proven answer counts
    const one = await look(answer.pid, at, { pid: answer.pid, port: at, url: `http://127.0.0.1:${at}` });
    return one.ours ? one : null;
  }) || { ours: false };
  const { ours, found } = proof;
  if (ours && (mode === "Away" || proof.answer.sha === code.sha)) return { action: "kept", line: `Dashboard: ${found.url}` };
  if (ours) {
    // the ping answer is self-reported: only a valid pid that owns the listening socket is stopped (port-owner.js)
    const why = await proof.stopWhy();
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
