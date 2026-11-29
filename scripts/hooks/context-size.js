// The context warning of hook guided-collab (docs/specs/session-checkpoint.md, Flow 1-2): the size of the main thread's
// context from the transcript, and the one line added when it reaches handoff.warnTokens (once per session id until a
// compact: the checkpoint hook clears the mark). Never throws. Tests: test/session-checkpoint-warn.test.js.
const fs = require("node:fs");
const path = require("node:path");

const TAIL = 256 * 1024;

/** The context tokens of the last main-thread assistant entry with usage in the file's last 256 KB; null when none */
function contextSize(file) {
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
      let usage;
      try { const entry = JSON.parse(line); usage = entry.isSidechain === true ? null : entry.message?.usage; } catch { continue; } // a partial last line
      const sum = (usage?.input_tokens || 0) + (usage?.cache_read_input_tokens || 0) + (usage?.cache_creation_input_tokens || 0);
      if (sum > 0) return sum;
    }
    return null;
  } catch { return null; } finally { if (fd !== undefined) fs.closeSync(fd); }
}

/** The warning line for this prompt, or null: size at the limit, no warning yet for this session id since the last compact */
function warningLine(payload, root) {
  try {
    if (!payload?.transcript_path) return null;
    const config = require("../lib/config").loadConfig(root);
    if (!config) return null;
    const size = contextSize(payload.transcript_path);
    if (size === null || size < config.handoff.warnTokens) return null;
    const store = require("../story/store").openStore(root, { config });
    const mark = path.join(store.dir, "context-warned.json");
    const session = String(payload.session_id || "none");
    let warned = {};
    try { warned = JSON.parse(fs.readFileSync(mark, "utf8")); } catch { warned = {}; } // none yet
    if (warned && warned[session]) return null;
    require("../lib/artifacts").writeJson(mark, { [session]: new Date().toISOString() });
    const { isLive, runningAgents } = require("../story/checkpoint");
    const n = Math.round(size / 1000);
    return isLive(store.read(), runningAgents(store.dir))
      ? `Context ${n}k: run /compact now (work is live; a checkpoint is saved first).`
      : `Context ${n}k: save the hand-off (\`trickster story handoff session …\`), then /clear and orchestrate.`;
  } catch { return null; } // never blocks the prompt
}

module.exports = { contextSize, warningLine };
