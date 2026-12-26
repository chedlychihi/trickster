// The setup check at session start (Spec values 2). The welcome hook starts a detached
// runner (setup-runner.js) that runs `trickster doctor --setup --json` with its own timeout and writes
// <state>/setup-check.json { top, lines, at }; the hook waits at most its budget and shows the lines itself, else the
// next prompt's hook (guided-collab) shows them once, only in the same checkout. One runner per clone
// (<state>/setup-check.lock). Away runs no check, only the dashboard start (#259). The lines go out as systemMessage (the user sees them), never as
// Claude's context. Tests: test/install/switch-part-c-setup.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { tryMachineLock, writeJson, pauseAsync } = require("../lib/artifacts");
const { backgroundEnv, belowNormal } = require("../lib/background");

const MAX_LINE = 300;
const RANGES = [[0x00, 0x1f], [0x7f, 0x9f], [0x2028, 0x2029], [0x202a, 0x202e], [0x2066, 0x2069]];
const UNSAFE = new RegExp(`[${RANGES.map(([from, to]) => `${String.fromCharCode(from)}-${String.fromCharCode(to)}`).join("")}]`, "g");
const oneLine = (text) => {
  const line = String(text).replace(UNSAFE, " ").replace(/ {2,}/g, " ").trim();
  return line.length > MAX_LINE ? `${line.slice(0, MAX_LINE - 1)}…` : line;
};
const real = (file) => { try { return fs.realpathSync.native(file).toLowerCase(); } catch { return null; } };

/** The lines to show: one when a check fails or warns, one per missing tool (its install command, when it has one) */
function noticeLines({ checks = [], tools = [] } = {}) {
  const lines = [];
  const open = checks.filter((one) => one?.level === "fail" || one?.level === "warn");
  if (open.length) lines.push(oneLine(`Setup: ${open.length} to fix: ${open[0].text} (trickster doctor --setup)`));
  for (const tool of tools) if (tool && !tool.installed) lines.push(oneLine(`Missing tool ${tool.name}${tool.install ? `: you run ${tool.install}; trickster never runs it` : ""}`));
  return lines;
}

/** The waiting lines for this checkout, once (the file goes); another checkout's: null and kept */
function takeSetupLines(state, top) {
  const file = path.join(state, "setup-check.json");
  let saved;
  try { saved = JSON.parse(fs.readFileSync(file, "utf8")); } catch { return null; }
  if (!real(top) || real(saved?.top) !== real(top)) return null;
  const claimed = `${file}.${process.pid}.taken`;
  try { fs.renameSync(file, claimed); } catch { return null; } // another session took it first
  try { saved = JSON.parse(fs.readFileSync(claimed, "utf8")); } catch { saved = null; } finally { fs.rmSync(claimed, { force: true }); }
  return Array.isArray(saved?.lines) && saved.lines.length ? saved.lines.map(oneLine) : null;
}

const defaultCheck = () => [process.execPath, path.join(__dirname, "..", "..", "bin", "trickster.js"), "doctor", "--setup", "--json"];

/**
 * The pinned copy's `dashboard --ensure` argv (docs/specs/dashboard-session-start.md, values 1, 4, 5), or null: CI set,
 * the dashboardStart switch off (never printed: nothing shows when it is off), or no verified pinned copy.
 */
function ensureCommand({ root, env = process.env }) {
  if (env.CI || require("../lib/switches").get(root, "dashboardStart").value === "off") return null;
  const dir = require("../../hooks/pinned.js").inspect(root).dir;
  return dir ? [process.execPath, path.join(dir, "bin", "trickster.js"), "dashboard", "--ensure"] : null;
}

/** The process number in a lock file; null when it is gone or unreadable */
function lockPid(file) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")).pid; } catch { return null; }
}

/** { lines } within the budget, { background: true } past it, { skipped: true } in Away (the runner then runs only `ensure`) */
async function runSetupCheck({ root, state, mode, budgetMs = 1000, timeoutMs = 30000, check = defaultCheck(), ensure = ensureCommand({ root }), ensureTimeoutMs = 120000 }) {
  const away = mode === "Away";
  if (away && !ensure) return { skipped: true };
  const until = Date.now() + (away ? 0 : budgetMs);
  const lock = path.join(state, "setup-check.lock");
  const got = await tryMachineLock(lock, {}).catch(() => ({}));
  if (got.release) {
    const job = JSON.stringify({ state, top: root, timeoutMs, check: away ? null : check, ensure, ensureTimeoutMs });
    const child = spawn(process.execPath, [path.join(__dirname, "setup-runner.js"), job], { cwd: root, env: backgroundEnv(process.env, { gh: false }), detached: true, stdio: "ignore", windowsHide: true });
    belowNormal(child);
    child.on("error", () => {});
    child.unref();
    // the runner holds the lock from now on (it adds its own start); a runner that never started leaves a dead pid: stale.
    // Only while the lock is still this hook's: on a busy PC the runner has written it, or is done and removed it, before this line (#926)
    if (!child.pid) await got.release();
    else if (lockPid(lock) === process.pid) writeJson(lock, { pid: child.pid, startedAt: new Date().toISOString() });
  }
  for (; Date.now() < until; await pauseAsync(50)) {
    if (fs.existsSync(path.join(state, "setup-check.json"))) {
      const lines = takeSetupLines(state, root);
      if (lines || !fs.existsSync(path.join(state, "setup-check.json"))) return { lines: lines || [] };
    }
  }
  return away ? { skipped: true } : { background: true };
}

/** Agreed git hooks an install switched off are chained again first, in Away too (#1212); its line joins the check's */
async function startSetupCheck(options) {
  let was = null;
  try { was = require("../lib/git-hooks").chainAgain(options.root); } catch (error) { process.stderr.write(`git hooks not chained again: ${require("../checks/secrets").errorLine(error)}\n`); } // a session start is never blocked
  const result = await runSetupCheck(options);
  if (!was) return result;
  return { ...result, lines: [oneLine(`Git hooks: an install had switched them to ${was}; trickster's run first again, then yours.`), ...(result.lines || [])] };
}

module.exports = { lockPid, noticeLines, takeSetupLines, startSetupCheck, ensureCommand, oneLine };
