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
const Stories = require("../../scripts/story/stories");
const Tracks = require("../../scripts/story/tracks");
const { logCall, storyText } = require("../../scripts/story/call-log");

const say = (run) => `${run.stdout}\n${run.stderr}`;
const store = (p) => require("../../scripts/story/store").openStore(p.main).read();
const punchLists = (p) => store(p).items.filter(Notes.isPunch);
const openLows = (p) => punchLists(p).flatMap((list) => Notes.openNotes(list).map((note) => ({ ...note, list: list.id })));
const open = (p) => require("../../scripts/story/store").openStore(p.main);
const stories = (p, name) => Tracks.activeOf(Tracks.readPlan(open(p).dir)).find((track) => track.name === name)?.stories || [];
const byTitle = (p, title) => store(p).items.filter((item) => item.title === title).map((item) => item.id);
/** the fact-guard hook on an agent's (agentId) or the main conversation's (null) `trickster story …` call → its run */
const guard = (p, args, agentId) => spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "fact-guard.js")], { input: JSON.stringify({ cwd: p.main, hook_event_name: "PreToolUse", tool_name: "Bash",
  ...(agentId ? { agent_id: agentId, agent_type: "trickster:card-reviewer" } : {}), tool_input: { command: `trickster story ${args.join(" ")}` } }), cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...process.env, CLAUDE_PROJECT_DIR: p.main } });
const LOWS = ["scripts/cart.js: total is not rounded", "scripts/badge.js: stale badge"];
const story = (p, args, env = {}) => p.run("story", args, { cwd: p.main, env: { ...p.env, ...env } });

/** a gating project whose story 1 is in the track Cart (tracked: false, in none), with a started card-reviewer; p.say(lows) records an APPROVED */
function reviewed(t, { tracked = true, before = [] } = {}) {
  const p = gating(t);
  for (const title of before) assert.equal(story(p, ["add", title]).status, 0); // filed while the project has no track: no home yet
  if (tracked) {
    const added = story(p, ["track", "add", "Cart", "1", "--direction", "go"]);
    assert.equal(added.status, 0, say(added));
  }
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
  assert.deepEqual(filed.map((note) => [note.text, Number(note.from)]).sort(), [[LOWS[1], 1], [LOWS[0], 1]]);
  assert.equal(filed[0].list, filed[1].list);
  assert.equal(punchLists(p)[0].title, "Punch list: Cart"); // the track had none: the verdict made it
  assert.ok(stories(p, "Cart").includes(filed[0].list), "the punch list is in the story's track");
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
  const p = reviewed(t, { before: ["Punch list: Cart"] });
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
  assert.equal(openLows(p).length, 2);
  const { list, n, files } = openLows(p)[0];
  require("../../scripts/story/store").openStore(p.main).change((current) => Notes.close(current, list, [n], "owner", { now: Date.now() }));
  p.fix();
  const again = p.say(LOWS);
  assert.equal(again.status, 0, say(again));
  assert.equal(openLows(p).length, 2);
  assert.equal(openLows(p).filter((note) => note.files[0] === files[0]).length, 1);
});

test("a subagent's punch-list note is refused with no TRICKSTER_AGENT while the main conversation's own still passes", { timeout: 120000 }, (t) => {
  const p = gating(t);
  assert.equal(story(p, ["add", "Punch list: Cart"]).status, 0);
  const [{ id }] = punchLists(p);
  const note = (words) => ["log", String(id), "--kind", "note", words];
  const agentSaid = (words) => logCall(open(p).dir, { agent: "card-reviewer", agentId: "card-1", cwd: p.main, cmd: storyText(`trickster story ${note(words).join(" ")}`) });
  const blocked = guard(p, note("scripts/cart.js: typed by hand"), "card-1");
  assert.equal(blocked.status, 2, blocked.stderr);
  agentSaid("scripts/cart.js: typed by hand"); // a call the hook's text check missed: the CLI's own refusal
  const own = story(p, note("scripts/cart.js: typed by hand"));
  assert.notEqual(own.status, 0, say(own));
  assert.equal(openLows(p).length, 0);
  assert.equal(guard(p, note("scripts/cart.js: seen by the owner"), null).status, 0);
  agentSaid("scripts/badge.js: another text"); // an agent's call right before never refuses the main conversation's own note
  const main = story(p, note("scripts/cart.js: seen by the owner"));
  assert.equal(main.status, 0, say(main));
  assert.equal(openLows(p).length, 1);
  const ordinary = ["log", "1", "--kind", "note", "a note on an ordinary story"];
  assert.equal(guard(p, ordinary, "card-1").status, 0);
  const other = story(p, ordinary);
  assert.equal(other.status, 0, say(other));
});

test("a refused verdict files none of its lows", { timeout: 240000 }, (t) => {
  const p = reviewed(t);
  const done = command(p, "card-reviewer", "card-1", ["APPROVED", "--sha", "a".repeat(40), "--low", LOWS[0]]);
  assert.notEqual(done.status, 0, say(done));
  assert.match(say(done), new RegExp(p.head().slice(0, 9))); // judge's own refusal, not the flag's
  assert.equal(punchLists(p).length, 0);
});

test("a low holding a pipe and ampersands after --sha still records the verdict and keeps its text", { timeout: 240000 }, (t) => {
  const p = reviewed(t);
  const low = "scripts/cart.js: a | b && c is read as two commands";
  const done = p.say([low]);
  assert.equal(done.status, 0, say(done));
  assert.equal(p.verdicts().length, 1);
  assert.deepEqual(openLows(p).map((note) => note.text), [low]);
});

test("a malformed --low is refused before the verdict is recorded: no fact, no note", { timeout: 240000 }, (t) => {
  const p = reviewed(t);
  const bad = ["/etc/passwd: absolute", "C:/temp/a.js: a drive", "src/../../a.js: up and out", "src\\a.js: backslashes", "my file.js: a space", "no file here", "src/a.js: two\nlines"];
  for (const low of bad) {
    const done = p.say([LOWS[1], low]);
    assert.notEqual(done.status, 0, `${low}: ${say(done)}`);
    assert.match(say(done), /--low\b/);
    assert.doesNotMatch(say(done), /unknown or empty flag/);
  }
  assert.equal(p.verdicts().length, 0);
  assert.equal(punchLists(p).length, 0);
});

test("control and bidi characters are stripped from a filed low", { timeout: 240000 }, (t) => {
  const p = reviewed(t);
  const done = p.say(["scripts/cart.js: odd\u202e\u0007\u2066 text"]);
  assert.equal(done.status, 0, say(done));
  assert.deepEqual(openLows(p).map((note) => note.text), ["scripts/cart.js: odd text"]);
});

test("a low already open on another punch list is not filed again", { timeout: 240000 }, (t) => {
  const p = reviewed(t, { before: ["Punch list: Other"] });
  const [other] = byTitle(p, "Punch list: Other");
  assert.equal(story(p, ["log", String(other), "--kind", "note", LOWS[0]]).status, 0);
  assert.equal(p.say(LOWS).status, 0);
  assert.deepEqual(openLows(p).map((note) => note.text).sort(), [LOWS[1], LOWS[0]]);
});

test("an unplaced open punch list of the track is placed in it and takes the lows", { timeout: 240000 }, (t) => {
  const p = reviewed(t, { before: ["Punch list: Cart"] });
  const [id] = byTitle(p, "Punch list: Cart");
  assert.equal(p.say(LOWS).status, 0);
  assert.deepEqual(openLows(p).map((note) => note.list), [id, id]);
  assert.ok(stories(p, "Cart").includes(id));
});

test("of two punch lists of a track the lowest id takes the lows, and a done one never does", { timeout: 240000 }, (t) => {
  const p = reviewed(t, { before: Array(3).fill("Punch list: Cart") });
  const [gone, low, high] = byTitle(p, "Punch list: Cart").sort((a, b) => a - b);
  for (const id of [high, low, gone]) assert.equal(story(p, ["track", "move", String(id), "cart"]).status, 0);
  open(p).change((list) => Stories.doneStory(list, gone, { by: "you", now: Date.now() }));
  assert.equal(p.say(LOWS).status, 0);
  assert.deepEqual(openLows(p).map((note) => note.list), [low, low]);
});

test("lows of a story in no track go to General's punch list", { timeout: 240000 }, (t) => {
  const p = reviewed(t, { tracked: false });
  const done = p.say(LOWS);
  assert.equal(done.status, 0, say(done));
  const [id] = byTitle(p, "Punch list: General");
  assert.deepEqual(openLows(p).map((note) => note.list), [id, id]);
});

test("a full track leaves the new punch list unfiled and still files the lows", { timeout: 240000 }, (t) => {
  const p = reviewed(t);
  const where = open(p), ids = [];
  where.change((list) => {
    let result = { status: 200, list };
    for (let n = 0; n < 59; n += 1) {
      result = Stories.addStory(result.list, { title: `filler ${n}` }, { by: "you", now: Date.now(), kinds: where.kinds, config: where.config });
      ids.push(result.item.id);
    }
    return { status: 200, list: result.list };
  });
  Tracks.write(where, (plan) => ({ plan: { ...plan, tracks: plan.tracks.map((track) => ({ ...track, stories: [1, ...ids] })) }, said: "" }));
  assert.equal(stories(p, "Cart").length, 60);
  const done = p.say(LOWS);
  assert.equal(done.status, 0, say(done));
  assert.equal(openLows(p).length, 2);
  assert.equal(stories(p, "Cart").length, 60);
});

test("a card naming another clone's story files nothing", { timeout: 240000 }, (t) => {
  const p = gating(t);
  p.cloneLetter();
  // no hook starts an agent on another clone's ref, so the card is the agent's own earlier fact
  require("../../scripts/story/facts").appendFact(path.join(p.state, "facts.jsonl"), { story: "b-1", kind: "agent-started", by: "hook", data: { agentId: "card-1", role: "card-reviewer" } });
  const done = command(p, "card-reviewer", "card-1", ["APPROVED", "--sha", p.head(), "--low", LOWS[0]]);
  assert.doesNotMatch(say(done), /unknown or empty flag/);
  assert.equal(punchLists(p).length, 0);
});

test("the session hand-off counts each file's open notes when printed and stores none of them", { timeout: 240000 }, (t) => {
  const p = reviewed(t);
  const done = p.say([LOWS[0], "scripts/cart.js: second low"]);
  assert.equal(done.status, 0, say(done));
  assert.equal(story(p, ["handoff", "session", "Next: the cart"]).status, 0);
  const counts = (n) => new RegExp(`scripts/cart\\.js\\D*\\b${n}\\b|\\b${n}\\b.*scripts/cart\\.js`);
  const shown = story(p, ["handoff", "session"]);
  assert.match(shown.stdout, counts(2));
  assert.doesNotMatch(shown.stdout, /second low/);
  assert.doesNotMatch(JSON.stringify(require("../../scripts/story/handoffs").readSession(open(p).dir)), /cart\.js/);
  const [{ id }] = punchLists(p);
  assert.equal(story(p, ["log", String(id), "--kind", "note", "scripts/cart.js: a third"]).status, 0);
  assert.match(story(p, ["handoff", "session"]).stdout, counts(3));
});
