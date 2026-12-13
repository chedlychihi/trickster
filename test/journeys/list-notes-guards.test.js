// Fix round of #917 (security review): the `outdated` proof fails closed (a tracked-files list that cannot be read, or that
// shows only a subfolder, confirms nothing) and `story notes --for <id> --take` is the main conversation's (an agent and
// Away are refused, nothing closes; the fact-guard hook refuses a subagent's call). Shapes: test/helpers/list-notes.js and
// the headers of test/journeys/list-notes.test.js and list-notes-batch.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("../helpers/project");
const { open, note, punch, notesProject, specOf, notesOf, offered, listed } = require("../helpers/list-notes");

const CLI = path.join(ROOT, "bin", "trickster.js");
const GUARD = path.join(ROOT, "scripts", "hooks", "fact-guard.js");
const ANSWER = [{ id: 52, exit: "outdated", notes: [1] }];
const world = (t) => notesProject(t, [punch(52, [note("src/cart.js: still here", { days: 10 }), note("src/gone.js: renamed away", { days: 10 })]), open(20)]);
/** `story triage check` run from `cwd` (a folder of the project), the pack already made */
const checkFrom = (p, cwd, answer) => spawnSync(process.execPath, [CLI, "story", "triage", "check", p.answer(answer)], { cwd, encoding: "utf8", windowsHide: true, timeout: 100000, env: p.env });

test("outdated: run from a subfolder, a file that is tracked is still tracked, so the note is kept", { timeout: 120000 }, (t) => {
  const p = world(t);
  p.pack();
  const shown = checkFrom(p, path.join(p.wt, "src"), ANSWER);
  assert.equal(shown.status, 0, shown.stdout + shown.stderr);
  assert.deepEqual(listed(shown.stdout).filter((one) => one.id === 52), [], "src/cart.js exists: not offered as outdated");
  assert.equal(checkFrom(p, path.join(p.wt, "src"), [{ id: 52, exit: "outdated", notes: [2] }]).status, 0);
  assert.match(listed(checkFrom(p, path.join(p.wt, "src"), [{ id: 52, exit: "outdated", notes: [2] }]).stdout)[0]?.text || "", /outdated/, "a gone file is still proposed from a subfolder");
});

test("outdated: when git cannot list the tracked files, nothing is confirmed and no note closes", { timeout: 120000 }, (t) => {
  const p = world(t);
  p.pack();
  const index = spawnSync("git", ["-C", p.wt, "rev-parse", "--path-format=absolute", "--git-path", "index"], { encoding: "utf8", windowsHide: true }).stdout.trim();
  fs.writeFileSync(index, "not an index");
  const shown = checkFrom(p, p.wt, [{ id: 52, exit: "outdated", notes: [2] }]);
  assert.deepEqual(listed(shown.stdout).filter((one) => one.id === 52), [], `kept, not outdated: ${shown.stdout}${shown.stderr}`);
  const applied = spawnSync(process.execPath, [CLI, "story", "triage", "apply", p.answer([{ id: 52, exit: "outdated", notes: [2] }])], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 100000, env: p.env });
  assert.deepEqual(notesOf(p, 52).filter((one) => one.closed), [], applied.stdout + applied.stderr);
});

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
