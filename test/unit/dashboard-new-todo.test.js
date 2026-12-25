// The To do column's order (docs/specs/board-stages-rest.md, "Groups in To do"; #965): the record of each story (`views`) carries its place
// and group, from the one order status and nextList use (#1160). The state sends no `plan.todo` and no `placed`.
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
const todoOf = (state) => Object.entries(state.views).filter(([, one]) => one.stage === "todo").map(([id, one]) => ({ id: Number(id), ...one }));
const next = (state) => todoOf(state).filter((one) => one.group === "next").sort((a, b) => a.place - b.place).map((one) => one.id);

test("views: the first six of the order are Next, the rest of To do stand in another group; no plan.todo and no placed", { timeout: 120000 }, async (t) => {
  const { where, late } = project(t);
  lead(where, [10, ...late]);
  const state = await stateOf(await serve(t, where.main));
  assert.deepEqual(next(state), [10, ...late.slice(0, 5)], "story 10, moved on top, then the track's stories");
  for (const id of late.slice(5)) assert.equal(todoOf(state).find((one) => one.id === id).group, "later");
  assert.deepEqual([state.plan.todo, state.placed], [undefined, undefined]);
});

test("views: a story that leaves To do leaves the places; the stories behind it move up", { timeout: 120000 }, async (t) => {
  const { where, late } = project(t);
  lead(where, [10, ...late]);
  const dashboard = await serve(t, where.main);
  assert.equal(todoOf(await stateOf(dashboard)).length, 15);
  legacyMove(where.store, late[0], "done");
  const state = await stateOf(dashboard);
  assert.equal(todoOf(state).length, 14);
  assert.deepEqual(next(state), [10, ...late.slice(1, 6)], "one from the track moved up");
});
