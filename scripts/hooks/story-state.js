#!/usr/bin/env node
// Hook PostToolUse (Bash / PowerShell): every change of a story's state is recorded as a fact in the same turn. After
// a command that changes one (a branch made, a PR opened or merged), one reminder line in Claude's context; a command
// that records the fact itself (`trickster story …`), or only reads, gets none. Never blocks.
// Tests: test/story/phase3-stories.test.js.
const fs = require("node:fs");

const CHANGES = [
  [/\bgit\s+worktree\s+add\b/, "a branch made"],
  [/\bgh\s+pr\s+create\b/, "a PR opened"],
  [/\bgh\s+pr\s+merge\b/, "a PR merged"],
];

/** The state change a command makes, as a short label, or null (none, a read, or it records the fact itself) */
function stateChange(command) {
  // Quoted text is data (an echo, a commit message), not a command
  const text = String(command || "").replace(/"(?:[^"\\]|\\.)*"|'[^']*'/g, '""');
  if (/\btrickster(?:\.js)?\s+story\b/.test(text)) return null;
  // Each command of a chain on its own: an echo in front never hides a `&& gh pr merge`
  const commands = text.split(/&&|\|\||[;|\n]/).filter((one) => !/^\s*echo\b/.test(one));
  for (const one of commands) {
    const found = CHANGES.find(([pattern]) => pattern.test(one));
    if (found) return found[1];
  }
  return null;
}

function main(raw) {
  let input;
  try { input = JSON.parse((raw ?? fs.readFileSync(0, "utf8")) || "{}"); } catch { return 0; }
  if (input.tool_name && !/^(Bash|PowerShell)$/.test(input.tool_name)) return 0; // #825: its command names no matcher
  const label = stateChange(input.tool_input?.command);
  if (!label) return 0;
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PostToolUse",
    additionalContext: `State changed (${label}): its facts come from the tools and hooks (trickster ship, trickster merge, the agent-stop hook), never typed: trickster story fact refuses a core kind, and the main conversation repairs one only with --force "<reason>"; the facts move the story's stage, agent and PR.` } }));
  return 0;
}

if (require.main === module) process.exitCode = main();
module.exports = { main, stateChange };
