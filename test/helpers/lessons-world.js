// The temp project the lesson tests (test/story/lessons-causes.test.js) work in: stories, verdict facts, the command's lines.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { storyProject, CLI } = require("./story-mgmt");
const { gitIn, templateSet } = require("./project");
const Facts = require("../../scripts/story/facts");

const tpls = templateSet();
const day = (offset) => new Date(Date.now() + offset * 86400e3).toISOString().slice(0, 10);
const markOf = (cause, date) => `- Search the old name before renaming. (lesson: ${cause}, ${date})\n`;

/** A project with `count` stories (p.ids), finding() a reviewer's CHANGES verdict fact, lessons() the command's lines */
function world(t, count = 2, config = {}) {
  const p = storyProject(t, { template: tpls, ...config });
  p.ids = Array.from({ length: count }, (_, n) => { p.ok("add", `Story number ${n + 1}`, "--kind", "feature"); return p.id(`Story number ${n + 1}`); });
  p.sha = () => gitIn(p.main, "rev-parse", "HEAD").trim();
  p.finding = (story, cause, { sha = p.sha(), at = Date.now() - 60e3, role = "card-reviewer" } = {}) =>
    Facts.appendFact(path.join(p.state, "facts.jsonl"), { story: String(story), kind: "verdict", by: "hook", via: "tool",
      data: { role, verdict: "CHANGES", sha, classes: [].concat(cause) } }, at);
  p.put = (file, text) => { fs.mkdirSync(path.dirname(path.join(p.main, file)), { recursive: true }); fs.writeFileSync(path.join(p.main, file), text); };
  p.commitMain = (file, text) => { p.put(file, text); gitIn(p.main, "add", "-f", file); gitIn(p.main, "commit", "-qm", "a line é"); return p.sha(); };
  p.lessons = (args = [], cwd = p.wt, env = {}) => {
    const done = spawnSync(process.execPath, [CLI, "story", "lessons", ...args], { cwd, env: { ...process.env, ...env }, encoding: "utf8", windowsHide: true, timeout: 60000 });
    assert.equal(done.status, 0, done.stderr);
    return done.stdout.split(/\r?\n/).filter(Boolean);
  };
  p.no = (story, cause) => p.ok("log", String(story), "--kind", "decision", "--source", "owner: no é", `no lesson: ${cause}`);
  return p;
}
const rows = (lines, cause) => lines.filter((line) => line.toLowerCase().includes(cause.toLowerCase()));
const has = (lines, cause, re) => rows(lines, cause).some((line) => re.test(line));
const listed = (lines, cause) => { assert.ok(rows(lines, cause).length, `${cause} is not listed:\n${lines.join("\n")}`); return rows(lines, cause).join("\n"); };
/** the `git grep` calls a GIT_TRACE file holds; it has to hold the run's `ls-files`, else nothing was traced */
const greps = (trace) => {
  const text = fs.readFileSync(trace, "utf8");
  assert.match(text, /git ls-files/);
  return text.split("built-in: git grep ").length - 1;
};
const OPEN = /\bopen\b/, ASK = /\bask\b/, BACK = /came back/;

/** `agent(role)` for a gating project: starts an agent with the start hook */
function agentsOf(p) {
  const claude = path.join(p.dir, "claude é");
  p.env.CLAUDE_CONFIG_DIR = claude;
  const session = path.join(claude, "projects", "a folder é", "s-1");
  let count = 0;
  /** an agent started as Claude Code does, its brief on disk → { told: its own context, base, hook } */
  const agent = (role) => {
    const id = `${role}-n${++count}`;
    fs.rmSync(path.join(p.main, ".trickster", "agents-active.json"), { force: true });
    assert.equal(p.start(role).status, 0);
    const own = path.join(session, "subagents", `agent-${id}.jsonl`);
    fs.mkdirSync(path.dirname(own), { recursive: true });
    fs.writeFileSync(own, `${JSON.stringify({ isSidechain: true, agentId: id, type: "user", message: { role: "user", content: "Job card on story #1, branch feature/x" } })}\n`);
    const base = { session_id: "s-1", agent_id: id, agent_type: `trickster:${role}`, transcript_path: `${session}.jsonl` };
    const hook = (more) => { const run = p.hook({ ...base, ...more }); assert.equal(run.status, 0, run.stderr); return run; };
    const out = hook({ hook_event_name: "SubagentStart" }).stdout.trim();
    return { id, hook, told: out ? String(JSON.parse(out).hookSpecificOutput?.additionalContext || "") : "" };
  };
  return agent;
}

module.exports = { agentsOf, tpls, day, markOf, world, rows, has, listed, greps, OPEN, ASK, BACK };
