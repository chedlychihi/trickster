// The context warning of hook guided-collab (docs/specs/session-checkpoint.md, Flow 1-2): the size of the main thread's
// context from the transcript, and the one line added when it reaches the clone's `trickster.compactAt` or
// handoff.warnPercent of the model's window (once per session id until a compact: the checkpoint hook clears the mark),
// never while Claude Code's autocompact is on (#384). Never throws. Tests: test/session-checkpoint-warn.test.js.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const TAIL = 256 * 1024;
const readJson = (file) => { try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return null; } }; // missing or broken

/** { size, model } of the last main-thread assistant entry with usage in the file's last 256 KB; null when none */
function contextEntry(file) {
  let fd;
  try {
    fd = fs.openSync(file, "r");
    const { size } = fs.fstatSync(fd);
    const length = Math.min(size, TAIL);
    const buffer = Buffer.alloc(length);
    fs.readSync(fd, buffer, 0, length, size - length);
    const lines = buffer.toString("utf8").split("\n");
    if (size > length) lines.shift(); // starts mid-line
    for (const line of lines.reverse()) {
      let message;
      try { const entry = JSON.parse(line); message = entry.isSidechain === true ? null : entry.message; } catch { continue; } // a partial last line
      const usage = message?.usage;
      const sum = (usage?.input_tokens || 0) + (usage?.cache_read_input_tokens || 0) + (usage?.cache_creation_input_tokens || 0);
      if (sum > 0) return { size: sum, model: typeof message.model === "string" ? message.model : null };
    }
    return null;
  } catch { return null; } finally { if (fd !== undefined) fs.closeSync(fd); }
}

const claudeDir = () => process.env.CLAUDE_CONFIG_DIR || null;

/** Claude Code's autocompact: `autoCompactEnabled` of its global .claude.json; a missing file or key reads as on */
const autoCompactOn = () => readJson(path.join(claudeDir() || os.homedir(), ".claude.json"))?.autoCompactEnabled !== false;

/** Claude Code's settings model: ANTHROPIC_MODEL, else `model` of the local, project, then user settings */
function settingsModel(root) {
  if (process.env.ANTHROPIC_MODEL) return process.env.ANTHROPIC_MODEL;
  const user = path.join(claudeDir() || path.join(os.homedir(), ".claude"), "settings.json");
  for (const file of [path.join(root, ".claude", "settings.local.json"), path.join(root, ".claude", "settings.json"), user]) {
    const model = readJson(file)?.model;
    if (typeof model === "string" && model) return model;
  }
  return "";
}

/** The model's window: a 1M-context model ([1m] in the entry's id or the settings model) 1,000,000, any other 200,000 */
const windowOf = (model, root) => (`${model} ${settingsModel(root)}`.includes("[1m]") ? 1000000 : 200000);

/** The warning percent: this clone's `git config trickster.compactAt` (an integer 1-100), else handoff.warnPercent */
function warnPercent(root, config) {
  const at = require("../lib/workflow-mode").gitConfig(root, "trickster.compactAt");
  return /^\d+$/.test(at) && Number(at) >= 1 && Number(at) <= 100 ? Number(at) : config.handoff.warnPercent;
}

/** The warning line for this prompt, or null: size at the limit, no warning yet for this session id since the last compact */
function warningLine(payload, root) {
  try {
    if (!payload?.transcript_path) return null;
    const config = require("../lib/config").loadConfig(root);
    if (!config) return null;
    const entry = contextEntry(payload.transcript_path);
    if (!entry?.model) return null;
    const { size } = entry;
    const window = windowOf(entry.model, root);
    // cheapest first: under 1% of the window no percent can fire (no git spawn); the large .claude.json is read last
    if (size < window / 100 || size < (window * warnPercent(root, config)) / 100 || autoCompactOn()) return null;
    const store = require("../story/store").openStore(root, { config });
    const mark = path.join(store.dir, "context-warned.json");
    const session = String(payload.session_id || "none");
    let warned = {};
    try { warned = JSON.parse(fs.readFileSync(mark, "utf8")); } catch { warned = {}; } // best-effort marker: a lost one only repeats the context hint
    if (warned && warned[session]) return null;
    require("../lib/artifacts").writeJson(mark, { [session]: new Date().toISOString() });
    const { isLive, runningAgents } = require("../story/checkpoint");
    const n = Math.round(size / 1000);
    return isLive(store.read(), runningAgents(store.dir))
      ? `Context ${n}k: run /compact now (work is live; a checkpoint is saved first).`
      : `Context ${n}k: save the hand-off (\`trickster story handoff session …\`), then /clear and orchestrate.`;
  } catch { return null; } // never blocks the prompt
}

module.exports = { contextEntry, warningLine };
