// #1008 (docs/specs/plan-upkeep.md values 6 and 8): a reviewer's lows are filed by `trickster verdict` on the punch list of the
// story's track, a subagent writes no such note itself, and the session hand-off lists the open notes. Real hooks and CLI in the
// shared gating project (verdict-command.test.js holds the verdict's own rules).
const test = require("node:test");
const assert = require("node:assert/strict");
const { gating } = require("../helpers/review-gate");
const { command } = require("../helpers/verdict-command");
const { spawnSync } = require("node:child_process");
const path = require("node:path");
const { ROOT } = require("../helpers/project");
const Notes = require("../../scripts/story/list-notes");

const say = (run) => `${run.stdout}\n${run.stderr}`;
const store = (p) => require("../../scripts/story/store").openStore(p.main).read();
const punchLists = (p) => store(p).items.filter(Notes.isPunch);
const openLows = (p) => punchLists(p).flatMap((list) => Notes.openNotes(list).map((note) => ({ ...note, list: list.id })));
const LOWS = ["scripts/cart.js: total is not rounded", "scripts/badge.js: stale badge"];
const story = (p, args, env = {}) => p.run("story", args, { cwd: p.main, env: { ...p.env, ...env } });

/** a gating project whose story 1 is in the track Cart, with a started card-reviewer; p.say(lows) records an APPROVED */
function reviewed(t) {
  const p = gating(t);
  const added = story(p, ["track", "add", "Cart", "1", "--direction", "go"]);
  assert.equal(added.status, 0, say(added));
  assert.equal(p.start("card-reviewer").status, 0);
  assert.equal(p.hook({ hook_event_name: "SubagentStart", agent_type: "trickster:card-reviewer", agent_id: "card-1" }).status, 0);
  p.say = (lows) => command(p, "card-reviewer", "card-1", ["APPROVED", "--sha", p.head(), ...lows.flatMap((low) => ["--low", low])]);
  return p;
}

test("a verdict with two lows files two notes on the punch list of the story's track", { timeout: 240000 }, (t) => {
  const p = reviewed(t);
  const done = p.say(LOWS);
  assert.equal(done.status, 0, say(done));
  const filed = openLows(p);
  assert.deepEqual(filed.map((note) => note.files[0]).sort(), ["scripts/badge.js", "scripts/cart.js"]);
  for (const note of filed) assert.ok(note.from === 1 || note.text.includes("#1"), `names story 1: ${note.text}`);
  assert.equal(filed[0].list, filed[1].list);
  assert.equal(punchLists(p)[0].title, "Punch list: Cart"); // the track had none: the verdict made it
  assert.ok(store(p).tracks.find((track) => track.name === "Cart").stories.includes(filed[0].list), "the punch list is in the story's track");
});

test("a low already filed is not filed again by the next verdict", { timeout: 240000 }, (t) => {
  const p = reviewed(t);
  assert.equal(p.say(LOWS).status, 0);
  p.fix();
  const again = p.say(LOWS);
  assert.equal(again.status, 0, say(again));
  assert.equal(openLows(p).length, 2);
  assert.equal(punchLists(p).length, 1);
});

test("a verdict files its lows on the track's existing punch list and makes no second one", { timeout: 240000 }, (t) => {
  const p = reviewed(t);
  assert.equal(story(p, ["add", "Punch list: Cart"]).status, 0);
  const [{ id }] = punchLists(p);
  const moved = story(p, ["track", "move", String(id), "cart"]);
  assert.equal(moved.status, 0, say(moved));
  const done = p.say(LOWS);
  assert.equal(done.status, 0, say(done));
  assert.deepEqual(openLows(p).map((note) => note.list), [id, id]);
  assert.equal(punchLists(p).length, 1);
});

test("a low matching a closed note is filed again", { timeout: 240000 }, (t) => {
  const p = reviewed(t);
  assert.equal(p.say(LOWS).status, 0);
  const { list, n, files } = openLows(p)[0];
  require("../../scripts/story/store").openStore(p.main).change((current) => Notes.close(current, list, [n], "owner", { now: Date.now() }));
  p.fix();
  const again = p.say(LOWS);
  assert.equal(again.status, 0, say(again));
  assert.equal(openLows(p).length, 2);
  assert.equal(openLows(p).filter((note) => note.files[0] === files[0]).length, 1);
});

test("a subagent's own story log writes no punch-list note while the main conversation's does", { timeout: 120000 }, (t) => {
  const p = gating(t);
  const added = story(p, ["add", "Punch list: Cart"]);
  assert.equal(added.status, 0, say(added));
  const [{ id }] = punchLists(p);
  const args = ["log", String(id), "--kind", "note", "scripts/cart.js: typed by hand"];
  spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "fact-guard.js")], { input: JSON.stringify({ cwd: p.main, hook_event_name: "PreToolUse", tool_name: "Bash", agent_id: "card-1", agent_type: "trickster:card-reviewer",
    tool_input: { command: `trickster story ${args.join(" ")}` } }), cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...process.env, CLAUDE_PROJECT_DIR: p.main } });
  const own = story(p, args, { TRICKSTER_AGENT: "card-reviewer" });
  assert.notEqual(own.status, 0, say(own));
  assert.equal(openLows(p).length, 0);
  const main = story(p, ["log", String(id), "--kind", "note", "scripts/cart.js: seen by the owner"]);
  assert.equal(main.status, 0, say(main));
  assert.equal(openLows(p).length, 1);
  const other = story(p, ["log", "1", "--kind", "note", "a note on an ordinary story"], { TRICKSTER_AGENT: "card-reviewer" });
  assert.equal(other.status, 0, say(other));
});

test("the session hand-off lists each file's open note count without it being typed", { timeout: 240000 }, (t) => {
  const p = reviewed(t);
  const done = p.say([LOWS[0], "scripts/cart.js: second low"]);
  assert.equal(done.status, 0, say(done));
  assert.equal(story(p, ["handoff", "session", "Next: the cart"]).status, 0);
  const shown = story(p, ["handoff", "session"]);
  assert.match(shown.stdout, /scripts\/cart\.js\D*\b2\b|\b2\b.*scripts\/cart\.js/);
});
