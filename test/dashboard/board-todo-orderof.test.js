// Journey board-todo-orderof (docs/specs/tracks-tidy.md Part C, #1160, R6; target docs/specs/pictures/tracks-open-2b.png): the Board's To do column is built
// Case limits: 20 s, about 3x the 6-7 s each case took inside the check's parallel lanes (1-1.5 s alone); the css case reads one file (1 ms) and has 500 ms.
// from `orderOf` (scripts/story/next-list.js), the one order `story status` and `nextList` use. `Next in the plan` is the first 6 To do stories, then each
// track's To do stories in order, then Other; a track whose stories all stand in Next has no heading; To do cards have no description line.
// A real server over a temp project (spaces, non-ASCII letters); the built page in a page without a browser.
const test = require("node:test");
const assert = require("node:assert/strict");
const { statusProject } = require("../helpers/status-band");
const { board, words, patch, serve, stateOf, add, lib, sample } = require("../helpers/new-board-sample");

const todoColumn = '[data-column="todo"]';
const addTrack = (where, name) => {
  const tracks = lib("story", "tracks.js");
  const done = tracks.write(where.store, (plan, list) => tracks.VERBS.add({ words: [name], direction: "go", now: Date.now() }, plan, list));
  assert.ok(!done.error && !done.stateError, `fixture: the track ${name}: ${done.error}`);
};
const setBatch = (where, ids) => where.store.change((list) => ({ list: { ...list, batch: { name: "Now", goal: "", at: new Date().toISOString(), ids } } }));

/** The fixture project with a track "Late" of eight new To do stories and a track "Quick" of two; the plan's batch names Quick first, then Late: ten To do stories */
function project(t) {
  const where = statusProject(t);
  addTrack(where, "Late");
  addTrack(where, "Quick");
  const late = Array.from({ length: 8 }, (_, at) => add(where, { title: `Late ${at + 1}`, kind: "chore" }, "late").id);
  const quick = Array.from({ length: 2 }, (_, at) => add(where, { title: `Quick ${at + 1}`, kind: "chore" }, "quick").id);
  setBatch(where, [...quick, ...late]);
  return { where, late, quick };
}
const groupOf = (todo, group) => todo.filter((one) => one.group === group).map((one) => one.id);

/** orderOf over the inputs `status` and `nextList` use: the To do stories of the Board in its order (the Board's To do is the ids of plan.todo) */
function orderedTodo(where, ids) {
  const { orderOf } = lib("story", "next-list.js"), { readPlan, localFacts } = lib("story", "tracks.js");
  const { specSources } = lib("story", "specs.js"), { knobsOf } = lib("story", "planner.js");
  const store = where.store, list = store.read();
  const order = orderOf({ list, plan: readPlan(store.dir), facts: localFacts(store), config: store.config, clone: store.clone(), specs: specSources(store, list.items), planKnobs: knobsOf({ store }) });
  return order.filter((id) => ids.includes(id));
}

test("a batch of ten To do stories: Next in the plan holds the first six, the other four stand in their tracks, a track fully in Next has no group", { timeout: 20000 }, async (t) => {
  const { where, late, quick } = project(t);
  const todo = (await stateOf(await serve(t, where.main))).plan.todo;
  assert.deepEqual(groupOf(todo, "next"), [...quick, ...late.slice(0, 4)], "the first six of the plan's order, the cap of 6 is only here");
  assert.deepEqual(groupOf(todo, "late"), late.slice(4), "the rest of the batch stands in its track, in order");
  assert.ok(!todo.some((one) => one.group === "quick"), "Quick has no story left after Next: no group, so no heading");
  assert.equal(new Set(todo.map((one) => one.id)).size, todo.length, "a story stands once");
});

test("the To do order is orderOf's: a typed step puts its story first, then every group keeps orderOf's order", { timeout: 20000 }, async (t) => {
  const { where, late } = project(t);
  const tracks = lib("story", "tracks.js");
  const done = tracks.write(where.store, (plan) => ({ plan: { ...plan, goal: { ...plan.goal, steps: [{ text: "Pull the last one first", story: late[7] }] } } }));
  assert.ok(!done.error, `fixture: the typed step: ${done.error}`);
  const todo = (await stateOf(await serve(t, where.main))).plan.todo;
  const expected = orderedTodo(where, todo.map((one) => one.id));
  assert.equal(expected[0], late[7], "fixture: orderOf places the step's story first");
  assert.deepEqual(todo[0], { id: late[7], group: "next" }, "the Board's first card is the typed step's story");
  assert.deepEqual(groupOf(todo, "next"), expected.slice(0, 6), "Next in the plan is the first six of orderOf");
  for (const group of new Set(todo.map((one) => one.group))) {
    if (group === "next") continue;
    assert.deepEqual(groupOf(todo, group), expected.filter((id) => groupOf(todo, group).includes(id)), `group ${group} keeps orderOf's order`);
  }
});

test("the page draws Next in the plan, then the track's group, cards in plan.todo order and none for the full track", { timeout: 20000 }, async (t) => {
  const { where, late, quick } = project(t);
  const dashboard = await serve(t, where.main);
  const state = (await stateOf(dashboard)).plan.todo;
  const page = await board(t, dashboard);
  const cardIds = () => page.$$(`${todoColumn} [data-card]`).map((card) => Number(card.getAttribute("data-card")));
  for (let guard = 0; guard < 10 && page.$(`${todoColumn} .more`); guard++) { // the column draws five first: Show more until every To do card is there
    const before = cardIds().length;
    page.$(`${todoColumn} .more`).click();
    await page.until(() => cardIds().length > before, 6000, "more To do cards");
  }
  const heads = page.$$(`${todoColumn} [data-group]`).filter((head) => head.getAttribute("data-group") !== "ideas");
  assert.equal(words(heads[0]), "Next in the plan");
  assert.ok(!heads.some((head) => head.getAttribute("data-group") === "quick"), "no heading for a track whose stories all stand in Next");
  const lateHead = heads.find((head) => head.getAttribute("data-group") === "late");
  assert.ok(lateHead, "a heading for the track with stories after Next");
  assert.deepEqual(cardIds().slice(0, state.length), state.map((one) => one.id), "the cards stand in the order the server sent (the New ideas follow)");
  const ids = cardIds();
  assert.equal(heads.filter((head) => head.getAttribute("data-group") === "next").length, 1, "one Next heading");
  assert.ok(ids.indexOf(quick[0]) < ids.indexOf(late[4]) && ids.indexOf(late[3]) < ids.indexOf(late[4]), "the track's cards come after the sixth Next card");
});

test("To do cards have no description line; a card in another column keeps its first sentence", { timeout: 20000 }, async (t) => {
  const { where } = sample(t);
  patch(where, 3, { details: "A builder works on it. Then more words." });
  const page = await board(t, await serve(t, where.main));
  assert.ok(page.$('[data-column="todo"] [data-card="1"]'), "fixture: story 1 is a To do card with details");
  assert.ok(!page.$('[data-card="1"] [data-card-about]'), "a To do card shows no description line");
  assert.equal(words(page.$('[data-column="building"] [data-card="3"] [data-card-about]')), "A builder works on it.", "a Building card keeps it");
});

test("each To do heading carries its right-hand label as in tracks-open-2b.png: first 6 of N, k more · plan order, no track", { timeout: 20000 }, async (t) => {
  const { where } = project(t);
  const dashboard = await serve(t, where.main);
  const todo = (await stateOf(dashboard)).plan.todo;
  const page = await board(t, dashboard);
  while (page.$(`${todoColumn} .more`)) page.$(`${todoColumn} .more`).click(); // the column draws five first
  const head = (group) => page.$(`${todoColumn} [data-group="${group}"]`);
  assert.equal(head("next").getAttribute("data-label"), `first 6 of ${todo.length}`);
  assert.equal(head("late").getAttribute("data-label"), `${groupOf(todo, "late").length} more · plan order`);
  assert.equal(words(head("late")), "Late", "the label is not part of the heading's text");
  if (groupOf(todo, "other").length) assert.equal(head("other").getAttribute("data-label"), "no track");
  assert.ok(!head("ideas")?.getAttribute("data-label"), "New ideas has no label");
});

test("the built css draws a To do heading as tracks-open-2b does: 11px uppercase, full-width line, 6px top, title in the text colour, Next sticky in the accent, label mono and not uppercase", { timeout: 500 }, () => { // one file read, measured 1 ms
  const css = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "..", "scripts", "dashboard", "assets", "app.css"), "utf8").replace(/\s+/g, "");
  const rule = (selector) => css.match(new RegExp(`${selector.replace(/\s+/g, "").replace(/[.[\]=:()]/g, "\\$&")}\\{([^}]*)\\}`))?.[1] || "";
  const head = rule(".gh");
  for (const part of ["font-size:11px", "text-transform:uppercase", "letter-spacing:.05em", "border-bottom:1pxsolidvar(--line)", "height:24px", "margin-top:6px", "padding:02px"]) assert.ok(head.includes(part), `.gh has ${part}`);
  assert.ok(!/margin:12px/.test(head) && !/margin:[^;]*2px/.test(head), ".gh has no side or bottom margin: the line runs full width");
  assert.ok(rule(".gh b").includes("color:var(--text)") && rule(".gh b").includes("font-weight:600"), "the title is in the text colour, 600");
  assert.ok(head.includes("font-weight:600"), ".gh keeps weight 600 for every heading");
  assert.ok(rule(".gh-big").includes("margin:12px2px2px"), "the big-group heading keeps its old margin");
  const sticky = rule(".gh.n");
  for (const part of ["position:sticky", "top:-2px", "z-index:2", "background:var(--main)", "margin-top:0", "height:28px", "padding-top:4px"]) assert.ok(sticky.includes(part), `.gh.n has ${part}`);
  assert.ok(rule(".gh.n b").includes("color:var(--accent)"), "the Next title is in the accent");
  assert.ok(/text-transform:none/.test(rule(".gh[data-label]:after")), "the label is not uppercase");
  const jsx = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "..", "scripts", "dashboard", "assets", "app.js"), "utf8");
  assert.ok(/gh n/.test(jsx), "the Next heading carries the class n");
});
