// The To do column's order (docs/specs/new-dashboard.md value 5, owner 14-12, #939): the server works it out once and sends it in `plan.todo`:
// what the plan does next first (the planner's path), then each track by its place in the tracks, then the stories without a track.
const test = require("node:test");
const assert = require("node:assert/strict");
const { statusProject } = require("../helpers/status-band");
const { serve, stateOf, add, legacyMove, lib } = require("../helpers/new-board-sample");

/** The fixture project with a track "Late" holding eight new To do stories; the four loose To do stories of the fixture stay without a track */
function project(t) {
  const where = statusProject(t);
  const late = Array.from({ length: 8 }, (_, at) => add(where, { title: `Late ${at + 1}`, kind: "chore" }).id);
  const tracks = lib("story", "tracks.js");
  const done = tracks.write(where.store, (plan, list) => tracks.VERBS.add({ words: ["Late", ...late], direction: "go", now: Date.now() }, plan, list));
  assert.ok(!done.error && !done.stateError, `fixture: the track: ${done.error}`);
  return { where, late };
}
const groups = (todo) => todo.map((one) => one.group).filter((group, at, all) => all.indexOf(group) === at);

test("plan.todo: the planner's six next stories first, then each track in the tracks' order, then the stories without a track", { timeout: 120000 }, async (t) => {
  const { where, late } = project(t);
  const state = await stateOf(await serve(t, where.main));
  const todo = state.plan.todo;
  assert.deepEqual(groups(todo), ["next", "speed", "late", "other"]);
  assert.equal(todo.filter((one) => one.group === "next").length, 6, "the planner's path is six stories long");
  assert.deepEqual(todo.filter((one) => ["next", "late"].includes(one.group)).map((one) => one.id), late, "the track's stories, in the planner's order");
  assert.deepEqual(todo.filter((one) => one.group === "late").map((one) => one.id), late.slice(6));
  assert.deepEqual(todo.filter((one) => one.group === "other").map((one) => one.id), [4, 11, 13, 1, 2, 3], "the fixture's loose stories stand last, under Other; the three main stories the planner leaves out come after the ranked ones");
  assert.ok(state.plan.tracks.some((track) => track.id === "late"), "the group's id is a track of the plan, so the page can name it");
});

test("plan.todo: an open plan's stories come first in the plan's own order; a part stands in its main story's track", { timeout: 120000 }, async (t) => {
  const { where, late } = project(t);
  const part = add(where, { title: "A part", kind: "chore", parent: late[7] }).id;
  where.store.change((list) => ({ list: { ...list, batch: { name: "Now", goal: "", at: new Date().toISOString(), ids: [late[5], 10, late[0]] } } }));
  const todo = (await stateOf(await serve(t, where.main))).plan.todo;
  assert.deepEqual(todo.filter((one) => one.group === "next").map((one) => one.id), [late[5], 10, late[0]]);
  assert.equal(todo.find((one) => one.id === part).group, "late");
  assert.ok(!todo.some((one) => one.id === 10 && one.group === "other"), "a story stands once");
});

test("plan.todo: a story that leaves To do leaves the list; the stories behind it move up", { timeout: 120000 }, async (t) => {
  const { where, late } = project(t);
  const dashboard = await serve(t, where.main);
  assert.equal((await stateOf(dashboard)).plan.todo.length, 15);
  legacyMove(where.store, late[0], "done");
  const todo = (await stateOf(dashboard)).plan.todo;
  assert.equal(todo.length, 14);
  assert.ok(!todo.some((one) => one.id === late[0]), "the finished story is not in the list");
  assert.equal(todo.filter((one) => one.group === "next").length, 6, "the next stories are six again: one from the track moved up");
  assert.deepEqual(todo.filter((one) => one.group === "late").map((one) => one.id), late.slice(7));
});
