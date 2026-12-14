// The dashboard follows the pin itself (docs/specs/switch-part-c.md, Spec values 4): it runs from the SHA-checked
// pinned copy and, when the pin moves to another verified copy, starts that copy's dashboard with --restart (which
// stops this one and takes its place; its watcher follows). Once per new SHA, never into a copy that fails its check,
// never in Away (--restart refuses it); a copy failing its check is tried once more. No HTTP route restarts it.
// Tests: test/switch-part-c-start.test.js, test/switch-part-c-background.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");

const OWN_CODE = path.join(__dirname, "..", "..");
const real = (file) => { try { return fs.realpathSync.native(file).toLowerCase(); } catch { return null; } };

/** "restart" when the pinned copy is verified, holds another SHA than the running one and was not tried yet; else null */
function restartPlan({ running, pinned, tried }) {
  if (!pinned?.dir || !pinned.sha || pinned.problem || pinned.sha === running || tried.has(pinned.sha)) return null;
  return "restart";
}

/** The pin's record and folder in this clone: { pin, state, saved } (no hashing) or null */
function pinOf(main) {
  const { stateDir } = require("../lib/main-checkout");
  const state = stateDir(main);
  const raw = require("../lib/config").loadConfig(main);
  const pin = require("../../hooks/pinned").cloneVersion(raw, state);
  if (!pin) return null;
  let saved = null;
  try { saved = JSON.parse(fs.readFileSync(path.join(state, "pkg", `v${pin}.json`), "utf8")).sha256; } catch { /* no record: the check names it */ }
  return { pin, state, saved };
}

/** The pinned copy of the clone at `main`, SHA-checked: { dir, sha } or { problem } (the plugin's own version aside) */
function pinnedCode(main) {
  try {
    const found = pinOf(main);
    return found ? require("../../hooks/pinned").verifyCopy(found.state, found.pin) : { problem: "no trickster version pin" };
  } catch (error) { return { problem: error.message }; }
}

/** The SHA this dashboard started on: the pinned copy's, when it runs from that very copy; else null */
function runningSha(main) {
  const code = pinnedCode(main);
  return code.sha && real(code.dir) === real(OWN_CODE) ? code.sha : null;
}

/** Checks the pin every `everyMs` (a cheap read; the copy is hashed only when its saved SHA changed) */
// A copy failing its check (an update still writing it) is checked once more at a later tick, then given up (F6)
function watchPin({ main, running, everyMs = 60000, start = startCopy, read = pinOf, check = pinnedCode }) {
  const tried = new Set();
  const failed = new Map();
  const starts = new Map(); // starts per SHA: a child that exits non-zero (the port was still held) is tried again, 3 at most (#841)
  const timer = setInterval(() => {
    try {
      const found = read(main);
      if (!found?.saved || found.saved === running || tried.has(found.saved) || (failed.get(found.saved) || 0) >= 2) return;
      const pinned = check(main);
      if (pinned.problem) { failed.set(found.saved, (failed.get(found.saved) || 0) + 1); return; }
      if (restartPlan({ running, pinned, tried }) !== "restart") { tried.add(found.saved); return; }
      tried.add(pinned.sha);
      starts.set(pinned.sha, (starts.get(pinned.sha) || 0) + 1);
      Promise.resolve(start(main, pinned)).then((status) => { if (status && starts.get(pinned.sha) < 3) tried.delete(pinned.sha); }, () => {});
    } catch { /* the next check tries again */ }
  }, everyMs);
  timer.unref();
  return timer;
}

/** the restart child's exit status as a promise (a dashboard that runs on ends only with its own stop) */
function startCopy(main, pinned) {
  const child = spawn(process.execPath, [path.join(pinned.dir, "bin", "trickster.js"), "dashboard", "--restart", "--watcher"], { cwd: main, env: require("../lib/background").backgroundEnv(), detached: true, stdio: "ignore", windowsHide: true });
  const done = new Promise((resolve) => { child.on("error", () => resolve(1)); child.on("exit", (status) => resolve(status ?? 1)); });
  require("../lib/background").atNormal(child);
  child.unref();
  return done;
}

module.exports = { restartPlan, pinnedCode, runningSha, watchPin };
