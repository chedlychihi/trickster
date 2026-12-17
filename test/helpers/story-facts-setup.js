// Shared setup of the story-facts-by-tool journeys (#313 part 3, split by topic under the 260-line limit, #884)
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("./project");
const { viaCommand } = require("./verdict-command");
const { storyProject, CLI } = require("./story-mgmt");

const HOOK = path.join(ROOT, "scripts", "hooks", "agents-status.js");

/** A project with story #1 "Cart é"; p.bytes() the facts and list; p.as(agent, …) runs the story command as a subagent */
function setup(t) {
  const p = storyProject(t);
  p.ok("add", "Cart é");
  p.bytes = () => ["stories.json", "facts.jsonl"].map((name) => (fs.existsSync(path.join(p.state, name)) ? fs.readFileSync(path.join(p.state, name), "utf8") : ""));
  p.as = (agent, ...args) => spawnSync(process.execPath, [CLI, "story", ...args], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, TRICKSTER_AGENT: agent } });
  return p;
}

/** The hook as Claude Code runs it: one event on stdin */
const hook = (p, input) => spawnSync(process.execPath, [HOOK], { input: JSON.stringify({ cwd: p.main, ...input }), cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, CLAUDE_PROJECT_DIR: p.main } });
const startAgent = (p, role) => hook(p, { hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: role, prompt: "Job card on story #1, branch feature/a-1-cart. Read it with: trickster story card show 1" } });
const stopAgent = (p, role, report) => hook(p, viaCommand(p, { hook_event_name: "SubagentStop", agent_type: `trickster:${role}`, agent_id: `${role}-1`, last_assistant_message: report })); // #884: a verdict line is the reviewer's command first
const log = (p) => p.item(1).log || [];

const GUARD = path.join(ROOT, "scripts", "hooks", "fact-guard.js");
const guard = (p, command, extra = {}) => spawnSync(process.execPath, [GUARD], { input: JSON.stringify({ cwd: p.main, hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command }, ...extra }), cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, CLAUDE_PROJECT_DIR: p.main } });
const guardEnv = (p, input, env = {}) => spawnSync(process.execPath, [GUARD], { input: JSON.stringify({ cwd: p.main, hook_event_name: "PreToolUse", ...input }), cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, CLAUDE_PROJECT_DIR: p.main, ...env } });
const CALLS = (p) => path.join(p.state, "hook-calls.jsonl");
const calls = (p) => (fs.existsSync(CALLS(p)) ? fs.readFileSync(CALLS(p), "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line)) : []);
const logged = (p, agent, ago = 1000) => fs.appendFileSync(CALLS(p), `${JSON.stringify({ at: new Date(Date.now() - ago).toISOString(), agent, cwd: p.main })}\n`);
const loggedCmd = (p, agent, ago, cmd) => fs.appendFileSync(CALLS(p), `${JSON.stringify({ at: new Date(Date.now() - ago).toISOString(), agent, cwd: p.main, cmd })}\n`);

module.exports = { setup, hook, startAgent, stopAgent, log, GUARD, guard, guardEnv, CALLS, calls, logged, loggedCmd };
