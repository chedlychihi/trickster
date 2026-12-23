// The To do column's order (docs/specs/new-dashboard.md value 5, owner 14-12, #939): the server works it out once and sends it in `plan.todo`:
// the first six of orderOf (#1160, the one order status and nextList use), then each track by its place in the tracks, then the stories without a track.
const test = require("node:test");
const assert = require("node:assert/strict");
const { statusProject } = require("../helpers/status-band");
const { serve, stateOf, add, legacyMove, lib } = require("../helpers/new-board-sample");

/** The fixture project with a track "Late" holding eight new To do stories; the four loose To do stories of the fixture stay without a track */
function project(t) {
  const where = statusProject(t);
  const tracks = lib("story", "tracks.js");
  const done = tracks.write(where.store, (plan, list) => tracks.VERBS.add({ words: ["Late"], direction: "go", now: Date.now() }, plan, list));
  assert.ok(!done.error && !done.stateError, `fixture: the track: ${done.error}`);
  const late = Array.from({ length: 8 }, (_, at) => add(where, { title: `Late ${at + 1}`, kind: "chore" }, "late").id);
  return { where, late };
}
/** the owner puts these first in the one order, the first named on top (#1191) */
function lead(where, ids) {
  const { move } = require("../../scripts/story/one-list");
  for (const id of [...ids].reverse()) {
    const done = where.store.change((list) => move(list, id, { first: true }), { why: "fixture" });
    assert.equal(done.status, 200, JSON.stringify(done.error));
  }
}
const groups = (todo) => todo.map((one) => one.group).filter((group, at, all) => all.indexOf(group) === at);

test("plan.todo: the planner's six next stories first, then each track in the tracks' order, then the stories without a track", { timeout: 120000 }, async (t) => {
  const { where, late } = project(t);
  lead(where, [10, ...late]);
  const state = await stateOf(await serve(t, where.main));
  const todo = state.plan.todo;
  assert.deepEqual(groups(todo), ["next", "late", "other"], "Speed's only To do story stands in Next: no Speed group");
  assert.equal(todo.filter((one) => one.group === "next").length, 6, "Next in the plan is the first six of orderOf");
  assert.deepEqual(todo.filter((one) => one.group === "next").map((one) => one.id), [10, ...late.slice(0, 5)], "the list's first six: story 10, moved on top, then the track's stories");
  assert.deepEqual(todo.filter((one) => one.group === "late").map((one) => one.id), late.slice(5), "the rest of the track, in order");
  assert.deepEqual(todo.filter((one) => one.group === "other").map((one) => one.id), [1, 4, 11, 13, 2, 3], "the stories without a track stand last, under Other, in the list's order");
  assert.ok(state.plan.tracks.some((track) => track.id === "late"), "the group's id is a track of the plan, so the page can name it");
});

test("plan.todo: the stories on top of the list come first in the list's own order; a part stands in its main story's track", { timeout: 120000 }, async (t) => {
  const { where, late } = project(t);
  const part = add(where, { title: "A part", kind: "chore", parent: late[7] }).id;
  lead(where, [late[5], 10, late[0]]);
  const todo = (await stateOf(await serve(t, where.main))).plan.todo;
  assert.deepEqual(todo.filter((one) => one.group === "next").map((one) => one.id).slice(0, 3), [late[5], 10, late[0]], "the top of the list first, in its order");
  assert.equal(todo.find((one) => one.id === part).group, "late");
  assert.ok(!todo.some((one) => one.id === 10 && one.group === "other"), "a story stands once");
});

test("plan.todo: a story that leaves To do leaves the list; the stories behind it move up", { timeout: 120000 }, async (t) => {
  const { where, late } = project(t);
  lead(where, [10, ...late]);
  const dashboard = await serve(t, where.main);
  assert.equal((await stateOf(dashboard)).plan.todo.length, 15);
  legacyMove(where.store, late[0], "done");
  const todo = (await stateOf(dashboard)).plan.todo;
  assert.equal(todo.length, 14);
  assert.ok(!todo.some((one) => one.id === late[0]), "the finished story is not in the list");
  assert.equal(todo.filter((one) => one.group === "next").length, 6, "the next stories are six again: one from the track moved up");
  assert.deepEqual(todo.filter((one) => one.group === "late").map((one) => one.id), late.slice(6));
});

test("todoOrder reads the spec sources (git) once for two polls with nothing changed; the guard is the cache, checked before the work", { timeout: 120000 }, (t) => {
  const { where } = project(t);
  const specs = lib("story", "specs.js"), { todoOrder } = lib("dashboard", "new", "state.js");
  const real = specs.specSources;
  let calls = 0, budget;
  specs.specSources = (...args) => { calls += 1; budget = args[2]?.budgetMs; return real(...args); };
  t.after(() => { specs.specSources = real; });
  const state = () => ({ store: where.store, list: where.store.read(), config: where.store.config });
  const ids = state().list.items.filter((item) => item.stage === "todo").map((item) => item.id);
  const first = todoOrder(state(), ids), second = todoOrder(state(), ids);
  assert.equal(calls, 1, "the second poll came from the cache: no git");
  assert.ok(Number.isFinite(budget), "the git calls of a miss share a deadline (budgetMs)");
  assert.deepEqual(second, first);
  assert.equal(todoOrder(state(), ids.slice(1)).length, ids.length - 1);
  assert.equal(calls, 2, "a change of the To do ids is a miss");
});
