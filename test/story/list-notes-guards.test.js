// Fix round of #917 (security review): `story notes --for <id> --take` is the main conversation's (an agent and Away are
// refused, nothing closes; the fact-guard hook refuses a subagent's call). Its other half, the proof of an outdated note in
// the triage pass, went with the packing of notes (#1151). Shapes: test/helpers/list-notes.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("../helpers/project");
const { open, note, punch, notesProject, specOf, notesOf, offered } = require("../helpers/list-notes");

const GUARD = path.join(ROOT, "scripts", "hooks", "fact-guard.js");

const takeWorld = (t) => {
  const p = notesProject(t, [punch(50, [note("src/cart.js: rounds wrong", { days: 9 })]), open(20)]);
  specOf(p, 20, ["src/cart.js"]);
  return p;
};

test("take: a subagent is refused and nothing closes; plain --for still lists for it; the main conversation takes", { timeout: 120000 }, (t) => {
  const p = takeWorld(t);
  const before = p.raw();
  const refused = p.cli(["notes", "--for", "20", "--take", "50.1"], { TRICKSTER_AGENT: "builder" });
  assert.notEqual(refused.status, 0);
  assert.match(refused.stderr, /main conversation/i);
  assert.equal(p.raw(), before);
  const listing = p.cli(["notes", "--for", "20"], { TRICKSTER_AGENT: "builder" });
  assert.equal(listing.status, 0, listing.stderr);
  assert.deepEqual(offered(listing.stdout).map((one) => one.n), [1]);
  assert.equal(p.cli(["notes", "--for", "20", "--take", "50.1"]).status, 0);
  assert.equal(notesOf(p, 50)[0].closed, "taken by #20");
});

test("take: in Away it is refused and nothing closes; plain --for still lists", { timeout: 120000 }, (t) => {
  const p = takeWorld(t);
  p.away();
  const before = p.raw();
  const refused = p.cli(["notes", "--for", "20", "--take", "50.1"]);
  assert.notEqual(refused.status, 0);
  assert.match(refused.stderr, /away/i);
  assert.equal(p.raw(), before);
  assert.equal(p.cli(["notes", "--for", "20"]).status, 0);
});

test("hook: fact-guard refuses a subagent's story notes --take, in any flag order and with --take=; plain --for and the main conversation pass", { timeout: 120000 }, (t) => {
  const p = takeWorld(t);
  const run = (command, agent = true) => spawnSync(process.execPath, [GUARD], { input: JSON.stringify({ cwd: p.main, hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command }, ...(agent ? { agent_id: "a1", agent_type: "builder" } : {}) }),
    cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 100000, env: { ...process.env, TRICKSTER_AGENT: "" } });
  for (const command of ["trickster story notes --for 20 --take 50.1", "trickster story notes --take 50.1 --for 20", "trickster story notes --for 20 --take=50.1"])
    assert.equal(run(command).status, 2, command);
  assert.equal(run("trickster story notes --for 20").status, 0, "listing is open to a subagent");
  assert.equal(run("trickster story notes --for 20 --take 50.1", false).status, 0, "the main conversation passes");
});

test("take: after an agent's unrelated shell call the main conversation's passes; an agent's own is refused", { timeout: 120000 }, (t) => {
  const p = takeWorld(t);
  const call = (command, agent = {}) => spawnSync(process.execPath, [GUARD], { cwd: p.wt, env: p.env, encoding: "utf8", windowsHide: true,
    input: JSON.stringify({ cwd: p.wt, hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command }, ...agent }) });
  const { logCall, storyText } = require("../../scripts/story/call-log");
  logCall(p.state, { agent: "builder", cmd: storyText("node -e x # trickster story notes --for 20 --take 50.1", undefined, { agent: true }), now: Date.now() - 5000 }); // earlier than the main call also on a fast machine
  const refused = p.cli(["notes", "--for", "20", "--take", "50.1"]);
  assert.notEqual(refused.status, 0, refused.stdout);
  assert.match(refused.stderr, /main conversation/i);
  assert.equal(call("git status", { agent_id: "b-1", agent_type: "trickster:builder" }).status, 0);
  assert.equal(call("trickster story notes --for 20 --take 50.1 2>&1").status, 0);
  const done = p.cli(["notes", "--for", "20", "--take", "50.1"]);
  assert.equal(done.status, 0, done.stdout + done.stderr);
});
