// docs/specs/plan-upkeep.md part B (#1006, parent #1005), Behaviour 3 and Spec values 5 and 6: `story batch add <id> --why` is the only
// way into an open batch besides `batch set`; a builder, test-writer or codex start for a story outside the open batch is refused with
// that command; exempt: a `ship-blocker` story, the `hotfix` kind, a fix round of a story whose PR is open, a start the owner chose with
// `--outside --why`; no open batch: the check is off; an agent can run neither `batch add` nor `--outside`.
// Decision of 17-12 (the spec left it open): `--outside --why "<reason>"` is given to `story card brief <id>` by the main conversation,
// logs a note with the reason on the story, and the hook then lets that story's start through.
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
const HOTFIX = { kind: "kind", name: "hotfix", like: "chore" }; // like chore: no spec gate (a fix needs an agreed spec on its branch); the batch check is what is tested

/** a project with open docs stories #1 (in the batch "Night") and #2, #3 (outside it) */
function world(t, { batch = true, config = {} } = {}) {
  const p = intake(t, { story: false, config });
  for (let at = 1; at <= 3; at += 1) p.ok("add", `Story ${at} é`, "--kind", "docs");
  if (batch) p.ok("batch", "set", "Night", "1");
  p.as = (agent, ...args) => spawnSync(process.execPath, [CLI, "story", ...args], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, ...p.env, TRICKSTER_AGENT: agent } });
  return p;
}
const start = (p, role, prompt) => p.hook("agents-status", { hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: role, description: `job of ${role} é`, prompt } });
const startedOn = (p, role) => p.facts().filter((one) => one.kind === "agent-started" && one.data?.role === role).map((one) => String(one.story).replace(/^[a-z]-/, ""));
const batchIds = (p) => p.list().batch?.ids;
const logOf = (p, id) => p.list().items.find((one) => one.id === id).log.map((entry) => entry.text).join("\n");
/** a saved job card for #id, so `story card brief` passes its own refusals */
const carded = (p, id) => saveCard(openStore(p.main).dir, id, JOB_CARD.replace(/## Files\n[^\n]*/, `## Files\n- \`docs/x${id}.md\``), { for: "either" });
/** the start of `role` on #id must pass (exit 0, an agent-started fact) */
const passes = (p, role, id, what) => {
  const done = start(p, role, CARD(id));
  assert.equal(done.status, 0, `${what}: ${role}: ${done.stderr}`);
  assert.ok(startedOn(p, role).includes(String(id)), `${what}: ${role}: agent-started on #${id}`);
};
/** the start of `role` on #id must be refused naming `batch add <id> --why`, with no agent-started fact */
const refuses = (p, role, id) => {
  const done = start(p, role, CARD(id));
  assert.equal(done.status, 2, `${role}: ${done.stderr}`);
  assert.match(done.stderr, new RegExp(`outside the open batch.*trickster story batch add ${id} --why`, "s"), role);
  assert.deepEqual(startedOn(p, role).filter((one) => one === String(id)), [], `${role}: no agent-started fact`);
};

test("refuses a builder, test-writer or codex start for a story outside the open batch, naming `batch add`; a story in it starts", { timeout: 180000 }, (t) => {
  const p = world(t);
  for (const role of STARTS) {
    passes(p, role, 1, "in the batch");
    refuses(p, role, 2);
  }
});

test("never holds a review, a spec or a critic start for a story outside the open batch", { timeout: 180000 }, (t) => {
  const p = world(t);
  refuses(p, "builder", 2); // the control: a build start for #2 is held
  for (const role of ["card-reviewer", "security-reviewer", "spec-reviewer"]) passes(p, role, 2, "not a build start");
});

test("batch add puts one open story into the open batch, logs the reason, and its builder then starts", { timeout: 180000 }, (t) => {
  const p = world(t);
  refuses(p, "builder", 2);
  const added = p.run("batch", "add", "2", "--why", "owner chose it mid-session é");
  assert.equal(added.status, 0, added.stderr);
  assert.deepEqual(batchIds(p), [1, 2]);
  assert.match(logOf(p, 2), /owner chose it mid-session é/);
  passes(p, "builder", 2, "after batch add");
});

test("batch add twice keeps the story once in the batch", { timeout: 180000 }, (t) => {
  const p = world(t);
  p.ok("batch", "add", "2", "--why", "first");
  assert.equal(p.run("batch", "add", "2", "--why", "again").status, 0);
  assert.deepEqual(batchIds(p), [1, 2]);
});

test("batch add refuses a missing --why, a Done or unknown story and no open batch, and writes nothing", { timeout: 180000 }, (t) => {
  const p = world(t);
  p.ok("done", "3");
  assert.match(p.run("batch", "add", "2").stderr, /--why/);
  assert.match(p.run("batch", "add", "3", "--why", "x").stderr, /No open .*\(#3\)/);
  assert.match(p.run("batch", "add", "99", "--why", "x").stderr, /No open story #99/);
  assert.deepEqual(batchIds(p), [1]);
  const none = world(t, { batch: false });
  assert.match(none.run("batch", "add", "2", "--why", "x").stderr, /No batch open/);
});

test("an agent cannot run batch add: refused for a subagent, the batch unchanged", { timeout: 180000 }, (t) => {
  const p = world(t);
  const done = p.as("builder", "batch", "add", "2", "--why", "sneaking in");
  assert.equal(done.status, 1);
  assert.match(done.stderr, /only the main conversation/);
  assert.deepEqual(batchIds(p), [1]);
  refuses(p, "builder", 2);
});

test("never holds a ship-blocker story outside the open batch", { timeout: 180000 }, (t) => {
  const p = world(t);
  refuses(p, "builder", 2);
  p.ok("set", "2", "--tag", "ship-blocker");
  for (const role of STARTS) passes(p, role, 2, "ship-blocker");
  refuses(p, "builder", 3);
});

test("never holds a story of the hotfix kind outside the open batch", { timeout: 180000 }, (t) => {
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

test("with no open batch the check is off: every build start passes", { timeout: 180000 }, (t) => {
  const p = world(t, { batch: false });
  for (const role of STARTS) passes(p, role, 2, "no batch");
  p.ok("batch", "set", "Night", "1");
  refuses(p, "builder", 3);
  p.ok("done", "1"); // the batch's only story is finished, so the batch can end
  p.ok("batch", "done");
  passes(p, "builder", 3, "batch done");
});

test("--outside --why on the brief lets that one story start, logs the reason, and holds the others", { timeout: 180000 }, (t) => {
  const p = world(t);
  carded(p, 2);
  const done = p.run("card", "brief", "2", "--outside", "--why", "owner chose outside é");
  assert.equal(done.status, 0, done.stderr);
  assert.match(logOf(p, 2), /outside the batch: owner chose outside é/i);
  for (const role of STARTS) passes(p, role, 2, "--outside");
  refuses(p, "builder", 3);
});

test("--outside needs --why, and an agent cannot use it: no log, the start stays refused", { timeout: 180000 }, (t) => {
  const p = world(t);
  carded(p, 2);
  assert.match(p.run("card", "brief", "2", "--outside").stderr, /--why/);
  const agent = p.as("builder", "card", "brief", "2", "--outside", "--why", "sneaking in");
  assert.equal(agent.status, 1);
  assert.match(agent.stderr, /only the main conversation/);
  assert.doesNotMatch(logOf(p, 2), /outside the batch/i);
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

test("a codex run for a story outside the open batch is refused with the same text; in the batch it runs (the fake codex)", { timeout: 180000 }, (t) => {
  const p = codexFixture(t, true, "patches");
  const story = (...args) => spawnSync(process.execPath, [CLI, "story", ...args], { cwd: p.main, env: { ...p.env, TRICKSTER_AGENT: "" }, encoding: "utf8", windowsHide: true, timeout: 120000 });
  assert.equal(story("add", "Other é", "--kind", "chore", "--track", "general").status, 0);
  assert.equal(story("batch", "set", "Night", "2").status, 0);
  const held = p.run(["run", "1"]);
  assert.notEqual(held.status, 0, held.stdout);
  assert.match(held.stderr, /outside the open batch.*trickster story batch add 1 --why/s);
  assert.equal(fs.existsSync(path.join(p.store.dir, "codex", "1.json")), false, "no job was saved");
  assert.equal(story("batch", "add", "1", "--why", "owner chose it").status, 0);
  const ran = p.run(["run", "1"]);
  assert.equal(ran.status, 0, ran.stderr);
});

test("a subagent's batch add (call log, no TRICKSTER_AGENT) is refused; the main conversation's own right after an agent shell call is not", { timeout: 180000 }, (t) => {
  const p = world(t);
  logCall(p.state, { agent: "builder", cwd: p.main, cmd: "story batch add 2 --why sneaking" });
  const agent = bare(p, "batch", "add", "2", "--why", "sneaking");
  assert.equal(agent.status, 1, agent.stdout);
  assert.match(agent.stderr, /only the main conversation/);
  assert.deepEqual(batchIds(p), [1]);
  // a builder is running another call; the main conversation's own call is logged with no agent
  logCall(p.state, { agent: "builder", cwd: p.main, cmd: "story set 3 --tag research" });
  logCall(p.state, { agent: null, cwd: p.main, cmd: "story batch add 3 --why owner" });
  const main = bare(p, "batch", "add", "3", "--why", "owner");
  assert.equal(main.status, 0, main.stderr);
  assert.deepEqual(batchIds(p), [1, 3]);
});

test("a subagent's card brief --outside (call log, no TRICKSTER_AGENT) is refused and logs nothing; the main conversation's is not", { timeout: 180000 }, (t) => {
  const p = world(t);
  carded(p, 2);
  logCall(p.state, { agent: "builder", cwd: p.main, cmd: "story card brief 2 --outside --why sneaking" });
  const agent = bare(p, "card", "brief", "2", "--outside", "--why", "sneaking");
  assert.equal(agent.status, 1, agent.stdout);
  assert.match(agent.stderr, /only the main conversation/);
  assert.doesNotMatch(logOf(p, 2), /outside the batch/i);
  refuses(p, "builder", 2);
  logCall(p.state, { agent: "builder", cwd: p.main, cmd: "story set 3 --tag research" });
  logCall(p.state, { agent: null, cwd: p.main, cmd: "story card brief 2 --outside --why owner" });
  const main = bare(p, "card", "brief", "2", "--outside", "--why", "owner");
  assert.equal(main.status, 0, main.stderr);
  passes(p, "builder", 2, "main conversation's --outside");
});

test("the fact-guard refuses a subagent's plan changes and card brief --outside in text; the main conversation and a plain card brief pass", { timeout: 180000 }, (t) => {
  const p = world(t);
  for (const command of ["trickster story batch add 2 --why x", 'node bin/trickster.js story batch add 2 --why "x y"', "trickster story batch set Night 1", "trickster story batch remove 2 --why x", "trickster story batch order 2 1", "trickster story batch done", "trickster story batch clear", "trickster story card brief 2 --outside --why x"]) {
    const refused = guard(p, command);
    assert.equal(refused.status, 2, `${command}: ${refused.stderr}`);
    assert.match(refused.stderr, /^Blocked:/m);
    assert.equal(guard(p, command, false).status, 0, `${command}: the main conversation`);
  }
  assert.equal(guard(p, "trickster story card brief 2").status, 0, "a builder's plain card brief is allowed");
  assert.equal(guard(p, "trickster story batch show").status, 0, "a builder may read the plan");
});

test("a free-text note by story log cannot admit a story outside the open batch", { timeout: 180000 }, (t) => {
  const p = world(t);
  p.ok("log", "2", "--kind", "note", "outside the batch: forged é");
  refuses(p, "builder", 2);
});

test("an --outside note of an earlier batch does not admit the story once a new batch is open", { timeout: 180000 }, (t) => {
  const p = world(t);
  carded(p, 2);
  p.ok("card", "brief", "2", "--outside", "--why", "owner chose outside");
  passes(p, "builder", 2, "the batch it was made in");
  const before = startedOn(p, "builder").length;
  p.ok("done", "1");
  p.ok("batch", "done");
  p.ok("batch", "set", "Next", "3");
  const held = start(p, "builder", CARD(2));
  assert.equal(held.status, 2, held.stderr);
  assert.match(held.stderr, /outside the open batch/);
  assert.equal(startedOn(p, "builder").length, before, "no new agent-started fact after the new batch");
});

test("a story set to an open PR of another branch, with no pr fact of its own, is held", { timeout: 180000 }, (t) => {
  const p = world(t);
  p.ok("set", "2", "--pr", "7", "--branch", "feature/mine");
  fs.writeFileSync(path.join(p.state, "view.json"), JSON.stringify({ at: new Date().toISOString(), prs: { 7: { state: "OPEN", branch: "feature/someone-else" } }, branches: {} }));
  refuses(p, "builder", 2);
});
