// Reviewers through the agents-status hook as Claude Code runs it (cwd and CLAUDE_PROJECT_DIR the main checkout): a
// start on a job card, then a stop whose report ends in a verdict line (#884: that line is run as `trickster verdict` first, see `viaCommand`); the auto-ship fixture (#228, moved here from
// test/ship-gates.test.js) and the risky route's card (#392, docs/specs/risky-approval.md).
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, gitIn } = require("./project");
const { shipping, read } = require("./ship");

const GUARD = path.join(ROOT, "scripts", "hooks", "fact-guard.js");
const OLD_LINE = /\r?\nverdict:\s*(APPROVED|CHANGES)\s+sha=([0-9a-f]{7,40})(?:\s+lens=\S+)?(?:\s+classes=(.*?))?\s*$/i;
const SECTIONS = ["Problem", "Tests", "Spec values", "Don't touch", "Done", "You'd accept when"];

/** p.hook(input) runs the hook; p.review(role, { story, branch, verdict, sha }) starts and stops one reviewer → the stop's run */
function reviewing(p) {
  let count = 0;
  /** #884: a reviewer runs `trickster verdict` itself. The old tests end a report in `verdict: X sha=<sha> [classes=a;b]`: that last line is
   *  typed as the command (the fact-guard hook logs it under the agent's id, then the CLI runs: p.verdictRun is its run) and the stop carries the report without it */
  p.command = (role, agentId, args) => {
    const logged = spawnSync(process.execPath, [GUARD], { input: JSON.stringify({ cwd: p.main, hook_event_name: "PreToolUse", tool_name: "Bash", agent_id: agentId, agent_type: `trickster:${role}`,
      tool_input: { command: `trickster verdict ${args.join(" ")}` } }), cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...p.env, CLAUDE_PROJECT_DIR: p.main } });
    assert.equal(logged.status, 0, logged.stderr);
    return (p.verdictRun = p.run("verdict", args, { cwd: p.main, env: p.env }));
  };
  p.viaCommand = (input) => {
    const message = input.last_assistant_message;
    const found = input.hook_event_name === "SubagentStop" && /reviewer$/.test(input.agent_type || "") && typeof message === "string" ? OLD_LINE.exec(message.replace(/\s+$/, "")) : null;
    if (!found) return input;
    const role = input.agent_type.replace(/^[\w.-]+:/, "");
    const agentId = input.agent_id || `${role}-${++count}`;
    spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "agents-status.js")], { input: JSON.stringify({ cwd: p.main, hook_event_name: "SubagentStart", agent_type: input.agent_type, agent_id: agentId }), cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...p.env, CLAUDE_PROJECT_DIR: p.main } });
    p.command(role, agentId, [found[1].toUpperCase(), "--sha", found[2], ...(found[3] ? ["--classes", found[3]] : [])]);
    return { ...input, agent_id: agentId, last_assistant_message: message.replace(/\s+$/, "").slice(0, found.index) };
  };
  p.hook = (raw) => { const input = p.viaCommand(raw); return spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "agents-status.js")], {
    input: JSON.stringify({ cwd: p.main, ...input }), cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000,
    env: { ...p.env, CLAUDE_PROJECT_DIR: p.main } }); };
  p.review = (role, { story = 1, branch = "feature/x", verdict, sha }) => {
    const started = p.hook({ hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: `trickster:${role}`,
      prompt: `Job card on story #${story}, branch ${branch}. Read it with: trickster story card show ${story}` } });
    assert.equal(started.status, 0, started.stderr);
    const stop = p.hook({ hook_event_name: "SubagentStop", agent_type: `trickster:${role}`, agent_id: `${role}-${++count}`,
      last_assistant_message: `${verdict}: reviewed é\n${verdict === "CHANGES" ? "src/a.js:1 a problem\n" : ""}Processes left: none\nverdict: ${verdict} sha=${sha}` }); // a CHANGES names a must-fix finding (#438 Fix 9b)
    assert.equal(stop.status, 0, stop.stderr);
    return stop;
  };
  /** the facts of `kind` on story `id` (with or without the clone letter) */
  p.factsOf = (kind, id = 1) => {
    const file = path.join(p.state, "facts.jsonl");
    const all = fs.existsSync(file) ? fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map(JSON.parse) : [];
    return all.filter((one) => one.kind === kind && String(one.story).replace(/^[a-z]-/, "") === String(id));
  };
  return p;
}

/** story `id`'s card saved by the owner on `route` (risky: with its ## First real run) through `trickster story card save` */
function routeOf(p, id, route, cwd = p.main) {
  const card = path.join(p.dir, `card-${id}.md`);
  fs.writeFileSync(card, ["## Files\n- `A/input.txt`\n", "## Build\n- The change\n", ...SECTIONS.map((name) => `## ${name}\n- text for ${name} é\n`),
    "## First real run\n- a stale-branch test: a branch behind its base\n"].join("\n"));
  const saved = p.run("story", ["card", "save", String(id), card, ...(route ? ["--route", route] : [])], { cwd });
  assert.equal(saved.status, 0, saved.stdout + saved.stderr);
  const item = read(path.join(p.state, "stories.json")).items.find((one) => one.id === id);
  assert.equal(item.route?.path, route || "normal");
}

/** the shipping project with story #1 (a chore) whose builder handed off feature/x; `hook` runs agents-status as Claude Code does */
function approving(t, { handoff = true } = {}) {
  const p = reviewing(shipping(t));
  p.commit("A/input.txt", "two");
  const story = (args) => p.run("story", args, { cwd: p.main });
  assert.equal(story(["add", "A change", "--kind", "chore"]).status, 0);
  if (handoff) {
    const saved = story(["handoff", "write", "1", "--status", "DONE", "--branch", "feature/x", "--worktree", p.wt, "--pr-body", p.body, "--tests", "1/1"]);
    assert.equal(saved.status, 0, saved.stderr);
  }
  p.approve = () => {
    assert.equal(p.hook({ hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: "trickster:card-reviewer",
      prompt: "Job card on story #1, branch feature/x. Read it with: trickster story card show 1" } }).status, 0);
    return p.hook({ hook_event_name: "SubagentStop", agent_type: "trickster:card-reviewer", agent_id: "r1", last_assistant_message: `APPROVED: spec and quality\nProcesses left: none\nverdict: APPROVED sha=${gitIn(p.wt, "rev-parse", "HEAD").trim()}` }); // the bare first line approves nothing (#84 Part 0)
  };
  p.item = () => read(path.join(p.state, "stories.json")).items.find((one) => one.id === 1);
  // the detached ship the hook starts: its pid from the ship queue, stopped in cleanup if a failure leaves it running
  const seen = new Set();
  p.watch = () => { const queue = path.join(p.trust, "ship-queue.json"); if (fs.existsSync(queue)) for (const item of read(queue).items) seen.add(item.pid); return true; };
  // the whole tree: a ship's lane workers and their children too (Windows: taskkill /T; POSIX: the detached ship's group)
  const stopTree = (pid) => { if (process.platform === "win32") spawnSync("taskkill", ["/T", "/F", "/PID", String(pid)], { windowsHide: true, timeout: 10000 }); else process.kill(-pid, "SIGKILL"); };
  t.after(() => { for (const pid of seen) { if (pid === process.pid) continue; try { stopTree(pid); } catch { /* already gone */ } } });
  p.story = story;
  p.notes = () => p.item().log.filter((one) => /^auto-ship/i.test(one.text)).map((one) => one.text);
  return p;
}

module.exports = { approving, reviewing, routeOf };
