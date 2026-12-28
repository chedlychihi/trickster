// #1198 (docs/features/reviews-and-building.md): a project's own agent, for the merge and story tests. The merge gate's fixture
// (helpers/merge-gate.js) with the reviewers' hooks (helpers/review-hook.js); `place` puts the agent's file and its
// config entry on the base; the agent is started, stopped and records its verdict through the real hooks and CLI.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, gitIn } = require("./project");
const { gating } = require("./merge-gate");
const { reviewing } = require("./review-hook");
const { put, read } = require("./ship");
const Status = require("../../scripts/ship/status");

const NAME = "command-tester";
const FILE = `.claude/agents/${NAME}.md`;
const ENTRY = { kind: "agent", name: NAME, files: ["A/**"], result: "stop" };

/** an own agent file in trickster's form; `head` replaces or adds head lines */
const agentFile = (head = {}) => {
  const all = { name: NAME, description: "Use when a build changes the bot's commands", tools: "Read, Grep, Bash", model: "sonnet", effort: "medium", ...head };
  return `---\n${Object.entries(all).filter(([, value]) => value !== null).map(([key, value]) => `${key}: ${value}`).join("\n")}\n---\n` +
    "Read rule `agent-traps` first.\n\n## Input\nThe job card.\n\n## Steps\n1. Run each command.\n\n## Limits\nChange no file.\n\n## Report\nRule `agent-reports`.\n";
};

/** story #1 on feature/x, not yet with any own agent */
function world(t) {
  const p = reviewing(gating(t));
  const added = p.run("story", ["add", "A change", "--kind", "chore", "--branch", "feature/x"], { cwd: p.main });
  assert.equal(added.status, 0, added.stderr);
  p.head = () => gitIn(p.wt, "rev-parse", "HEAD").trim();
  /** the base's config gets `entries` (and `files`), pushed; feature/x (no commit of its own yet) is moved onto it */
  p.place = (entries = [ENTRY], files = { [FILE]: agentFile() }) => {
    const file = path.join(p.main, "trickster.config.json");
    put(p.main, "trickster.config.json", JSON.stringify({ ...JSON.parse(fs.readFileSync(file, "utf8")), extensions: entries }, null, 2));
    for (const [name, text] of Object.entries(files)) put(p.main, name, text);
    p.git("add", "-A"); p.git("commit", "-qm", "base: own agent"); p.git("push", "-q", "origin", "main");
    gitIn(p.wt, "merge", "-q", "--ff-only", "main");
  };
  p.fact = (kind, data = {}, by = "hook") => fs.appendFileSync(path.join(p.state, "facts.jsonl"), `${JSON.stringify({ ts: new Date().toISOString(), story: 1, kind, by, data })}\n`);
  p.coreSays = (role = "card-reviewer", sha = p.head()) => p.fact("verdict", { role, verdict: "APPROVED", sha });
  /** a commit of `file` on feature/x, published as PR #1, built, approved by the core `roles` → its sha */
  p.change = (file = "A/input.txt", { built = true, roles = ["card-reviewer"], text = `changed ${Math.random()}` } = {}) => {
    p.commit(file, text);
    const sha = p.publish();
    if (built) p.fact("built", { branch: "feature/x", commit: sha });
    for (const role of roles) p.coreSays(role, sha);
    return sha;
  };
  /** the own agent's start through the hooks, as Claude Code runs it (no plugin prefix) → the start's run */
  p.startOwn = (agentId, name = NAME) => {
    const run = p.hook({ hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: name, prompt: "Job card on story #1, branch feature/x." } });
    if (run.status === 0) p.hook({ hook_event_name: "SubagentStart", agent_type: name, agent_id: agentId });
    return run;
  };
  /** the agent's `trickster verdict …` call logged by the fact-guard hook (the CLI has not run yet) → the CLI's arguments */
  p.logOwn = (agentId, value, sha = p.head(), name = NAME) => {
    const args = [value, "--sha", sha];
    const logged = spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "fact-guard.js")], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000,
      env: { ...p.env, CLAUDE_PROJECT_DIR: p.main }, input: JSON.stringify({ cwd: p.main, hook_event_name: "PreToolUse", tool_name: "Bash", agent_id: agentId, agent_type: name,
        tool_input: { command: `trickster verdict ${args.join(" ")}` } }) });
    assert.equal(logged.status, 0, logged.stderr);
    return args;
  };
  let count = 0;
  /** one whole run of an agent: start, verdict command, stop (a CHANGES names a finding) → the verdict command's run */
  p.own = (value = "APPROVED", { sha = p.head(), name = NAME } = {}) => {
    const id = `${name.replace(/\W/g, "-")}-${++count}`;
    p.startOwn(id, name);
    const done = p.run("verdict", p.logOwn(id, value, sha, name), { cwd: p.main });
    p.hook({ hook_event_name: "SubagentStop", agent_type: name, agent_id: id, last_assistant_message: `${value}: looked é\n${value === "CHANGES" ? `A/input.txt:1 problem ${count}\n` : ""}Processes left: none` });
    return done;
  };
  /** `own`, asserted to have been recorded */
  p.ownSays = (value = "APPROVED", options) => { const done = p.own(value, options); assert.equal(done.status, 0, p.say(done)); };
  p.green = (sha = p.head()) => Status.save({ trust: p.trust, config: p.config }, sha, p.config.lanes);
  p.state1 = () => read(p.file)[0].state;
  p.approved = () => p.factsOf("approved");
  p.verdictsBy = (name = NAME) => p.factsOf("verdict").filter((one) => String(one.data.role).endsWith(name) && one.by !== "test");
  /** the merge is refused because `name` has no APPROVED at `sha` */
  p.refusedFor = (run, sha, name = NAME) => {
    assert.notEqual(run.status, 0, p.say(run));
    assert.match(p.say(run), new RegExp(`PR #1: #1 needs ${name}'s APPROVED at ${sha.slice(0, 7)}: start it with trickster next 1`));
    assert.equal(p.state1(), "OPEN");
  };
  p.mergedOk = (run) => { assert.equal(run.status, 0, p.say(run)); assert.equal(p.state1(), "MERGED"); };
  p.next = () => { const run = p.run("next", ["1"], { cwd: p.main }); assert.equal(run.status, 0, p.say(run)); return run.stdout; };
  return p;
}

module.exports = { world, agentFile, NAME, FILE, ENTRY };
