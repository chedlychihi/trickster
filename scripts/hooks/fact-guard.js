#!/usr/bin/env node
// Hook PreToolUse (Bash / PowerShell), #313 part 3: a subagent never forces a fact. A command part holding
// `story fact` with `--force` anywhere in it, or `look-ok` (the owner's) as any word after `fact`, typed by a subagent
// is refused (exit 2). Whatever launches the CLI (trickster.exe, a quoted path, node bin/trickster.js, $( ) or
// backticks) reaches the same CLI, which finds --force anywhere, so the hook matches the words, not the launcher.
// Only a leading echo with no $( or backtick is text. A commit message quoting the words is refused too (accepted).
// The hook input carries agent_id only inside a subagent (agents-status.js reads it too); the story command's own
// TRICKSTER_AGENT check is the second layer. Known limit of text matching: a variable (T=story; trickster $T fact …)
// hides the words; agent_id plus TRICKSTER_AGENT are the boundary. No shipped agent sets TRICKSTER_AGENT, so for a
// Claude Code subagent this hook (agent_id) is the only boundary; the env check serves a wrapper that sets it. Tests: test/journeys/story-facts-by-tool.test.js.
const fs = require("node:fs");

const FACT = /\bstory\s+fact\b([^\n]*)/i;

/** The refusal for a command a subagent typed, or null */
function refusal(command) {
  // a line continuation (\ or PowerShell's backtick, then a newline) joins the lines; quotes drop, the shell strips them too
  const joined = String(command || "").replace(/\\\r?\n|`\r?\n/g, " ");
  for (const part of joined.split(/[&;|\n]/).map((one) => one.replace(/["']/g, ""))) {
    const found = FACT.exec(part);
    if (!found || (/^\s*echo\b/.test(part) && !/\$\(|`/.test(part))) continue;
    if (/(^|\s)--force\b/.test(part)) return "a subagent never forces a fact: only the main conversation repairs a record, with story fact … --force";
    if (found[1].split(/[\s&<>|;()`]+/).includes("look-ok")) return "look-ok is the owner's fact: a subagent never records it";
  }
  return null;
}

function main() {
  let input;
  try { input = JSON.parse(fs.readFileSync(0, "utf8") || "{}"); } catch { return 0; }
  if (!input?.agent_id) return 0;
  const why = refusal(input.tool_input?.command);
  if (!why) return 0;
  process.stderr.write(`Blocked: ${why}. Report the wrong fact in your hand-off; the main conversation repairs it.\n`);
  return 2;
}

if (require.main === module) process.exitCode = main();
module.exports = { refusal };
