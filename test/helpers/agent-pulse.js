// Shared by test/journeys/agent-pulse.test.js (#983, docs/specs/agent-pulse.md): a story project whose agents are fed the
// hook inputs Claude Code gives, and the `trickster agents` verb run from its worktree. The git fixture is built once per
// file (projectTemplate, through `template`). Times are minutes before now: a hook run with TRICKSTER_HOOK_NOW set `min`
// minutes back, so the verb (real clock) sees an action that old; no test waits for time to pass.
const fs = require("node:fs");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { ROOT, withoutPlatformNote } = require("./project");
const { intake } = require("./retro-intake");

const CLI = path.join(ROOT, "bin", "trickster.js");
const CARD = "Job card on story #1, branch feature/x. Read it with: trickster story card show 1";
const ago = (min) => new Date(Date.now() - min * 60000).toISOString();

/** A project with story #1; `quiet`: the normal profile's quietMinutes (none: the default). p.agent(id, role, session) is one agent */
function pulse(t, template, quiet) {
  const p = intake(t, { story: false, config: { template } });
  p.ok("add", "Story 1 é", "--kind", "docs");
  // the knob joins the config after the story exists, so a build without it fails in the watch, never in this fixture
  if (quiet !== undefined) for (const dir of [p.main, p.wt]) {
    const file = path.join(dir, "trickster.config.json");
    const config = JSON.parse(fs.readFileSync(file, "utf8"));
    fs.writeFileSync(file, JSON.stringify({ ...config, work: { ...config.work, profiles: { normal: { quietMinutes: quiet } } } }, null, 2));
  }
  const clock = (min) => (min ? { TRICKSTER_HOOK_NOW: String(Date.now() - min * 60000) } : {});
  p.feed = (name, input, min = 0) => { const done = p.hook(name, input, clock(min)); if (done.status !== 0) throw new Error(`${name} ${input.hook_event_name}: exit ${done.status}: ${done.stderr}`); return done; };
  p.file = (name) => { const file = path.join(p.state, name); return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : []; };
  p.listed = () => p.file("agents-active.json");
  p.write = (name, data) => fs.writeFileSync(path.join(p.state, name), JSON.stringify(data));
  /** the main conversation's own tool use of `session` (no agent_id): a background command it starts, or stops */
  p.conv = (session, tool, args, response, min = 0) => p.feed("agents-status", { hook_event_name: "PostToolUse", session_id: session, tool_name: tool, tool_input: args, ...(response ? { tool_response: response } : {}) }, min);
  p.agent = (id, role = "builder", session = "s1", minutes = 20) => {
    const base = { session_id: session, agent_id: id, agent_type: `trickster:${role}` };
    p.feed("agents-status", { hook_event_name: "PreToolUse", session_id: session, tool_name: "Agent", tool_input: { subagent_type: `trickster:${role}`, description: `job ${id}`, prompt: CARD } }, minutes);
    p.feed("agents-status", { ...base, hook_event_name: "SubagentStart" }, minutes);
    const post = (event, tool, args, min, extra) => p.feed("agents-status", { ...base, hook_event_name: event, tool_name: tool, tool_input: args, ...extra }, min);
    return {
      /** a finished tool use `min` minutes ago; `response` (a background command's backgroundTaskId) */
      tool: (tool, args, min = 0, response) => post("PostToolUse", tool, args, min, response ? { tool_response: response } : {}),
      /** a failed tool use (hooks.json PostToolUseFailure) */
      fail: (tool, args, min = 0) => post("PostToolUseFailure", tool, args, min, { error: "exit 1" }),
      /** a shell call just started: the hook that logs every call (fact-guard) sees it, no tool event has followed yet */
      starts: (command) => p.feed("fact-guard", { ...base, hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command } }),
      stop: () => p.feed("agents-status", { ...base, hook_event_name: "SubagentStop", last_assistant_message: "DONE" }),
    };
  };
  const run = (args, options = {}) => [process.execPath, [CLI, "agents", ...args], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, ...p.env, ...options.env } }];
  /** `trickster agents <args>` run to its end: { status, out (lines), err } */
  p.agents = (...args) => { const done = spawnSync(...run(args)); return { status: done.status, out: withoutPlatformNote(done.stdout || "").split(/\r?\n/).filter(Boolean), err: withoutPlatformNote(done.stderr || "") }; };
  /** `trickster agents <args>` started, stopped with the test whatever happens; p.ended resolves { status, out } when it ends on its own */
  p.watching = (t2, ...args) => {
    const child = spawn(...run(args));
    let out = "";
    child.stdout.on("data", (chunk) => { out += chunk; });
    const ended = new Promise((resolve) => child.on("close", (status) => resolve({ status, out: withoutPlatformNote(out) })));
    t2.after(() => { try { child.kill(); } catch { /* already ended */ } });
    return ended;
  };
  return p;
}

module.exports = { pulse, ago, CARD };
