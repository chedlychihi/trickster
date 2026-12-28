// #884 (docs/features/reviews-and-building.md): a reviewer records its verdict by running `trickster verdict`; the stop hook reads no `verdict:`
// text line. The tests that used to end a report in `verdict: X sha=<sha> [classes=a;b]` keep their reports: `viaCommand` types that last
// line as the command first (the fact-guard hook logs it under the agent's id, then the real CLI runs; p.verdictRun is its run) and
// hands back the stop's input without the line. `p` is a fixture with `main` (the project) and optionally `env`.
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("./project");

const OLD_LINE = /\r?\nverdict:\s*(APPROVED|CHANGES)\s+sha=([0-9a-f]{7,40})(?:\s+lens=\S+)?(?:\s+classes=(.*?))?\s*$/i;
let count = 0;

const runNode = (p, file, input) => spawnSync(process.execPath, [file, ...(input.args || [])], { input: input.text, cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, ...(p.env || {}), CLAUDE_PROJECT_DIR: p.main } });

/** the call of agent `agentId` of `role` to `trickster verdict <args>`, logged by the fact-guard hook (the CLI has not run yet) */
function logCall(p, role, agentId, args) {
  const logged = runNode(p, path.join(ROOT, "scripts", "hooks", "fact-guard.js"), { text: JSON.stringify({ cwd: p.main, hook_event_name: "PreToolUse", tool_name: "Bash", agent_id: agentId, agent_type: `trickster:${role}`, tool_input: { command: `trickster verdict ${args.map((one) => (/: /.test(one) ? `"${one}"` : one)).join(" ")}` } }) });
  assert.equal(logged.status, 0, logged.stderr);
}

/** `trickster verdict <args>` typed by agent `agentId` of `role`: the guard logs the call, then the CLI runs → the CLI's run */
function command(p, role, agentId, args) {
  logCall(p, role, agentId, args);
  return (p.verdictRun = runNode(p, path.join(ROOT, "bin", "trickster.js"), { args: ["verdict", ...args], text: "" }));
}

/** a SubagentStop input ending in the old verdict line → the command run, then the input without that line (an agent id made when it has none); any other input as it is */
function viaCommand(p, input) {
  const message = input.last_assistant_message;
  const found = input.hook_event_name === "SubagentStop" && /reviewer$/.test(input.agent_type || "") && typeof message === "string" ? OLD_LINE.exec(message.replace(/\s+$/, "")) : null;
  if (!found) return input;
  const fix = /^\s*(?:[-*]\s+)?Design fix:\s*(.+)$/im.exec(message)?.[1]?.trim(); // the report's Design fix line is the command's --design-fix
  const role = input.agent_type.replace(/^[\w.-]+:/, "");
  const agentId = input.agent_id || `${role}-v${++count}`;
  runNode(p, path.join(ROOT, "scripts", "hooks", "agents-status.js"), { text: JSON.stringify({ cwd: p.main, hook_event_name: "SubagentStart", agent_type: input.agent_type, agent_id: agentId }) });
  const lenses = role === "ux-reviewer" ? ["Task", "Look", "Real content", "Better fit"].flatMap((lens) => ["--lens", `${lens}: nothing found: the built screen`]) : []; // #1181: a check of a built screen speaks on every lens
  const type = (said) => command(p, role, agentId, [found[1].toUpperCase(), "--sha", found[2], ...said, ...(found[3] ? ["--classes", found[3]] : []), ...(fix ? ["--design-fix", fix] : [])]);
  // #1228: a draft read judges no built screen and takes no --lens
  if (/judges a built screen/.test(type(lenses).stderr) && lenses.length) type([]);
  return { ...input, agent_id: agentId, last_assistant_message: message.replace(/\s+$/, "").slice(0, found.index) };
}

module.exports = { command, logCall, viaCommand };
