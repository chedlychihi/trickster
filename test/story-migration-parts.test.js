// #438 Fix 1, the state migration (docs/specs/workflow-simplify.md "Migration", config format 8 `state(dir)`): a story with
// `parts`, `link.part` or `mergedPrs` becomes a main with a Done child per merged PR, the live child (it keeps its id,
// steps, log and link) and a To-do child per part to come; with no live link the story is the main; a story already
// under a main nests no main; a second run changes no byte; a backup is kept. Effects on stories.json only.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { migrating, story, AT } = require("./helpers/simplify");

const T = { timeout: 120000 };
/** An old-model story: a stage and a stage log, the fields Fix 1 removes on top */
const old = (id, fields = {}) => story(id, { stage: "todo", stageLog: [{ stage: "todo", at: AT, by: "you" }], ...fields });
const mains = (list) => list.items.filter((one) => one.level === "main");
const kids = (list, id) => list.items.filter((one) => one.parent === id);

const CART = old(1, { title: "Cart é", stage: "building", parts: 3, mergedPrs: [10], link: { pr: 12, branch: "feature/cart", part: true },
  doneWhen: ["checkout works", "receipt prints"], details: "The cart ü", tag: "shop", size: "L", milestone: "M1", route: { path: "normal", by: "owner", why: "x" },
  steps: [{ id: 1, type: "todo", text: "Wire the cart", done: false, at: AT, addedAt: AT, stage: "building" }], nextStep: 2,
  log: [{ at: AT, by: "you", type: "note", text: "kept in the log" }] });

test("parts 3 with one merged and one live PR: a main, a Done child, the live child, a To-do child", T, (t) => {
  const p = migrating(t, [CART, old(5, { title: "Waits é", after: [{ id: 1 }] })]);
  const printed = p.migrate();
  const list = p.list();
  const [made] = mains(list).filter((one) => one.id !== 1);
  assert.ok(made, "a new main");
  assert.equal(made.title, "Cart é");
  assert.deepEqual([made.doneWhen, made.details, made.tag, made.size, made.milestone], [["checkout works", "receipt prints"], "The cart ü", "shop", "L", "M1"]);
  const live = list.items.find((one) => one.id === 1);
  assert.equal(live.parent, made.id, "the live story stays the child that owns the PR");
  assert.equal(live.link.pr, 12);
  assert.equal(live.link.part, undefined);
  assert.deepEqual([live.parts, live.mergedPrs], [undefined, undefined]);
  assert.deepEqual(live.doneWhen ?? [], [], "the Done-when lines moved to the main");
  assert.equal(live.steps.length, 1, "its steps stay");
  assert.equal(live.log.some((entry) => entry.text === "kept in the log"), true, "its log stays");
  const done = kids(list, made.id).find((one) => one.title === "Cart é (part 1)");
  assert.ok(done, "a Done child for the merged PR");
  assert.deepEqual([done.link.pr, done.resolution?.kind], [10, "done"]);
  const todo = kids(list, made.id).find((one) => one.title === "Cart é (part 3)");
  assert.ok(todo, "a To-do child for the part to come");
  assert.deepEqual([todo.steps.length, todo.doneWhen ?? [], todo.resolution ?? null], [0, [], null]);
  assert.equal(kids(list, made.id).length, 3);
  assert.deepEqual(list.items.find((one) => one.id === 5).after, [{ id: 1 }], "a story waiting on it keeps the live child's id");
  assert.match(printed, /#1\b/, "each change is a printed line");
});

test("a second run changes no byte", T, (t) => {
  const p = migrating(t, [CART]);
  p.migrate();
  const once = p.raw();
  p.migrate();
  assert.equal(p.raw(), once);
});

test("keeps stories.json.before-parts.bak, the list as it was", T, (t) => {
  const p = migrating(t, [CART]);
  const before = p.raw();
  p.migrate();
  assert.equal(fs.readFileSync(path.join(p.state, "stories.json.before-parts.bak"), "utf8"), before);
});

test("no live link: the story itself becomes the main, with its steps and log, and gets the Done and To-do children", T, (t) => {
  const search = old(2, { title: "Search ü", parts: 2, mergedPrs: [20], doneWhen: ["search finds it"],
    steps: [{ id: 1, type: "todo", text: "Index it", done: false, at: AT, addedAt: AT, stage: "todo" }], nextStep: 2 });
  const p = migrating(t, [search]);
  p.migrate();
  const list = p.list();
  const made = list.items.find((one) => one.id === 2);
  assert.equal(made.level, "main");
  assert.equal(made.steps.length, 1);
  assert.deepEqual(kids(list, 2).map((one) => one.title).sort(), ["Search ü (part 1)", "Search ü (part 2)"]);
  assert.equal(kids(list, 2).find((one) => one.title.endsWith("(part 1)")).link.pr, 20);
  assert.equal(mains(list).length, 1, "no second main");
});

test("a story already under a main nests no main: the children go under that main", T, (t) => {
  const under = old(3, { title: "Pay ü", parent: 4, parts: 2, mergedPrs: [30], link: { pr: 31, branch: "feature/pay", part: true } });
  const p = migrating(t, [old(4, { level: "main", mainState: "active", title: "Shop main" }), under]);
  p.migrate();
  const list = p.list();
  assert.equal(mains(list).length, 1, "no new main");
  assert.equal(list.items.find((one) => one.id === 3).parent, 4);
  assert.ok(kids(list, 4).some((one) => one.title === "Pay ü (part 1)" && one.link.pr === 30), "the merged part is a Done child of the existing main");
  assert.equal(kids(list, 3).length, 0, "the story has no children of its own");
});

test("over the main cap the step still makes the main and prints the over-the-cap line", T, (t) => {
  const seven = Array.from({ length: 7 }, (_, at) => old(20 + at, { level: "main", mainState: "active", title: `Main ${at}` }));
  const p = migrating(t, [...seven, CART]);
  const printed = p.migrate();
  assert.equal(mains(p.list()).length, 8);
  assert.match(printed, /8 mains: over the cap 7, no new main until one is merged or retired/);
});
