// Story management, "Done when" on every story (docs/specs/story-management.md, Flow 3 and Migration; owner 25-11): a
// story in To do may have none yet, but can't leave To do without it; one already past To do without it (an old
// story) is a needs-you line, never stopped mid-build. The migration's own Done-when round is the orchestrator's
// question to the owner (skill text, PR 3): not a code path, so not tested here. Each variant goes through the
// function the spec extends (setStory, needsYou, the story CLI).
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { ROOT } = require("./helpers/project");
const { storyProject } = require("./helpers/story-mgmt");

const lib = (dir, name) => require(path.join(ROOT, "scripts", dir, `${name}.js`));
const NOW = Date.parse("2026-11-25T10:00:00.000Z");
const listOf = (...stories) => stories.reduce((list, fields) => {
  const done = lib("story", "stories").addStory(list, fields, { by: "claude", now: NOW });
  assert.ok(done.list, done.error);
  return done.list;
}, lib("story", "stories").emptyList());
const config = () => lib("lib", "config").withDefaults({ version: 1, trickster: require("./helpers/project").PIN });
const line = (stories) => lib("story", "needs-you").needsYou({ stories, config: config() }).line;

test("leaving To do: a story without Done when is refused naming it, with Done when it moves, to do stays allowed", () => {
  const { setStory } = lib("story", "stories");
  const list = listOf({ title: "Bare" }, { title: "Ready", doneWhen: ["A buyer can pay"] });
  for (const fields of [{ stage: "spec" }, { stage: "tests" }, { next: true }]) {
    const refused = setStory(list, 1, fields, { now: NOW + 1000 });
    assert.equal(refused.status, 400, JSON.stringify(fields));
    assert.match(refused.error, /done when/i);
  }
  assert.ok(setStory(list, 1, { title: "Bare, renamed" }, { now: NOW + 1000 }).list, "a story staying in To do changes freely");
  const moved = setStory(list, 2, { stage: "spec" }, { now: NOW + 1000 });
  assert.ok(moved.list, moved.error);
  assert.equal(moved.item.stage, "spec");
});

test("needs-you: a story past To do without Done when is a line; with it, in To do, in the Inbox or Done it is not", () => {
  assert.match(line(listOf({ title: "Old build", stage: "tests" }).items), /done when/i);
  assert.match(line(listOf({ title: "Old look", stage: "look" }).items), /1\b.*done when|done when.*\b1\b/i);
  assert.match(line(listOf({ title: "A", stage: "spec" }, { title: "B", stage: "checks" }).items), /2\b.*done when|done when.*\b2\b/i);
  assert.doesNotMatch(line(listOf({ title: "Fine", stage: "tests", doneWhen: ["It builds"] }).items), /done when/i);
  assert.doesNotMatch(line(listOf({ title: "Todo" }, { title: "Idea", stage: "inbox" }).items), /done when/i, "To do and the Inbox may still lack it");
  const done = lib("story", "stories").doneStory(listOf({ title: "Gone", stage: "tests" }), 1, { now: NOW + 1000 });
  assert.doesNotMatch(line(done.list.items), /done when/i, "a Done story is not asked for it");
});

test("journey: the story CLI refuses a move out of To do without Done when, and the orchestrator line asks for an old story's", (t) => {
  const p = storyProject(t);
  p.ok("add", "Bare story");
  p.ok("add", "Ready story", "--done-when", "It works");
  const bare = p.run("set", String(p.id("Bare story")), "--stage", "spec");
  assert.equal(bare.status, 1, `expected a refusal, got exit ${bare.status}`);
  assert.match(bare.stderr, /done when/i);
  assert.equal(p.item(p.id("Bare story")).stage, "todo", "nothing saved");
  p.ok("set", String(p.id("Ready story")), "--stage", "spec");
  assert.equal(p.item(p.id("Ready story")).stage, "spec");
  p.ok("add", "Old build", "--stage", "tests"); // a story an older list already had past To do
  const out = p.run("orchestrate");
  assert.equal(out.status, 0, out.stderr);
  assert.match(out.stdout.split("\n").find((one) => /Needs you: /.test(one)) || "", /done when/i);
});
