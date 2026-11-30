// The setup check at session start (docs/specs/switch-part-c.md, Spec values 2). The welcome hook starts a detached
// runner (setup-runner.js) that runs `trickster doctor --setup --json` with its own timeout and writes
// <state>/setup-check.json { top, lines, at }; the hook waits at most its budget and shows the lines itself, else the
// next prompt's hook (guided-collab) shows them once, only in the same checkout. One runner per clone
// (<state>/setup-check.lock). Away starts nothing. The lines go out as systemMessage (the user sees them), never as
// Claude's context. Tests: test/switch-part-c-setup.test.js.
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

/** { lines } within the budget, { background: true } past it, { skipped: true } in Away */
async function startSetupCheck({ root, state, mode, budgetMs = 1000, timeoutMs = 30000, check = defaultCheck() }) {
  if (mode === "Away") return { skipped: true };
  const until = Date.now() + budgetMs;
  const lock = path.join(state, "setup-check.lock");
  const got = await tryMachineLock(lock, {}).catch(() => ({}));
  if (got.release) {
    const job = JSON.stringify({ state, top: root, timeoutMs, check });
    const child = spawn(process.execPath, [path.join(__dirname, "setup-runner.js"), job], { cwd: root, env: backgroundEnv(process.env, { gh: false }), detached: true, stdio: "ignore", windowsHide: true });
    belowNormal(child);
    child.on("error", () => {});
    child.unref();
    // the runner holds the lock from now on (it adds its own start); a runner that never started leaves a dead pid: stale
    if (child.pid) writeJson(lock, { pid: child.pid, startedAt: new Date().toISOString() }); else await got.release();
  }
  for (; Date.now() < until; await pauseAsync(50)) {
    if (fs.existsSync(path.join(state, "setup-check.json"))) {
      const lines = takeSetupLines(state, root);
      if (lines || !fs.existsSync(path.join(state, "setup-check.json"))) return { lines: lines || [] };
    }
  }
  return { background: true };
}

module.exports = { noticeLines, takeSetupLines, startSetupCheck, oneLine };
