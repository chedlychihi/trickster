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

/** Runs the gates over a parsed input; io.err(text) and io.out(text) write; 2 when a gate refused, else 0 */
function runGates(input, gates, io) {
  const contexts = [];
  for (const gate of gates) {
    let result;
    try { result = gate.check(input); } catch (error) { io.err(`trickster shell-gates: ${gate.name} crashed (${error.message}); the other gates still ran\n`); continue; }
    if (result?.code === 2) { io.err(result.message || `Blocked by ${gate.name}\n`); return 2; }
    if (result?.context) contexts.push(result.context);
  }
  if (contexts.length) io.out(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", additionalContext: contexts.join("\n") } }));
  return 0;
}

function main() {
  let input;
  try { input = JSON.parse(fs.readFileSync(0, "utf8") || "{}"); } catch { return 0; }
  return runGates(input, GATES, { err: (text) => process.stderr.write(text), out: (text) => process.stdout.write(text) });
}

if (require.main === module) process.exitCode = main();
module.exports = { runGates, GATES };
