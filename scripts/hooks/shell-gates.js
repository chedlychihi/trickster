#!/usr/bin/env node
// Hook PreToolUse (Bash / PowerShell): the four shell gates in one node start (#410, docs/specs/hook-timeouts.md): git-flags,
// no-python, shell-traps, pr-format, in that order (pr-format last: it reads a file, the others are pure). Four starts under load
// hit the 15 s hook limit, and Claude Code then ran the action unchecked. First refusal wins (exit 2, its message on stderr only);
// a gate that throws leaves one stderr line and the loop goes on (a crash never skips the next gate); a prompting trap's context
// is kept and printed as one JSON object on exit 0. Never prints a permissionDecision: it only refuses or stays silent.
// It starts no other process. Tests: test/hook-timeouts.test.js, test/hook-timeouts-attacks.test.js.
const fs = require("node:fs");

const GATES = [
  { name: "git-flags", check: (input) => require("./git-flags").gate(input) },
  { name: "no-python", check: (input) => require("./no-python").gate(input) },
  { name: "shell-traps", check: (input) => require("./shell-traps").gate(input) },
  { name: "pr-format", check: (input) => require("./pr-format").gate(input) },
];

// the pinned stub's own rule; a stub that cannot load counts every command as a commit (the safe side)
const isGitWrite = (command) => { try { return require("../../hooks/pinned.js").isGitWrite(command); } catch { return true; } };

/** Runs the gates over a parsed input; io.err(text) and io.out(text) write; 2 when a gate refused, or crashed on a commit or push, else 0 */
function runGates(input, gates, io) {
  const contexts = [];
  let crashed = false;
  for (const gate of gates) {
    let result;
    try { result = gate.check(input); } catch (error) { crashed = true; io.err(`trickster shell-gates: ${gate.name} crashed (${String(error.message).replace(/[^\x20-\x7e]/g, "?").slice(0, 200)}); the other gates still ran\n`); continue; }
    if (result?.code === 2) { io.err(result.message || `Blocked by ${gate.name}\n`); io.cause?.(gate.name, result.rule || result.message || `Blocked by ${gate.name}`); return 2; }
    if (result?.context) contexts.push(result.context);
  }
  // a gate that did not finish checked nothing: a commit or a push is refused (like pinned.js's timeout)
  if (crashed && isGitWrite(input?.tool_input?.command)) { io.err("Blocked: no commit, push or merge while a safety gate crashes; try again.\n"); io.cause?.("safety gate", "no commit, push or merge while a safety gate crashes"); return 2; }
  if (contexts.length) io.out(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", additionalContext: contexts.join("\n") } }));
  return 0;
}

function main() {
  let input, text = "";
  try { text = fs.readFileSync(0, "utf8"); input = JSON.parse(text || "{}"); } catch {
    // #824: unreadable input that names a guarded command is refused (the gates could not read it)
    if (!isGitWrite(text)) return 0;
    process.stderr.write("Blocked: the shell-gates hook could not read its input, so a guarded command was not checked. Run the command in your own terminal (outside Claude Code), where this hook does not run.\n");
    return 2;
  }
  return runGates(input, GATES, { err: (text) => process.stderr.write(text), out: (text) => process.stdout.write(text),
    cause: (label, rule) => { try { require("../lib/causes").hookCause(input, `shell-gates/${label}`, rule); } catch { process.stderr.write("cause: could not save the cause record\n"); } } });
}

if (require.main === module) process.exitCode = main();
module.exports = { runGates, GATES };
