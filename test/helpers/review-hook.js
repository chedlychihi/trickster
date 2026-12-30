// Reviewers through the agents-status hook as Claude Code runs it (cwd and CLAUDE_PROJECT_DIR the main checkout): a
// start on a job card, then a stop whose report ends in a verdict line (#884: that line is run as `trickster verdict` first, see `viaCommand`); the auto-ship fixture (#228, moved here from
// test/ship/ship-gates.test.js) and the risky route's card (#392, spec risky-approval).
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, gitIn } = require("./project");
const { shipping, read } = require("./ship");
const { command, viaCommand } = require("./verdict-command");

const { smallCard, FIRST_RUN } = require("./card");
const { saveCard } = require("../../scripts/story/cards");
const { openStore } = require("../../scripts/story/store");

/** p.hook(input) runs the hook; p.review(role, { story, branch, verdict, sha }) starts and stops one reviewer → the stop's run */
function reviewing(p) {
  let count = 0;
  const last = {}; // the latest agent of each role
  // #884: the old `verdict: X sha=…` last line of a report is run as `trickster verdict` first (test/helpers/verdict-command.js)
  p.command = (role, agentId, args) => command(p, role, agentId, args);
  p.viaCommand = (input) => viaCommand(p, input);
  p.begun = new Set(); // agents a test started itself run the verdict command themselves: a verdict: line in their report stays text
  p.hook = (raw) => { if (raw.hook_event_name === "SubagentStart") p.begun.add(raw.agent_id); const input = p.begun.has(raw.agent_id) ? raw : p.viaCommand(raw); return spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "agents-status.js")], {
    input: JSON.stringify({ cwd: p.main, ...input }), cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000,
    env: { ...p.env, CLAUDE_PROJECT_DIR: p.main } }); };
  const reported = (role, agentId, verdict, sha) => {
    const stop = p.hook({ hook_event_name: "SubagentStop", agent_type: `trickster:${role}`, agent_id: agentId,
      last_assistant_message: `${verdict}: reviewed é\n${verdict === "CHANGES" ? "src/a.js:1 a problem\n" : ""}Processes left: none\nverdict: ${verdict} sha=${sha}` }); // a CHANGES names a must-fix finding (#438 Fix 9b)
    assert.equal(stop.status, 0, stop.stderr);
    return stop;
  };
  /** the role's latest agent, resumed, reports again */
  p.again = (role, { verdict, sha }) => reported(role, last[role], verdict, sha);
  p.review = (role, { story = 1, branch = "feature/x", verdict, sha, extra = "" }) => {
    const started = p.hook({ hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: `trickster:${role}`,
      prompt: `Job card on story #${story}, branch ${branch}. Read it with: trickster story card show ${story}${extra}` } });
    assert.equal(started.status, 0, started.stderr);
    return reported(role, (last[role] = `${role}-${++count}`), verdict, sha);
  };
  /** the facts of `kind` on story `id` (with or without the clone letter) */
  p.factsOf = (kind, id = 1) => {
    const file = path.join(p.state, "facts.jsonl");
    const all = fs.existsSync(file) ? fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map(JSON.parse) : [];
    return all.filter((one) => one.kind === kind && String(one.story).replace(/^[a-z]-/, "") === String(id));
  };
  return p;
}

/** story `id`'s card (risky: with its ## First real run) on `route`: through `trickster story card save`, a risky one as that
 *  leaves it, written directly: the real door asks a risky card for a spec, which these fixtures do not hold */
function routeOf(p, id, route, cwd = p.main, files = ["A/input.txt"]) {
  const text = smallCard({ files, risk: FIRST_RUN });
  if (route === "risky") {
    saveCard(p.state, id, text);
    openStore(p.main).change((list) => ({ status: 200, list: { ...list, items: list.items.map((one) => (one.id === id ? { ...one, route: { path: "risky", by: "owner" } } : one)) } }));
  } else {
    const card = path.join(p.dir, `card-${id}.md`);
    fs.writeFileSync(card, text);
    const saved = p.run("story", ["card", "save", String(id), card, ...(route ? ["--route", route] : [])], { cwd });
    assert.equal(saved.status, 0, saved.stdout + saved.stderr);
  }
  const item = read(path.join(p.state, "stories.json")).items.find((one) => one.id === id);
  assert.equal(item.route?.path, route || "normal");
}

/** the shipping project with story #1 (a chore) whose builder handed off feature/x; `hook` runs agents-status as Claude Code does */
function approving(t, { handoff = true, template } = {}) {
  const p = reviewing(shipping(t, template ? { template } : {}));
  p.commit("A/input.txt", "two");
  const story = (args) => p.run("story", args, { cwd: p.main });
  assert.equal(story(["add", "A change", "--kind", "chore"]).status, 0);
  if (handoff) {
    const saved = story(["handoff", "write", "1", "--status", "DONE", "--branch", "feature/x", "--worktree", p.wt, "--pr-body", p.body, "--tests", "1/1"]);
    assert.equal(saved.status, 0, saved.stderr);
  }
  let started = 0; // each start is a new agent with its own id, as in Claude Code (#1172: a known id takes no new entry)
  p.approve = () => {
    assert.equal(p.hook({ hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: "trickster:card-reviewer",
      prompt: "Job card on story #1, branch feature/x. Read it with: trickster story card show 1" } }).status, 0);
    return p.hook({ hook_event_name: "SubagentStop", agent_type: "trickster:card-reviewer", agent_id: `r${++started}`, last_assistant_message: `APPROVED: spec and quality\nProcesses left: none\nverdict: APPROVED sha=${gitIn(p.wt, "rev-parse", "HEAD").trim()}` }); // the bare first line approves nothing (#84 Part 0)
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
