// Story management, "Done when" on every story (docs/specs/story-management.md, Flow 3 and Migration; owner 25-11): a
// story in To do may have none yet, but can't leave To do without it; one already past To do without it (an old
// story) is a needs-you line, never stopped mid-build. The migration's own Done-when round is the orchestrator's
// question to the owner (skill text, PR 3): not a code path, so not tested here. Each variant goes through the
// function the spec extends (setStory, needsYou, the story CLI).
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { ROOT } = require("../helpers/project");
const { storyProject } = require("../helpers/story-mgmt");

const lib = (dir, name) => require(path.join(ROOT, "scripts", dir, `${name}.js`));
const NOW = Date.parse("2026-11-25T10:00:00.000Z");
// a stage is derived since #438 Fix 7: a story "in tests" is a raw item carrying the old stage word, as an older list holds it
const listOf = (...stories) => stories.reduce((list, { stage, ...fields }) => {
  const done = lib("story", "stories").addStory(list, fields, { by: "claude", now: NOW });
  assert.ok(done.list, done.error);
  return stage ? { ...done.list, items: done.list.items.map((one) => (one.id === done.item.id ? { ...one, stage } : one)) } : done.list;
}, lib("story", "stories").emptyList());
const config = () => lib("lib", "config").withDefaults({ version: 1, trickster: require("../helpers/project").PIN });
const line = (stories) => lib("story", "needs-you").needsYou({ stories, config: config() }).line;

// #438 Fix 7: no typed move leaves To do (the stage follows the branch and the PR), so the gate "can't leave To do without Done
// when" has no move to stop: the two stage words are refused for everyone, a story in To do changes freely, and a story already
// in work without Done when is the needs-you line of the next test.
test("leaving To do: a typed stage move to spec or tests is refused whatever the story holds; a story staying in To do changes freely", () => {
  const { setStory } = lib("story", "stories");
  const list = listOf({ title: "Bare" }, { title: "Ready", doneWhen: ["A buyer can pay"] });
  for (const id of [1, 2]) for (const fields of [{ stage: "spec" }, { stage: "tests" }]) {
    const refused = setStory(list, id, fields, { now: NOW + 1000 });
    assert.equal(refused.status, 400, JSON.stringify(fields));
    assert.match(refused.error, /stage is one of/i);
  }
  assert.ok(setStory(list, 1, { title: "Bare, renamed" }, { now: NOW + 1000 }).list, "a story staying in To do changes freely");
  assert.ok(setStory(list, 2, { stage: "todo" }, { now: NOW + 1000 }).list, "to do stays allowed");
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

test("journey: the story CLI has no --stage move out of To do, and an old story in work still counts for Done when", (t) => {
  const p = storyProject(t);
  p.ok("add", "Bare story");
  p.ok("add", "Ready story", "--done-when", "It works");
  for (const title of ["Bare story", "Ready story"]) {
    const refused = p.run("set", String(p.id(title)), "--stage", "spec");
    assert.equal(refused.status, 1, `expected a refusal, got exit ${refused.status}`);
    assert.match(refused.stderr, /--stage is removed/);
    assert.equal(p.item(p.id(title)).stage, "todo", "nothing saved");
  }
  p.ok("add", "Old build");
  require("../helpers/stage-moves").legacyMove(lib("story", "store").openStore(p.main), p.id("Old build"), "tests"); // a story in work: its branch is ahead
  // #698 part 2: orchestrate no longer prints the counts line; the rule is read from its function
  const store = lib("story", "store").openStore(p.main);
  assert.match(lib("story", "needs-you").needsYou({ stories: store.read().items, config: store.config }).line, /done when/i);
});
