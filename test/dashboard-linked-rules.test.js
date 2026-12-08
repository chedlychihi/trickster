// Board linked stories (docs/specs/dashboard-linked.md, Test plan "Rules"; story #222): the pure rules, each a function of
// scripts/dashboard/linked.js (the names are this file's contract; lanes.js and board.js use them):
//  - barOf(children): one cell per shown child (not Inbox, not resolved moved/duplicate/wont-do), stage colour, title;
//  - progressOf(children) → { done, total } over the shown children; done: stage Done or resolution done;
//  - mainLaneShown(main, query): a main story at Done has no lane unless ?main names it;
//  - parentChip(item, items): `↑ #p <main title>` for a story whose parent is a main story, else "";
//  - mainColumn(children): the Flat main card's column, or null (hold, done or no shown child);
//  - nextSub(children): the first sub-story not at Done, or null.
// The chip's where-shown rule (per story, outside a lane) is held by dashboard-linked.test.js 2 and 7.
// The module is read inside each test: a module not built yet fails its own tests.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { ROOT } = require("./helpers/project");

const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts));
const linked = () => {
  try { return lib("dashboard", "linked.js"); } catch (error) { return assert.fail(`scripts/dashboard/linked.js is not built yet (${error.code})`); }
};
const res = (kind) => ({ resolution: { kind, by: "you", at: "2026-11-27T10:00:00.000Z" } });
const child = (id, stage, extra = {}) => ({ id, title: `Child ${id}`, stage, parent: 1, level: "story", ...extra });
const MIXED = [child(2, "building"), child(3, "todo"), child(4, "done"), child(5, "done", res("done")), child(6, "inbox"),
  child(7, "done", res("moved")), child(8, "done", res("duplicate")), child(9, "done", res("wont-do")), child(10, "hold")];
const cellsOf = (html) => [...html.matchAll(/<i\b[^>]*>/g)].map((hit) => hit[0]);

test("barOf: a cell per shown child in its stage colour with `#id title · stage`; Inbox and moved, duplicate, wont-do children have none", () => {
  const { stageColour } = lib("dashboard", "stages.js");
  const cells = cellsOf(linked().barOf(MIXED));
  assert.deepEqual(cells.map((cell) => /title="([^"]*)"/.exec(cell)[1]), ["#2 Child 2 · building", "#3 Child 3 · todo", "#4 Child 4 · done", "#5 Child 5 · done", "#10 Child 10 · hold"]);
  assert.ok(cells[0].includes(stageColour("building")) && cells[4].includes(stageColour("hold")));
  assert.equal(linked().barOf([]), "", "no children: an empty bar");
});

test("barOf: a hostile title is escaped in the cell's title", () => {
  const html = linked().barOf([child(2, "todo", { title: '"><b>x</b><script>alert(1)</script>' })]);
  assert.ok(!html.includes("<script>") && !html.includes('"><b>'), html);
  assert.match(html, /&lt;script&gt;/);
});

test("progressOf: done counts stage Done or resolution done; total skips Inbox and moved, duplicate, wont-do", () => {
  assert.deepEqual(linked().progressOf(MIXED), { done: 2, total: 5 });
  assert.deepEqual(linked().progressOf([]), { done: 0, total: 0 });
});

test("mainLaneShown: an active main story has its lane; one at Done only when ?main names it", () => {
  const { mainLaneShown } = linked();
  const open = { id: 1, level: "main", stage: "todo" }, closed = { id: 3, level: "main", stage: "done" };
  assert.equal(mainLaneShown(open, {}), true);
  assert.equal(mainLaneShown(closed, {}), false);
  assert.equal(mainLaneShown(closed, { main: "3" }), true);
  assert.equal(mainLaneShown(closed, { main: "1" }), false);
});

// rewritten for #342 (owner 29-11, board-redesign.md "Cards"): the main story's short label, its full name in title
test("parentChip: the main story's short title (no letter prefix, cut at a colon or a parenthesis) with its full name in title; none without one or under a plain story", { timeout: 120000 }, () => {
  const { parentChip } = linked();
  const items = [{ id: 1, level: "main", stage: "todo", title: 'Main "><b>x' }, { id: 6, level: "story", stage: "building", title: "Plain" }];
  const chip = parentChip(child(2, "building"), items);
  assert.match(chip, /\sdata-main-label\b[^>]*>#1 Main &quot;&gt;&lt;b&gt;x</);
  assert.match(chip, /title="Main &quot;&gt;&lt;b&gt;x"/);
  const label = (title) => parentChip(child(2, "building"), [{ ...items[0], title }]);
  assert.match(label("B. Dashboard parity"), />#1 Dashboard parity</);
  assert.match(label("C. Workflow parity (v0.1.5: the first project switches after it)"), />#1 Workflow parity</);
  assert.match(label("Release: part one"), />#1 Release</);
  assert.match(label("D. A main story title that runs on and on past forty characters"), />#1 A main story title that runs on and on…</);
  assert.equal(parentChip({ id: 5, stage: "todo", title: "Loose" }, items), "");
  assert.equal(parentChip(child(10, "todo", { parent: 6 }), items), "", "a raw parent that is no main story: no chip");
});

test("mainColumn: the earliest open child's column; Inbox and moved, duplicate, wont-do children ignored; tests maps to spec; hold, done or none: null", () => {
  const { mainColumn } = linked();
  assert.equal(mainColumn(MIXED), "todo");
  assert.equal(mainColumn([child(6, "inbox"), child(2, "building")]), "building", "a queued Inbox child is ignored");
  assert.equal(mainColumn([child(2, "tests"), child(3, "checks")]), "spec");
  assert.equal(mainColumn([child(10, "hold"), child(4, "done")]), null);
  assert.equal(mainColumn([child(4, "done"), child(7, "done", res("moved"))]), null);
  assert.equal(mainColumn([child(6, "inbox")]), null);
  assert.equal(mainColumn([]), null);
});

test("nextSub: the first sub-story not at Done, in the given order; none when all are Done", () => {
  const { nextSub } = linked();
  assert.equal(nextSub([child(4, "done"), child(3, "todo"), child(2, "building")]).id, 3);
  assert.equal(nextSub([child(4, "done"), child(5, "done", res("done"))]), null);
  assert.equal(nextSub([]), null);
});
