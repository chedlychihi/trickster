#!/usr/bin/env node
// Hook PreToolUse (Bash / PowerShell): refuse a command that runs python / python3 / py (a `python -` REPL or heredoc
// stays alive and can't be stopped; skill windows-shell). Only python run as a command counts (start,
// after ; & | ( or a line break, VAR=value in front), not text of a grep, an echo, a path or a commit message.
// Exit 2 = command blocked, the reason on stderr is given to the agent.
const fs = require("node:fs");

// Text that is data, not a command: heredoc bodies, PowerShell here-strings, quoted strings
function withoutText(command) {
  return command
    .replace(/<<-?\s*(['"]?)(\w+)\1[^\n]*\n[\s\S]*?\n\s*\2(?=\s|$)/g, (match) => match.slice(0, match.indexOf("\n")))
    .replace(/@(['"])\s*\n[\s\S]*?\n\1@/g, "@''@")
    .replace(/"(?:[^"\\]|\\.)*"|'[^']*'/g, '""');
}

// A plugin's own script file (ui-ux-pro-max's search.py), alone on the line: it ends by itself
const PLUGIN_SCRIPT = /^\s*python3?\s+(["']?)(?:\$\{CLAUDE_PLUGIN_ROOT\}|[^"'\s]*ui-ux-pro-max)[^"'\s]*\.py\1(?:\s|$)/i;

function runsPython(command) {
  const text = String(command || "");
  if (PLUGIN_SCRIPT.test(text) && !/[;&|\n<]/.test(withoutText(text))) return false;
  return /(?:^|[;&|(\n]|\b(?:then|do|else)\s)\s*(?:[A-Za-z_]\w*=\S*\s+)*(?:\S*[\\/])?(?:python[\d.]*w?|py)(?:\.exe)?(?=\s|$|[;&|)])/i.test(withoutText(String(command || "")));
}

const MESSAGE = [
  "Blocked: python isn't used here (a `python -` REPL or heredoc stays running and can't be stopped).",
  "Use `node -e \"…\"` for a one-liner, or write a .js file and run it with node (skill windows-shell).",
].join("\n");

/** The gate shell-gates runs: { code, message } for a parsed input */
const gate = (input) => (runsPython(input?.tool_input?.command) ? { code: 2, message: MESSAGE } : { code: 0 });

function main() {
  let input;
  try {
    input = JSON.parse(fs.readFileSync(0, "utf8") || "{}");
  } catch {
    return 0;
  }
  const result = gate(input);
  if (result.message) process.stderr.write(result.message);
  return result.code;
}

if (require.main === module) process.exitCode = main();
module.exports = { runsPython, gate };
