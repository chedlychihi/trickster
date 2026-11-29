#!/usr/bin/env node
// Hook PreToolUse (Bash / PowerShell), #313 part 3: a subagent never forces a fact. Two layers (owner 29-11):
// 1. The env layer, the boundary: every command a subagent runs (the input carries agent_id) is rewritten through
//    hookSpecificOutput.updatedInput to run with TRICKSTER_AGENT=<its role> (bash `export …; <cmd>`, PowerShell
//    `$env:…='…'; <cmd>`), so the story CLI refuses its `--force` (story fact, story set), look-ok and the other agent
//    rules. updatedInput replaces the whole tool input, so the other fields are copied; no permissionDecision is
//    returned, the permission flow still decides. Never the main conversation's commands, nor a project without a
//    trickster.config.json. Known limit: an agent that unsets the variable on purpose (the audit shows it: every forced
//    fact stores its agent, and story check lists a forced fact with one).
// 2. The text layer, second: a command part holding `story fact` or `story set` with `--force`, or `look-ok` after
//    `fact`, is refused (exit 2). It matches words, after dropping quotes, escape characters and empty $() / ${…};
//    the launcher is not matched (trickster.exe, a quoted path, node bin/trickster.js). A leading echo is text, unless
//    the part holds a backtick or a parenthesis (a subshell). Known limits: variables (T=story; trickster $T fact …),
//    splatting and command substitution inside a word; the env layer covers them. A commit message quoting the words
//    is refused too (accepted). Tests: test/journeys/story-facts-by-tool.test.js.
const fs = require("node:fs");
const { loadConfig } = require("../lib/config");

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

/** The command run with TRICKSTER_AGENT=<role> (the role is the agent's name, as the story rules compare it) */
function withAgent(command, powershell, role) {
  const name = String(role).replace(/^[\w.-]+:/, "").replace(/[^\w.-]/g, "_") || "agent";
  return powershell ? `$env:TRICKSTER_AGENT='${name}'; ${command}` : `export TRICKSTER_AGENT=${name}; ${command}`;
}

function main() {
  let input;
  try { input = JSON.parse(fs.readFileSync(0, "utf8") || "{}"); } catch { return 0; }
  if (!input?.agent_id) return 0;
  const command = input.tool_input?.command;
  const why = refusal(command);
  if (why) {
    process.stderr.write(`Blocked: ${why}. Report the wrong fact in your hand-off; the main conversation repairs it.\n`);
    return 2;
  }
  if (typeof command !== "string" || !command.trim()) return 0;
  try { if (!loadConfig(process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd())) return 0; } catch { return 0; } // not a trickster project
  const rewritten = withAgent(command, input.tool_name === "PowerShell", input.agent_type || input.agent_id);
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", updatedInput: { ...input.tool_input, command: rewritten } } }));
  return 0;
}

if (require.main === module) process.exitCode = main();
module.exports = { refusal, withAgent };
