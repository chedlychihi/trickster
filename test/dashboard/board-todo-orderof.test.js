// Journey board-todo-orderof (#1160, R6, on the columns of #965, docs/specs/board-stages-rest.md "Groups in To do"): the Board's To do column
// follows the one order of `orderOf` (scripts/story/next-list.js). "Next in the plan" is the first 6, then the rest under "Later"; To do cards
// have no description line. Case limit 20 s, about 3x one case inside the check's parallel lanes.
// A real server over a temp project (spaces, non-ASCII letters); the built page in a page without a browser.
const test = require("node:test");
const assert = require("node:assert/strict");
const { statusProject } = require("../helpers/status-band");
const { drawLine } = require("../helpers/dashboard-live");
const { board, words, patch, serve, stateOf, add, lib, sample } = require("../helpers/new-board-sample");

const todoColumn = '[data-column="todo"]';
const addTrack = (where, name) => {
  const tracks = lib("story", "tracks.js");
  const done = tracks.write(where.store, (plan, list) => tracks.VERBS.add({ words: [name], direction: "go", now: Date.now() }, plan, list));
  assert.ok(!done.error && !done.stateError, `fixture: the track ${name}: ${done.error}`);
};

/** The fixture project with a track "Late" of eight new To do stories and a track "Quick" of two; they stand first in the list, Quick before Late, above the line: ten To do stories */
function project(t) {
  const where = statusProject(t);
  addTrack(where, "Late");
  addTrack(where, "Quick");
  const late = Array.from({ length: 8 }, (_, at) => add(where, { title: `Late ${at + 1}`, kind: "chore" }, "late").id);
  const quick = Array.from({ length: 2 }, (_, at) => add(where, { title: `Quick ${at + 1}`, kind: "chore" }, "quick").id);
  drawLine(where.store, [...quick, ...late], { name: "Now", goal: "", at: new Date().toISOString() });
  return { where, late, quick };
}
const todoOf = async (dashboard) => {
  const state = await stateOf(dashboard);
  return Object.entries(state.views).filter(([, one]) => one.stage === "todo").map(([id, one]) => ({ id: Number(id), ...one }));
};
const next = (todo) => todo.filter((one) => one.group === "next").sort((a, b) => a.place - b.place).map((one) => one.id);
const ordered = (where) => lib("story", "next-list.js").orderOf({ list: where.store.read() });

test("ten To do stories above the line: Next in the plan holds the first six, the other four are Later", { timeout: 20000 }, async (t) => {
  const { where, late, quick } = project(t);
  const todo = await todoOf(await serve(t, where.main));
  assert.deepEqual(next(todo), [...quick, ...late.slice(0, 4)], "the first six of the plan's order");
  for (const id of late.slice(4)) assert.equal(todo.find((one) => one.id === id).group, "later");
});

test("the To do order is the list's: a story moved first is the first card", { timeout: 20000 }, async (t) => {
  const { where, late } = project(t);
  drawLine(where.store, [late[7]], { name: "Now", goal: "", at: new Date().toISOString() });
  const todo = await todoOf(await serve(t, where.main));
  assert.equal(ordered(where)[0], late[7], "fixture: orderOf places the moved story first");
  assert.equal(next(todo)[0], late[7]);
});

test("the page draws Next in the plan first, its cards in orderOf's order, and no track heading", { timeout: 20000 }, async (t) => {
  const { where, late, quick } = project(t);
  const idea = add(where, { title: "An idea", kind: "chore" }, undefined, true).id;
  patch(where, idea, { inbox: true });
  const page = await board(t, await serve(t, where.main));
  const drawn = page.$$(`${todoColumn} [data-card], ${todoColumn} [data-idea]`);
  const kinds = drawn.map((el) => (el.getAttribute("data-idea") ? "idea" : "card"));
  assert.ok(kinds.lastIndexOf("card") < kinds.indexOf("idea"), "the ideas stand after every card of the column");
  assert.ok(drawn.some((el) => el.getAttribute("data-idea") === String(idea)));
  const cardIds = page.$$(`${todoColumn} [data-card]`).map((card) => Number(card.getAttribute("data-card")));
  assert.deepEqual(cardIds.slice(0, 6), [...quick, ...late.slice(0, 4)]);
  const heads = page.$$(`${todoColumn} [data-group]`);
  assert.match(words(heads[0]), /^Next in the plan/);
  assert.ok(heads.every((head) => ["next", "loose", "later", "hold"].includes(head.getAttribute("data-group"))), "no heading of a track");
});

test("no card has a description line, in To do or past it (#965)", { timeout: 20000 }, async (t) => {
  const { where } = sample(t);
  patch(where, 3, { details: "A builder works on it. Then more words." });
  const page = await board(t, await serve(t, where.main));
  assert.ok(page.$('[data-column="todo"] [data-card="1"]'), "fixture: story 1 is a To do card with details");
  assert.ok(!page.$('[data-card="1"] [data-card-about]'), "a To do card shows no description line");
  assert.doesNotMatch(words(page.$('[data-column="building"] [data-card="3"]')), /A builder works on it/, "nor a Building card");
});
