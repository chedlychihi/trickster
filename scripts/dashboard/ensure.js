// The dashboard brought up at session start without asking (docs/specs/story-management.md, PR split 2c): none running ->
// started detached from the main checkout (it outlives the session); one from another folder or an older version ->
// replaced; one that is current -> kept; never in Away. One chat line with the address. A pid file whose pid is dead, or
// that no dashboard answers for, is stale: it is replaced and its pid is never stopped (Windows reuses pids).
// `trickster dashboard --ensure` runs it (skill orchestrate, session start). Tests: test/story-readers.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { readJson } = require("../lib/artifacts");
const { pidAlive } = require("../lib/parent-watch");

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const real = (file) => { try { return fs.realpathSync.native(file).toLowerCase(); } catch { return null; } };
const sameFolder = (a, b) => Boolean(a && b) && real(a) !== null && real(a) === real(b);

/** The real launcher: { alive(pid), ping(port) -> { pid, main, version } | null, stop(pid), start(main) -> { pid, port, url } } */
function realLauncher(state) {
  const pidFile = path.join(state, "dashboard.json");
  const waitFor = async (test, ms, why) => { for (const end = Date.now() + ms; Date.now() < end; await pause(100)) if (test()) return; throw new Error(why); };
  return {
    alive: pidAlive,
    ping: (port) => require("./launch").ping(port),
    stop: async (pid) => {
      try { process.kill(pid); } catch (error) { if (error.code !== "ESRCH") throw error; }
      await waitFor(() => !pidAlive(pid), 10000, `the running dashboard (pid ${pid}) did not stop`);
    },
    start: async (main) => {
      const child = spawn(process.execPath, [path.join(__dirname, "..", "..", "bin", "trickster.js"), "dashboard"], { cwd: main, detached: true, stdio: "ignore", windowsHide: true });
      child.unref();
      let record;
      await waitFor(() => { record = readJson(pidFile, null, { warn: () => {} }); return record?.pid === child.pid; }, 10000, "the dashboard did not start (trickster dashboard shows why)");
      return { pid: record.pid, port: record.port, url: record.url };
    },
  };
}

/** { action: "started" | "replaced" | "kept" | "skipped" | "failed", line } ; line is one chat line ("" when skipped) */
async function ensureDashboard({ main, state, mode, version, launcher = realLauncher(state) }) {
  if (mode === "Away") return { action: "skipped", line: "" };
  const record = readJson(path.join(state, "dashboard.json"), null, { warn: () => {} });
  const answer = record?.pid && launcher.alive(record.pid) ? await launcher.ping(record.port) : null;
  const ours = Boolean(answer) && answer.pid === record.pid;
  if (ours && sameFolder(answer.main, main) && answer.version === version) return { action: "kept", line: `Dashboard: ${record.url}` };
  try {
    if (ours) await launcher.stop(record.pid);
    const started = await launcher.start(main);
    return { action: ours ? "replaced" : "started", line: `Dashboard: ${started.url}` };
  } catch (error) { return { action: "failed", line: `Dashboard not started: ${error.message}` }; }
}

module.exports = { ensureDashboard };
