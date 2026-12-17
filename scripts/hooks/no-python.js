#!/usr/bin/env node
// Hook PreToolUse (Bash / PowerShell): refuse the python / python3 / py forms that stay running or hide a script in the
// command: a REPL (no module and no script, `-i`, `-m code|pdb|asyncio`), a program from stdin, a heredoc and `-c`.
// A module, a script file and a version question pass (#761; skill windows-shell). Only python run as a command counts,
// not text of a grep, an echo, a path or a commit message: the words come from shell-traps' parser.
// Exit 2 = command blocked, the reason on stderr is given to the agent.
const fs = require("node:fs");
const { parse, head } = require("./shell-traps");

const PROMPT_MODULES = new Set(["code", "pdb", "asyncio"]);
const EXITS = /^(?:--version|--help(?:-\w+)?|--list(?:-paths)?|-0p?)$/;

/** Whether python's own arguments, up to the module or script, start something refused */
function refusedArgs(args) {
  for (let i = 0; i < args.length; i += 1) {
    const { text, redirect } = args[i];
    if (text.startsWith("#")) break; // a comment
    if (redirect || text === "<") { i += 1; continue; } // the next word is its file
    if (text.startsWith("<")) continue;
    if (EXITS.test(text)) return false;
    if (/^-(?:\d|V:)/.test(text)) continue; // the py launcher's version choice
    if (text === "--check-hash-based-pycs") { i += 1; continue; }
    if (text === "-") return true;
    if (!text.startsWith("-")) return false; // a script file
    for (let at = 1; at < text.length; at += 1) {
      const flag = text[at];
      if (flag === "c" || flag === "i") return true;
      if (flag === "V" || flag === "h" || flag === "?") return false;
      if (flag === "m") return PROMPT_MODULES.has(text.slice(at + 1) || args[i + 1]?.text);
      if (flag === "W" || flag === "X") { if (at === text.length - 1) i += 1; break; }
    }
  }
  return true; // nothing to run: a REPL
}

function runsPython(command, { powershell = false } = {}) {
  return parse(command, { redirects: true, powershell }).some((item) => {
    const { name, args } = head(item);
    if (!/^(?:python[\d.]*w?|py)$/.test(name)) return false;
    return item.heredoc || args.some((arg) => arg.text === "<<<") || refusedArgs(args);
  });
}

const MESSAGE = [
  "Blocked: this python form stays running or hides its script (a REPL, stdin, a heredoc, `-c`, `-m code|pdb|asyncio`).",
  "Run a module (`python -m pytest`) or a script file (`python x.py`); for a one-liner use `node -e \"…\"` (skill windows-shell).",
].join("\n");

/** The gate shell-gates runs: { code, message } for a parsed input */
const gate = (input) => (runsPython(input?.tool_input?.command, { powershell: input?.tool_name === "PowerShell" }) ? { code: 2, message: MESSAGE } : { code: 0 });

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
