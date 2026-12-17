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

const T = { timeout: 180000 };
const STARTS = ["builder", "test-writer", "codex"];
const CARD = (id) => `Job card on story #${id}, branch feature/x. Read it with: trickster story card show ${id}`;
const HOTFIX = { kind: "kind", name: "hotfix", like: "fix" };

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

test("refuses a builder, test-writer or codex start for a story outside the open batch, naming `batch add`; a story in it starts", T, (t) => {
  const p = world(t);
  for (const role of STARTS) {
    passes(p, role, 1, "in the batch");
    refuses(p, role, 2);
  }
});

test("never holds a review, a spec or a critic start for a story outside the open batch", T, (t) => {
  const p = world(t);
  refuses(p, "builder", 2); // the control: a build start for #2 is held
  for (const role of ["card-reviewer", "security-reviewer", "spec-reviewer"]) passes(p, role, 2, "not a build start");
});

test("batch add puts one open story into the open batch, logs the reason, and its builder then starts", T, (t) => {
  const p = world(t);
  refuses(p, "builder", 2);
  const added = p.run("batch", "add", "2", "--why", "owner chose it mid-session é");
  assert.equal(added.status, 0, added.stderr);
  assert.deepEqual(batchIds(p), [1, 2]);
  assert.match(logOf(p, 2), /owner chose it mid-session é/);
  passes(p, "builder", 2, "after batch add");
});

test("batch add twice keeps the story once in the batch", T, (t) => {
  const p = world(t);
  p.ok("batch", "add", "2", "--why", "first");
  assert.equal(p.run("batch", "add", "2", "--why", "again").status, 0);
  assert.deepEqual(batchIds(p), [1, 2]);
});

test("batch add refuses a missing --why, a Done or unknown story and no open batch, and writes nothing", T, (t) => {
  const p = world(t);
  p.ok("done", "3");
  assert.match(p.run("batch", "add", "2").stderr, /--why/);
  assert.match(p.run("batch", "add", "3", "--why", "x").stderr, /No open story #3/);
  assert.match(p.run("batch", "add", "99", "--why", "x").stderr, /No open story #99/);
  assert.deepEqual(batchIds(p), [1]);
  const none = world(t, { batch: false });
  assert.match(none.run("batch", "add", "2", "--why", "x").stderr, /No batch open/);
});

test("an agent cannot run batch add: refused for a subagent, the batch unchanged", T, (t) => {
  const p = world(t);
  const done = p.as("builder", "batch", "add", "2", "--why", "sneaking in");
  assert.equal(done.status, 1);
  assert.match(done.stderr, /only the main conversation/);
  assert.deepEqual(batchIds(p), [1]);
  refuses(p, "builder", 2);
});

test("never holds a ship-blocker story outside the open batch", T, (t) => {
  const p = world(t);
  refuses(p, "builder", 2);
  p.ok("set", "2", "--tag", "ship-blocker");
  for (const role of STARTS) passes(p, role, 2, "ship-blocker");
  refuses(p, "builder", 3);
});

test("never holds a story of the hotfix kind outside the open batch", T, (t) => {
  const p = world(t, { config: { extensions: [HOTFIX] } });
  refuses(p, "builder", 2);
  p.ok("set", "2", "--kind", "hotfix");
  for (const role of STARTS) passes(p, role, 2, "hotfix kind");
  refuses(p, "builder", 3);
});

test("never holds a fix round of a story whose PR is open, and holds one whose PR is closed", T, (t) => {
  const p = world(t);
  p.ok("set", "2", "--pr", "5", "--branch", "feature/x");
  p.ok("set", "3", "--pr", "6", "--branch", "feature/y");
  const view = (state) => fs.writeFileSync(path.join(p.state, "view.json"), JSON.stringify({ at: new Date().toISOString(), prs: { 5: { state: "OPEN", branch: "feature/x" }, 6: { state, branch: "feature/y" } }, branches: {} }));
  view("CLOSED");
  refuses(p, "builder", 3);
  view("OPEN");
  for (const role of ["builder", "test-writer"]) { passes(p, role, 2, "PR open"); passes(p, role, 3, "PR open"); }
});

test("with no open batch the check is off: every build start passes", T, (t) => {
  const p = world(t, { batch: false });
  for (const role of STARTS) passes(p, role, 2, "no batch");
  p.ok("batch", "set", "Night", "1");
  refuses(p, "builder", 3);
  p.ok("batch", "done");
  passes(p, "builder", 3, "batch done");
});

test("--outside --why on the brief lets that one story start, logs the reason, and holds the others", T, (t) => {
  const p = world(t);
  const done = p.run("card", "brief", "2", "--outside", "--why", "owner chose outside é");
  assert.match(logOf(p, 2), /outside the batch: owner chose outside é/i, `no note; brief said: ${done.stderr}`);
  for (const role of STARTS) passes(p, role, 2, "--outside");
  refuses(p, "builder", 3);
});

test("--outside needs --why, and an agent cannot use it: no log, the start stays refused", T, (t) => {
  const p = world(t);
  assert.match(p.run("card", "brief", "2", "--outside").stderr, /--why/);
  const agent = p.as("builder", "card", "brief", "2", "--outside", "--why", "sneaking in");
  assert.equal(agent.status, 1);
  assert.match(agent.stderr, /only the main conversation/);
  assert.doesNotMatch(logOf(p, 2), /outside the batch/i);
  refuses(p, "builder", 2);
});
