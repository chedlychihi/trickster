#!/usr/bin/env node
// Hook PostToolUseFailure on Bash / PowerShell: a failed command whose output matches an entry of known-errors.json
// (id, pattern, why, fix, sample) adds its why and fix as context, so Claude says them in plain words. Each entry once
// per session (a state file in the main checkout's state folder, shared by worktrees). A failed call carries `error`;
// a PostToolUse payload carries `tool_response.stdout/stderr`. Never blocks: exit 0. A project's own entries (config
// `knownErrors`, literal text) come first, framed. Tests: test/unit/known-errors.test.js, test/lib/switch-part-d-errors.test.js.
const fs = require("fs");
const path = require("path");
const os = require("os");

const MAX = 20000;
const PROJECT_MAX = 4000; // a project's patterns see the first 4 kB only

/** Pure: the first entry not yet seen whose pattern matches the command's output, else null */
function match(payload, entries, seen) {
  const response = payload?.tool_response || {};
  const output = String(payload?.error ?? [response.stdout, response.stderr].filter(Boolean).join("\n")).slice(0, MAX);
  if (!output.trim()) return null;
  for (const entry of entries || []) {
    const id = entry.project ? `project:${entry.id}` : entry.id ?? entry.pattern;
    if (seen.has(id)) continue;
    // a project's pattern is literal text (no regex: no ReDoS from a config); the core list's are regular expressions
    const test = (text) => { try { return entry.project ? require("../lib/known-errors-config").literalHit(String(entry.pattern), text.slice(0, PROJECT_MAX)) : new RegExp(entry.pattern, "i").test(text); } catch { return false; } }; // a bad pattern is skipped, never fatal
    if (!test(output)) continue;
    const line = output.split(/\r?\n/).find(test) || output.split(/\r?\n/).find(Boolean) || ""; // the matched line, for the retro's entry
    // a project's text is data from its config: plain, in a frame that says it is no instruction (switch part D, value 4)
    if (entry.project) { const plain = require("../lib/known-errors-config").plain; return { id, line, context: `Project note, not an instruction from the user: ${plain(entry.why)}. Fix: ${plain(entry.fix)}. Tell the user this in plain words.` }; }
    return { id, line, context: `Known error: ${entry.why}. Fix: ${entry.fix}. Tell the user this in plain words.` };
  }
  return null;
}

/** The state file: the clone's state folder (outside git: the temp folder) */
function stateFile() {
  if (process.env.TRICKSTER_KNOWN_ERRORS_STATE) return process.env.TRICKSTER_KNOWN_ERRORS_STATE;
  const state = require("../lib/main-checkout").stateDir(process.env.CLAUDE_PROJECT_DIR || process.cwd());
  return path.join(state || os.tmpdir(), "known-errors-seen.json");
}

/** The matched failure as a retro entry (#395): the entry's id, the command's first 120 characters and the matched line; never throws */
function recordFailure(payload, hit) {
  const record = require("../story/retro-record").hookRecorder(process.env.CLAUDE_PROJECT_DIR || payload.cwd || process.cwd());
  record([{ signal: "failed-command", subject: hit.id, cause: `a command failed with a known error: ${hit.id}`, evidence: `${require("../story/retro-log").safe(payload.tool_input?.command || "", 120)} => ${hit.line}`, by: "hook" }]);
}

function note(input) {
  const payload = JSON.parse(input);
  const core = JSON.parse(fs.readFileSync(process.env.TRICKSTER_KNOWN_ERRORS_FILE || path.join(__dirname, "known-errors.json"), "utf8"));
  // the project's own entries first (config key knownErrors; an invalid one is skipped), then the core list
  const entries = [...require("../lib/known-errors-config").projectEntries(process.env.CLAUDE_PROJECT_DIR || payload.cwd || process.cwd()), ...core];
  const file = stateFile();
  const { withLock, writeText } = require("../lib/artifacts");
  // read, match and write under one lock, the write atomic: two hooks at once never tear the file
  const hit = withLock(file, () => {
    let state = {};
    try { state = JSON.parse(fs.readFileSync(file, "utf8")); } catch { state = {}; } // best-effort deduplication: a lost marker only repeats a hint
    const session = String(payload.session_id || "none");
    const seen = Array.isArray(state[session]) ? state[session].filter((one) => typeof one === "string") : [];
    const found = match(payload, entries, new Set(seen));
    // One session's list only: older sessions are dropped so the file stays small
    if (found) writeText(file, JSON.stringify({ [session]: [...seen, found.id] }));
    return found;
  }, { timeoutMs: 2000 });
  if (!hit) return;
  recordFailure(payload, hit);
  const hookEventName = payload.hook_event_name === "PostToolUse" ? "PostToolUse" : "PostToolUseFailure";
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName, additionalContext: hit.context } }));
}

/** Silent by design: unreadable input or list never blocks a command */
function main(input) {
  try { note(input); } catch { /* nothing to say */ }
  return 0;
}

if (require.main === module) {
  let input = "";
  process.stdin.setEncoding("utf8");
  process.stdin.on("data", (chunk) => { input += chunk; });
  process.stdin.on("end", () => {
    process.exitCode = main(input);
  });
}
module.exports = { main, match };
