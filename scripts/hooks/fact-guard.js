#!/usr/bin/env node
// Hook PreToolUse (Bash / PowerShell), #313 part 3: a subagent never forces a fact. Two layers (owner 29-11):
// 1. The call log, the boundary: every Bash and PowerShell call of a trickster project is appended to
//    <state>/hook-calls.jsonl with its agent (agent_type, else agent_id; null for the main conversation), the last 200
//    kept (scripts/story/call-log.js). The story CLI asks who called it, the latest logged call at or before its start,
//    and refuses `story fact … --force`, `story fact … look-ok` and `story set … --force` for an agent. Nothing is
//    rewritten: a rewritten command (`export TRICKSTER_AGENT=…; <cmd>`) broke the user's allow rules (live test).
//    Known limit: two calls at once, the later line wins, so the race errs toward refusing the main conversation.
// 2. The text layer, second: a command part holding `story fact` or `story set` with `--force`, or `look-ok` after
//    `fact`, typed by a subagent (the input carries agent_id) is refused (exit 2). It matches words, after dropping
//    quotes, escape characters and empty $() / ${…}; the launcher is not matched (trickster.exe, a quoted path, node
//    bin/trickster.js). A leading echo is text, unless the part holds a backtick or a parenthesis (a subshell). Known
//    limits: variables (T=story; trickster $T fact …), splatting and command substitution inside a word; the call log
//    covers them. A commit message quoting the words is refused too (accepted).
// Anything else passes and a failure never blocks. Tests: test/journeys/story-facts-by-tool.test.js.
const fs = require("node:fs");
const { loadConfig } = require("../lib/config");
const { stateDir } = require("../lib/main-checkout");
const { logCall } = require("../story/call-log");

const FACT = /\bstory\s+(fact|set)\b([^\n]*)/i;

/** The refusal for a command a subagent typed, or null */
function refusal(command) {
  // a line continuation (\ or PowerShell's backtick, then a newline) joins the lines; CR separates statements in PowerShell
  const joined = String(command || "").replace(/\\\r?\n|`\r?\n/g, " ");
  for (const raw of joined.split(/[&;|\r\n]/)) {
    const part = raw.replace(/["']/g, "").replace(/\$\(\)|\$\{[^}]*\}/g, "").replace(/\\|`/g, "");
    const found = FACT.exec(part);
    if (!found || (/^\s*echo\b/.test(raw) && !/[`(]/.test(raw))) continue;
    if (/(^|\s)--force\b/.test(part)) return "a subagent never forces: only the main conversation repairs a record, with story fact|set … --force";
    if (found[1].toLowerCase() === "fact" && found[2].split(/[\s&<>|;()]+/).includes("look-ok")) return "look-ok is the owner's fact: a subagent never records it";
  }
  return null;
}

/** The call appended to the project's log (never in a project without trickster.config.json); never throws */
function record(input) {
  try {
    const root = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
    const config = loadConfig(root);
    if (!config) return;
    const dir = stateDir(root, { config });
    const agent = input.agent_id ? String(input.agent_type || input.agent_id).replace(/^[\w.-]+:/, "") : null;
    if (dir) logCall(dir, { agent, cwd: input.cwd || root });
  } catch { /* a bad config or no git checkout: nothing to log */ }
}

function main() {
  let input;
  try { input = JSON.parse(fs.readFileSync(0, "utf8") || "{}"); } catch { return 0; }
  if (!input || typeof input !== "object") return 0;
  record(input);
  if (!input.agent_id) return 0;
  const why = refusal(input.tool_input?.command);
  if (!why) return 0;
  process.stderr.write(`Blocked: ${why}. Report the wrong fact in your hand-off; the main conversation repairs it.\n`);
  return 2;
}

if (require.main === module) process.exitCode = main();
module.exports = { refusal };
