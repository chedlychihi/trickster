// docs/specs/story-list-line.md value 6 (#1191; before it plan-upkeep.md part B, #1006): a builder, test-writer or codex start
// for a story below the line is refused with `story move <id> above --why`; a ship-blocker, the hotfix kind and a fix round of a
// story whose PR is open start anyway; no line: the check is off; only the main conversation moves a story or the line.
// Every start goes through the real agents-status hook in a throwaway project (spaces and non-ASCII letters in its path).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { intake } = require("../helpers/retro-intake");
const { CLI } = require("../helpers/story-mgmt");
const { logCall } = require("../../scripts/story/call-log");
const { CARD: JOB_CARD, fixture: codexFixture } = require("../helpers/codex");
const { openStore } = require("../../scripts/story/store");
const { saveCard } = require("../../scripts/story/cards");
const FACT_GUARD = path.join(path.resolve(__dirname, "..", ".."), "scripts", "hooks", "fact-guard.js");

const STARTS = ["builder", "test-writer", "codex"];
const CARD = (id) => `Job card on story #${id}, branch feature/x. Read it with: trickster story card show ${id}`;
const HOTFIX = { kind: "kind", name: "hotfix", like: "chore" }; // like chore: no spec gate (a fix needs an agreed spec on its branch); the line check is what is tested

/** a project with open docs stories #1 (above the line) and #2, #3 (below it) */
function world(t, { line = true, config = {} } = {}) {
  const p = intake(t, { story: false, config });
  for (let at = 1; at <= 3; at += 1) p.ok("add", `Story ${at} é`, "--kind", "docs");
  if (line) p.ok("line", "after", "1");
  p.as = (agent, ...args) => spawnSync(process.execPath, [CLI, "story", ...args], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, ...p.env, TRICKSTER_AGENT: agent } });
  return p;
}
const start = (p, role, prompt) => p.hook("agents-status", { hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: role, description: `job of ${role} é`, prompt } });
const startedOn = (p, role) => p.facts().filter((one) => one.kind === "agent-started" && one.data?.role === role).map((one) => String(one.story).replace(/^[a-z]-/, ""));
/** the ids above the line, in their order */
const planned = (p) => { const list = p.list(); return list.items.filter((one) => one.order < list.line.order).sort((a, b) => a.order - b.order).map((one) => one.id); };
const logOf = (p, id) => p.list().items.find((one) => one.id === id).log.map((entry) => entry.text).join("\n");
/** a saved job card for #id, so `story card brief` passes its own refusals */
const carded = (p, id) => saveCard(openStore(p.main).dir, id, JOB_CARD.replace("`value.js`", `\`docs/x${id}.md\``), { for: "either" });
/** the start of `role` on #id must pass (exit 0, an agent-started fact) */
const passes = (p, role, id, what) => {
  const done = start(p, role, CARD(id));
  assert.equal(done.status, 0, `${what}: ${role}: ${done.stderr}`);
  assert.ok(startedOn(p, role).includes(String(id)), `${what}: ${role}: agent-started on #${id}`);
};
/** the start of `role` on #id must be refused naming `move <id> above --why`, with no agent-started fact */
const refuses = (p, role, id) => {
  const done = start(p, role, CARD(id));
  assert.equal(done.status, 2, `${role}: ${done.stderr}`);
  assert.match(done.stderr, new RegExp(`#${id} is below the line: trickster story move ${id} above --why`), role);
  assert.deepEqual(startedOn(p, role).filter((one) => one === String(id)), [], `${role}: no agent-started fact`);
};

test("refuses a builder, test-writer or codex start for a story below the line, naming `move above`; a story above it starts", { timeout: 180000 }, (t) => {
  const p = world(t);
  for (const role of STARTS) {
    passes(p, role, 1, "above the line");
    refuses(p, role, 2);
  }
});

test("never holds a review, a spec or a critic start for a story below the line", { timeout: 180000 }, (t) => {
  const p = world(t);
  refuses(p, "builder", 2); // the control: a build start for #2 is held
  for (const role of ["card-reviewer", "security-reviewer", "spec-reviewer"]) passes(p, role, 2, "not a build start");
});

test("move above puts one story above the line, keeps the reason, and its builder then starts; a second move keeps it once", { timeout: 180000 }, (t) => {
  const p = world(t);
  refuses(p, "builder", 2);
  p.ok("move", "2", "above", "--why", "owner chose it mid-session é");
  assert.deepEqual(planned(p), [1, 2]);
  assert.equal(p.list().items.find((one) => one.id === 2).joined?.why, "owner chose it mid-session é");
  passes(p, "builder", 2, "after move above");
  p.ok("move", "2", "above", "--why", "again");
  assert.deepEqual(planned(p), [1, 2]);
});

test("move above refuses a missing --why, an unknown story and no line, and writes nothing", { timeout: 180000 }, (t) => {
  const p = world(t);
  assert.match(p.run("move", "2", "above").stderr, /--why/);
  assert.match(p.run("move", "99", "above", "--why", "x").stderr, /#99/);
  assert.deepEqual(planned(p), [1]);
  const none = world(t, { line: false });
  assert.match(none.run("move", "2", "above", "--why", "x").stderr, /No line is set/);
});

test("an agent cannot move a story above the line or move the line: refused for a subagent, the plan unchanged", { timeout: 180000 }, (t) => {
  const p = world(t);
  for (const args of [["move", "2", "above", "--why", "sneaking in"], ["move", "2", "first"], ["line", "after", "2"], ["line", "none"]]) {
    const done = p.as("builder", ...args);
    assert.equal(done.status, 1, args.join(" "));
    assert.match(done.stderr, /only the main conversation/);
  }
  assert.deepEqual(planned(p), [1]);
  refuses(p, "builder", 2);
});

test("never holds a ship-blocker story below the line", { timeout: 180000 }, (t) => {
  const p = world(t);
  refuses(p, "builder", 2);
  p.ok("set", "2", "--tag", "ship-blocker");
  for (const role of STARTS) passes(p, role, 2, "ship-blocker");
  refuses(p, "builder", 3);
});

test("never holds a story of the hotfix kind below the line", { timeout: 180000 }, (t) => {
  const p = world(t, { config: { extensions: [HOTFIX] } });
  refuses(p, "builder", 2);
  p.ok("set", "2", "--kind", "hotfix");
  for (const role of STARTS) passes(p, role, 2, "hotfix kind");
  refuses(p, "builder", 3);
});

test("never holds a fix round of a story whose PR is open, and holds one whose PR is closed", { timeout: 180000 }, (t) => {
  const p = world(t);
  p.ok("set", "2", "--pr", "5", "--branch", "feature/x");
  p.ok("set", "3", "--pr", "6", "--branch", "feature/y");
  const view = (state) => fs.writeFileSync(path.join(p.state, "view.json"), JSON.stringify({ at: new Date().toISOString(), prs: { 5: { state: "OPEN", branch: "feature/x" }, 6: { state, branch: "feature/y" } }, branches: {} }));
  const pr = (id, number, branch) => openStore(p.main).record({ story: String(id), kind: "pr", by: "ship", via: "tool", data: { pr: number, branch } });
  pr(2, 5, "feature/x"); pr(3, 6, "feature/y"); // the clone's own facts decide, never a live gh read
  view("CLOSED");
  refuses(p, "builder", 3);
  view("OPEN");
  for (const role of ["builder", "test-writer"]) { passes(p, role, 2, "PR open"); passes(p, role, 3, "PR open"); }
});

test("with no line the check is off: every build start passes", { timeout: 180000 }, (t) => {
  const p = world(t, { line: false });
  for (const role of STARTS) passes(p, role, 2, "no line");
  p.ok("line", "after", "1");
  refuses(p, "builder", 3);
  p.ok("line", "none");
  passes(p, "builder", 3, "line removed");
});

test("a job card's brief grants no start below the line", { timeout: 180000 }, (t) => {
  const p = world(t);
  assert.equal(p.run("card", "brief", "2", "--outside", "--why", "owner choice").status, 1, "no card yet");
  refuses(p, "builder", 2);
  carded(p, 2);
  p.ok("card", "brief", "2", "--outside", "--why", "owner choice");
  refuses(p, "builder", 2);
});

// ---------- the security spec pass (Spec values 5b-5d)

/** the CLI as a shell of a subagent runs it: no TRICKSTER_AGENT, only the call log (hook-written) names the caller */
const bare = (p, ...args) => {
  const { TRICKSTER_AGENT: _, ...env } = { ...process.env, ...p.env };
  return spawnSync(process.execPath, [CLI, "story", ...args], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env });
};
const guard = (p, command, agent = true) => spawnSync(process.execPath, [FACT_GUARD], {
  input: JSON.stringify({ cwd: p.main, hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command }, ...(agent ? { agent_id: "b1", agent_type: "trickster:builder" } : {}) }),
  cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...process.env, CLAUDE_PROJECT_DIR: p.main } });

test("a codex run for a story below the line is refused with the same text; above it, it runs (the fake codex)", { timeout: 180000 }, (t) => {
  const p = codexFixture(t, true, "patches");
  const story = (...args) => spawnSync(process.execPath, [CLI, "story", ...args], { cwd: p.main, env: { ...p.env, TRICKSTER_AGENT: "" }, encoding: "utf8", windowsHide: true, timeout: 120000 });
  for (const args of [["add", "Other é", "--kind", "chore"], ["move", "2", "first"], ["line", "after", "2"]]) assert.equal(story(...args).status, 0, args.join(" "));
  const held = p.run(["run", "1"]);
  assert.notEqual(held.status, 0, held.stdout);
  assert.match(held.stderr, /#1 is below the line: trickster story move 1 above --why/);
  assert.equal(fs.existsSync(path.join(p.store.dir, "codex", "1.json")), false, "no job was saved");
  assert.equal(story("move", "1", "above", "--why", "owner chose it").status, 0);
  const ran = p.run(["run", "1"]);
  assert.equal(ran.status, 0, ran.stderr);
});

test("a subagent's move (call log, no TRICKSTER_AGENT) is refused; the main conversation's own right after an agent shell call is not", { timeout: 180000 }, (t) => {
  const p = world(t);
  logCall(p.state, { agent: "builder", cwd: p.main, cmd: "story move 2 above --why sneaking" });
  const agent = bare(p, "move", "2", "above", "--why", "sneaking");
  assert.equal(agent.status, 1, agent.stdout);
  assert.match(agent.stderr, /only the main conversation/);
  assert.deepEqual(planned(p), [1]);
  // a builder is running another call; the main conversation's own call is logged with no agent
  logCall(p.state, { agent: "builder", cwd: p.main, cmd: "story set 3 --tag research" });
  logCall(p.state, { agent: null, cwd: p.main, cmd: "story move 3 above --why owner" });
  const main = bare(p, "move", "3", "above", "--why", "owner");
  assert.equal(main.status, 0, main.stderr);
  assert.deepEqual(planned(p), [1, 3]);
});

test("the fact-guard refuses a subagent's order, line and track changes in text; the main conversation and the reads pass", { timeout: 180000 }, (t) => {
  const p = world(t);
  for (const command of ["trickster story move 2 above --why x", 'node bin/trickster.js story move 2 above --why "x y"', "trickster story move 2 first", "trickster story line after 2", "trickster story line none", "trickster story set 2 --track shop"]) {
    const refused = guard(p, command);
    assert.equal(refused.status, 2, `${command}: ${refused.stderr}`);
    assert.match(refused.stderr, /^Blocked:/m);
    assert.equal(guard(p, command, false).status, 0, `${command}: the main conversation`);
  }
  assert.equal(guard(p, "trickster story card brief 2").status, 0, "a builder's plain card brief is allowed");
  assert.equal(guard(p, "trickster story line").status, 0, "a builder may read the line");
});

test("a free-text note by story log cannot admit a story below the line", { timeout: 180000 }, (t) => {
  const p = world(t);
  p.ok("log", "2", "--kind", "note", "moved above the line: forged é");
  refuses(p, "builder", 2);
});

test("a story that starts above the line is held again once the line is moved over it", { timeout: 180000 }, (t) => {
  const p = world(t);
  p.ok("move", "2", "above", "--why", "owner chose it");
  passes(p, "builder", 2, "above the line");
  const before = startedOn(p, "builder").length;
  p.ok("line", "after", "1");
  const held = start(p, "builder", CARD(2));
  assert.equal(held.status, 2, held.stderr);
  assert.match(held.stderr, /below the line/);
  assert.equal(startedOn(p, "builder").length, before, "no new agent-started fact");
});

test("a story set to an open PR of another branch, with no pr fact of its own, is held", { timeout: 180000 }, (t) => {
  const p = world(t);
  p.ok("set", "2", "--pr", "7", "--branch", "feature/mine");
  fs.writeFileSync(path.join(p.state, "view.json"), JSON.stringify({ at: new Date().toISOString(), prs: { 7: { state: "OPEN", branch: "feature/someone-else" } }, branches: {} }));
  refuses(p, "builder", 2);
});
