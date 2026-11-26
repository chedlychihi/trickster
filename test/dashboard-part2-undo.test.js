// Dashboard part 2 (docs/specs/dashboard.md, "Spec values", Part 2, story #70): Undo of a stage move (the move
// answers `from` and `updatedAt`; the Undo posts them back as `expect`), and the client script's two removals.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { fixture, serve, ask, json, move, lib, ROOT } = require("./helpers/dashboard-live");

const story = (where, id) => where.store.read().items.find((one) => one.id === id);

test("undo: a move answers from and updatedAt; its Undo puts the story back at the end of its column, a second move by you", async (t) => {
  const where = fixture(t);
  const { addStory } = lib("story", "stories.js");
  where.store.change((list) => addStory(list, { title: "Later story", kind: "feature", stage: "todo", doneWhen: ["x"] }, { by: "you" }));
  const dashboard = await serve(t, where.main);
  const first = story(where, 1);
  const moved = json(await move(dashboard, 1, { stage: "spec", expect: first.updatedAt }));
  assert.equal(moved.from, first.stage);
  assert.equal(moved.updatedAt, story(where, 1).updatedAt);
  assert.equal(story(where, 1).stage, "spec");
  const undone = await move(dashboard, 1, { stage: moved.from, expect: moved.updatedAt });
  assert.equal(undone.status, 200, undone.body);
  const back = story(where, 1);
  assert.equal(back.stage, first.stage);
  assert.ok(back.order > story(where, 5).order, "at the end of its column");
  const log = back.stageLog.slice(-2);
  assert.deepEqual(log.map((entry) => [entry.stage, entry.by]), [["spec", "you"], [first.stage, "you"]]);
});

test("undo: after another change the Undo is 409 changed and the story is untouched; two Undos at once: one wins", async (t) => {
  const where = fixture(t);
  const dashboard = await serve(t, where.main);
  const { setStory } = lib("story", "stories.js");
  const moved = json(await move(dashboard, 1, { stage: "spec", expect: story(where, 1).updatedAt }));
  assert.ok(moved.updatedAt);
  where.store.change((list) => setStory(list, "1", { title: "Edited meanwhile" }, { by: "alice" }));
  const stale = await move(dashboard, 1, { stage: moved.from, expect: moved.updatedAt });
  assert.equal(stale.status, 409);
  assert.equal(json(stale).code, "changed");
  assert.equal(story(where, 1).stage, "spec", "untouched");
  const again = json(await move(dashboard, 3, { stage: "hold", expect: story(where, 3).updatedAt }));
  assert.ok(again.from, "answers from");
  const race = await Promise.all([1, 2].map(() => move(dashboard, 3, { stage: again.from, expect: again.updatedAt })));
  assert.deepEqual(race.map((answer) => answer.status).sort(), [200, 409]);
  assert.equal(race.map(json).find((one) => one.error).code, "changed");
  assert.equal(story(where, 3).stage, again.from);
});

test("undo: a removed story is 404, a bad stage 400, no start token 403", async (t) => {
  const where = fixture(t);
  const dashboard = await serve(t, where.main);
  const { removeStory } = lib("story", "stories.js");
  const known = story(where, 1);
  assert.equal((await move(dashboard, 1, { stage: "flying", expect: known.updatedAt })).status, 400);
  const open = `http://127.0.0.1:${dashboard.address().port}`;
  const bare = await ask(dashboard, "/api/stories/1/stage", { method: "POST", origin: open, body: { stage: "spec", expect: known.updatedAt } });
  assert.equal(bare.status, 403);
  assert.equal(story(where, 1).stage, known.stage);
  assert.ok(json(await move(dashboard, 1, { stage: "spec", expect: known.updatedAt })).from, "a move with the token answers from");
  where.store.change((list) => removeStory(list, "1"));
  assert.equal((await move(dashboard, 1, { stage: known.stage, expect: known.updatedAt })).status, 404);
});

test("client.js never reloads the page or alerts (the live layer replaces both)", () => {
  const code = fs.readFileSync(path.join(ROOT, "scripts", "dashboard", "assets", "client.js"), "utf8");
  assert.doesNotMatch(code, /location\.reload|\balert\s*\(/);
});
