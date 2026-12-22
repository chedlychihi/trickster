// Shared by test/story/facts-kept.test.js and test/story/facts-kept-rules.test.js (#984): a story project with its own Claude
// config folder, and an agent whose transcript sits where Claude Code puts a subagent's
// (<projects>/<folder>/<session>/subagents/agent-<id>.jsonl, the brief its first user entry).
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("./project");
const { intake } = require("./retro-intake");
const { command } = require("./verdict-command");

const LINE = "fact: tests-written branch=feature/x commit=abc1234 failing=3";
const CARD = (id, branch = "feature/x") => `Job card on story #${id}, branch ${branch}. Read it with: trickster story card show ${id}`;
const SESSION = "session-1";

/** `n` open stories of `kind` (#1, #2, …) */
function world(t, { n = 1, kind = "docs" } = {}) {
  const p = intake(t, { story: false });
  for (let at = 1; at <= n; at += 1) p.ok("add", `Story ${at} é`, "--kind", kind);
  const config = path.join(p.dir, "claude é");
  p.env.CLAUDE_CONFIG_DIR = config;
  const hook = (input) => p.hook("agents-status", input);
  p.head = () => gitIn(p.wt, "rev-parse", "HEAD").trim();
  p.factsOf = (kind_, id) => p.facts().filter((one) => one.kind === kind_ && String(one.story).replace(/^[a-z]-/, "") === String(id));
  p.listed = () => { const file = path.join(p.state, "agents-active.json"); return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : []; };
  p.start = (role, prompt) => hook({ hook_event_name: "PreToolUse", tool_name: "Agent", session_id: SESSION, tool_input: { subagent_type: `trickster:${role}`, prompt } });
  /** an agent `id` of `role`; `root`: the folder its transcripts are under (default Claude's own projects folder) */
  p.agent = (role, id, root = path.join(config, "projects")) => {
    const main = path.join(root, "a folder é", `${SESSION}.jsonl`);
    const own = path.join(root, "a folder é", SESSION, "subagents", `agent-${id}.jsonl`);
    const base = { session_id: SESSION, agent_id: id, agent_type: `trickster:${role}`, transcript_path: main };
    return {
      brief(text) {
        fs.mkdirSync(path.dirname(own), { recursive: true });
        fs.writeFileSync(own, `${JSON.stringify({ isSidechain: true, agentId: id, type: "user", message: { role: "user", content: text } })}\n`);
      },
      begin: () => hook({ ...base, hook_event_name: "SubagentStart" }),
      tool: (name, args) => hook({ ...base, hook_event_name: "PostToolUse", tool_name: name, tool_input: args }),
      stop: (message) => hook({ ...base, hook_event_name: "SubagentStop", agent_transcript_path: own, last_assistant_message: message }),
      verdict: (verdict) => command(p, role, id, [verdict, "--sha", p.head()]),
    };
  };
  /** the main conversation's next tool use: the hook whose context reaches it */
  p.nextUse = (session = SESSION, root = p.main) => p.hook("agents-status", { hook_event_name: "PostToolUse", session_id: session, tool_name: "Read", tool_input: { file_path: "a é" } }, { CLAUDE_PROJECT_DIR: root });
  return p;
}

/** [story, via] of every fact of `kind` */
const written = (p, kind) => p.facts().filter((one) => one.kind === kind).map((one) => [String(one.story).replace(/^[a-z]-/, ""), one.via]);

/** The added context the main conversation gets from a PostToolUse run */
function contextOf(run) {
  assert.notEqual(run.stdout.trim(), "", `nothing told to the main conversation; stderr: ${run.stderr}`);
  const out = JSON.parse(run.stdout).hookSpecificOutput;
  assert.equal(out.hookEventName, "PostToolUse");
  return out.additionalContext;
}

module.exports = { LINE, CARD, world, written, contextOf };
