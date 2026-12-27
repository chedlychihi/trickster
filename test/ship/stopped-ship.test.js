// #1333: a stopped ship names its next step as `trickster next` does (start pr-shipper), says when it starts again by
// itself, and `worktree add` on a checked-out branch restores only the missing shared links.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { approving } = require("../helpers/review-hook");
const { cleaning } = require("../helpers/own-cleanup");
const { put } = require("../helpers/ship");
const { templateSet } = require("../helpers/project");

const templates = templateSet(); // one fixture build for the file (#711)
test.after(() => { try { templates.check(); } finally { templates.dispose(); } });
const T = { timeout: 120000 };
const CALL = (why) => new RegExp(`Start trickster:pr-shipper: "Job card on story #1, branch feature/x\\. Read it with: trickster story card show 1 Ship stopped: ${why}[^"]*"$`);
/** The one auto-ship note: it names the agent call and no ship command for the main conversation */
function called(p, why) {
  const notes = p.notes();
  assert.equal(notes.length, 1, notes.join("\n"));
  assert.match(notes[0], CALL(why));
  assert.doesNotMatch(notes[0], /by hand|trickster ship --title/);
}
const noNode = (p) => path.join(p.dir, "no such node", "node.exe"); // the spawn fails: reaching it is the proof

test("auto-ship: no saved hand-off names the pr-shipper call", T, (t) => {
  const p = approving(t, { handoff: false, template: templates });
  assert.equal(p.approve().status, 0);
  called(p, "no shippable hand-off saved");
});

test("auto-ship: a ship that cannot start names the pr-shipper call", T, (t) => {
  const p = approving(t, { template: templates });
  p.env.TRICKSTER_AUTO_SHIP_EXEC = noNode(p);
  assert.equal(p.approve().status, 0);
  called(p, "trickster ship could not start");
});

test("auto-ship: an open part no longer holds the ship", T, (t) => {
  const p = approving(t, { template: templates });
  for (const args of [["set", "1", "--done-when", "The change works"], ["step", "add", "1", "task", "Part B: the second half", "--serves", "1"]]) assert.equal(p.story(args).status, 0);
  p.env.TRICKSTER_AUTO_SHIP_EXEC = noNode(p);
  assert.equal(p.approve().status, 0);
  called(p, "trickster ship could not start");
});

test("auto-ship: an agent still working there: the line says the ship starts by itself, and it does at that agent's end", T, (t) => {
  const p = approving(t, { template: templates });
  const agent = { subagent_type: "trickster:builder", prompt: "Job card on story #1, branch feature/x. Read it with: trickster story card show 1" };
  assert.equal(p.hook({ hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: agent }).status, 0);
  assert.equal(p.approve().status, 0);
  assert.deepEqual(p.notes(), ["auto-ship: feature/x skipped: an agent is still working there; the ship starts by itself when that agent ends"]);
  p.env.TRICKSTER_AUTO_SHIP_EXEC = noNode(p);
  assert.equal(p.hook({ hook_event_name: "SubagentStop", agent_type: "trickster:builder", agent_id: "b1", last_assistant_message: "Stopped.\nProcesses left: none" }).status, 0);
  assert.match(p.notes().at(-1), /could not start/);
});

test("auto-ship: concerns are read first, also with no saved PR text: no pr-shipper call", T, (t) => {
  const p = approving(t, { handoff: false, template: templates });
  const sha = p.git("rev-parse", "feature/x").trim();
  const built = p.story(["fact", "1", "built", "--force", "test setup: no tool wrote it", "--by", "builder", "--data", JSON.stringify({ commit: sha, branch: "feature/x", concerns: true })]);
  assert.equal(built.status, 0, built.stderr);
  const approved = p.story(["fact", "1", "approved", "--force", "test setup: the local route ships at this fact", "--by", "hook", "--data", JSON.stringify({ sha })]);
  assert.equal(approved.status, 0, approved.stderr);
  assert.equal(p.approve().status, 0); // the agent end asks auto-ship
  assert.deepEqual(p.notes(), ["auto-ship: feature/x skipped: built with concerns; the main conversation reads them first"]);
});

test("worktree add on a checked-out branch restores a missing link and leaves folders and other links alone", T, (t) => {
  const names = ["node_modules", "own", "elsewhere", "dangling"];
  const p = cleaning(t, { worktree: false, config: { devEnv: { linkDirs: names, worktreeRoot: "../trees é" } } });
  for (const name of names.slice(1)) put(p.main, `${name}/marker.txt`, "main's\n");
  const folder = path.join(p.dir, "held é");
  assert.equal(p.run("worktree", ["add", "1", "--at", folder]).status, 0);
  const at = (name) => path.join(folder, name);
  for (const name of names) fs.unlinkSync(at(name));
  put(folder, "own/mine.txt", "mine\n");
  const other = path.join(p.dir, "other é"), gone = path.join(p.dir, "gone é");
  put(other, "marker.txt", "other's\n"); fs.mkdirSync(gone);
  fs.symlinkSync(other, at("elsewhere"), "junction");
  fs.symlinkSync(gone, at("dangling"), "junction"); fs.rmdirSync(gone);
  const run = p.run("worktree", ["add", "1"]);
  assert.equal(run.status, 0, p.say(run));
  assert.equal(fs.readFileSync(path.join(at("node_modules"), "marker.txt"), "utf8"), "main's own\n");
  assert.equal(fs.lstatSync(at("own")).isSymbolicLink(), false, "a real folder stays");
  assert.deepEqual(fs.readdirSync(at("own")), ["mine.txt"]);
  assert.equal(fs.readFileSync(path.join(at("elsewhere"), "marker.txt"), "utf8"), "other's\n", "a link elsewhere stays");
  assert.match(fs.readlinkSync(at("dangling")), /gone/, "a dangling link stays");
});

test("worktree add on a checked-out branch makes nothing under a parent that is a link", T, (t) => {
  const p = cleaning(t, { worktree: false, config: { devEnv: { linkDirs: ["pkgs/a/deps"], worktreeRoot: "../trees é" } } });
  put(p.main, "pkgs/a/deps/marker.txt", "main's\n");
  const folder = path.join(p.dir, "held é"), outside = path.join(p.dir, "outside é");
  assert.equal(p.run("worktree", ["add", "1", "--at", folder]).status, 0);
  fs.unlinkSync(path.join(folder, "pkgs", "a", "deps"));
  fs.rmSync(path.join(folder, "pkgs"), { recursive: true });
  fs.mkdirSync(outside);
  fs.symlinkSync(outside, path.join(folder, "pkgs"), "junction");
  const run = p.run("worktree", ["add", "1"]);
  assert.equal(run.status, 0, p.say(run));
  assert.deepEqual(fs.readdirSync(outside), []);
});
