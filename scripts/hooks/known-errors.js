#!/usr/bin/env node
// Hook PostToolUseFailure on Bash / PowerShell: a failed command whose output matches an entry of known-errors.json
// (id, pattern, why, fix, sample) adds its why and fix as context, so Claude says them in plain words. Each entry once
// per session (a state file in the main checkout's state folder, shared by worktrees). A failed call carries `error`;
// a PostToolUse payload carries `tool_response.stdout/stderr`. Never blocks: exit 0. A project's own entries come as an
// extension later (phase 6 registry). Tests: test/tools/known-errors.test.js.
const fs = require("fs");
const path = require("path");
const os = require("os");

const MAX = 20000;

/** Pure: the first entry not yet seen whose pattern matches the command's output, else null */
function match(payload, entries, seen) {
  const response = payload?.tool_response || {};
  const output = String(payload?.error ?? [response.stdout, response.stderr].filter(Boolean).join("\n")).slice(0, MAX);
  if (!output.trim()) return null;
  for (const entry of entries || []) {
    const id = entry.id ?? entry.pattern;
    if (seen.has(id)) continue;
    let hit = false;
    try { hit = new RegExp(entry.pattern, "i").test(output); } catch { hit = false; } // a bad pattern is skipped, never fatal
    if (hit) return { id, context: `Known error: ${entry.why}. Fix: ${entry.fix}. Tell the user this in plain words.` };
  }
  return null;
}

/** The state file: the clone's state folder (outside git: the temp folder) */
function stateFile() {
  if (process.env.TRICKSTER_KNOWN_ERRORS_STATE) return process.env.TRICKSTER_KNOWN_ERRORS_STATE;
  const state = require("../lib/main-checkout").stateDir(process.env.CLAUDE_PROJECT_DIR || process.cwd());
  return path.join(state || os.tmpdir(), "known-errors-seen.json");
}

function main(input) {
  const payload = JSON.parse(input);
  const entries = JSON.parse(fs.readFileSync(process.env.TRICKSTER_KNOWN_ERRORS_FILE || path.join(__dirname, "known-errors.json"), "utf8"));
  const file = stateFile();
  let state = {};
  try { state = JSON.parse(fs.readFileSync(file, "utf8")); } catch { state = {}; } // no state yet: nothing seen
  const session = String(payload.session_id || "none");
  const hit = match(payload, entries, new Set(state[session] || []));
  if (!hit) return;
  // One session's list only: older sessions are dropped so the file stays small
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ [session]: [...(state[session] || []), hit.id] }));
  const hookEventName = payload.hook_event_name === "PostToolUse" ? "PostToolUse" : "PostToolUseFailure";
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName, additionalContext: hit.context } }));
}

if (require.main === module) {
  let input = "";
  process.stdin.setEncoding("utf8");
  process.stdin.on("data", (chunk) => { input += chunk; });
  process.stdin.on("end", () => {
    try { main(input); } catch { /* silent by design: unreadable input or list never blocks a command */ }
    process.exit(0);
  });
}
module.exports = { match };
