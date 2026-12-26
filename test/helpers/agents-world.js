// The project of test/story/agents-per-profile.test.js: stories, settings through `trickster set`, agent starts
// through the hook. An agent's age is made with an old hook clock, never by waiting.
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("./project");
const { pulse } = require("./agent-pulse");

const CLI = path.join(ROOT, "bin", "trickster.js");

/** Stories #1..#n; p.set / p.cli run trickster as the owner; p.start feeds an agent's start (claimed unless claim: false) */
function world(t, tpls, { stories = 1, profile } = {}) {
  const p = pulse(t, tpls);
  for (let n = 2; n <= stories; n += 1) p.ok("add", `Story ${n} é`, "--kind", "docs");
  if (profile) p.git("config", "--local", "trickster.work", profile);
  p.useProfile = (name) => p.git("config", "--local", "trickster.work", name);
  p.cli = (...args) => spawnSync(process.execPath, [CLI, ...args], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, ...p.env, TRICKSTER_AGENT: "" } });
  p.set = (key, value) => { const done = p.cli("set", `work.profiles.${key}`, String(value)); assert.equal(done.status, 0, `set ${key}: ${done.stderr}`); };
  let count = 0;
  p.input = (role, { story = 1, model, effort, line } = {}) => ({ hook_event_name: "PreToolUse", session_id: "s1", tool_name: "Agent",
    tool_input: { subagent_type: `trickster:${role}`, description: `job ${count += 1}`, prompt: `Job card on story #${story}, branch feature/x.${line ? `\n${line}` : ""}`, ...(model ? { model } : {}), ...(effort ? { effort } : {}) } });
  p.start = (role, { min = 0, claim = true, ...options } = {}) => {
    const env = min ? { TRICKSTER_HOOK_NOW: String(Date.now() - min * 60000) } : {};
    const done = p.hook("agents-status", p.input(role, options), env);
    const id = `a${count}`;
    const own = { session_id: "s1", agent_id: id, agent_type: `trickster:${role}` };
    if (done.status === 0 && claim) p.hook("agents-status", { ...own, hook_event_name: "SubagentStart" }, env);
    const event = (hook_event_name, more) => p.feed("agents-status", { ...own, hook_event_name, ...more });
    return { status: done.status, err: done.stderr, said: done.stdout + done.stderr,
      tool: () => event("PostToolUse", { tool_name: "Read", tool_input: { file_path: "a.js" } }), stop: () => event("SubagentStop", { last_assistant_message: "PARTIAL" }) };
  };
  p.passes = (role, options) => { const done = p.start(role, options); assert.equal(done.status, 0, `${role} ${JSON.stringify(options || {})}: ${done.err}`); return done; };
  p.refused = (role, options) => { const done = p.start(role, options); assert.equal(done.status, 2, `${role} ${JSON.stringify(options || {})} must be refused: ${done.said}`); assert.match(done.err, /^Blocked: /m); return done.err; };
  return p;
}

module.exports = { world };
