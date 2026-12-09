// Board part 2 "Board tells the truth" (docs/specs/board-redesign-part2.md, story #355): the served Board over helpers/board-truth.js.
// Page contract: a card is `[data-story="<id>"]`; its title `.card-title` (full title in `title`); chips `[data-main-label]` (a
// story with no main: `data-none`, "no main"), `.kind-chip`, `[data-route-chip]`; a rich card's last row `[data-card-foot]` holds
// `[data-agent-chip]`; a Merge card's `[data-state-pill]` ("fix round" | "waiting merge"); the popover `[data-needs-pop]` with
// `[data-needs-title]`, groups `[data-need-group="look|merge|question|blocker"]` (heading first) and rows `[data-need]` with
// `[data-need-state]`; Next's goal path head `[data-goal-path]` (#370: no fold); on the other pages the stage cells `[data-legend="<id>"]`
// (`data-zero`, `data-you`); an empty column `[data-empty-strip="<id>"]`, no `[data-end-rail]`; the console `[data-console]` is a closed <details>.
const test = require("node:test");
const assert = require("node:assert/strict");
const { truth, P } = require("./helpers/board-truth");
const { byAttr, oneByAttr, attr, text, startTag } = require("./helpers/board3");

const cardOf = (page, id) => oneByAttr(page, "data-story", id);
const idsIn = (html) => [...html.matchAll(/\sdata-story="(\d+)"/g)].map((hit) => Number(hit[1]));
const colIds = (page, id) => idsIn(oneByAttr(page, "data-col", id));
const without = (html, inner) => html.replace(inner, "");

test("column: a story whose PR is in the open read is drawn in Merge, whatever its stage; a PR not open, or no PR, stays", async (t) => {
  const run = await truth(t);
  const page = await run.get("/", run.withPrs);
  assert.deepEqual([6, P.p3].filter((id) => colIds(page, "merge").includes(id)), [6, P.p3], "#6 (Build, PR 31 open) and part 3 (Build, PR 161 open) are in Merge");
  assert.ok(!colIds(page, "building").includes(6) && !colIds(page, "building").includes(P.p3), "and no longer in Build");
  assert.ok(colIds(page, "checks").includes(7), "#7's PR 12 is not open: it stays in Checks");
  assert.ok(colIds(page, "building").includes(P.p5), "part 5 has no PR: it stays in Build");
  assert.ok(colIds(page, "merge").includes(9), "#9 is in Merge by its stage");
});

test("column: the stage count of Merge agrees with its cards; an unknown PR read moves nothing", async (t) => {
  const run = await truth(t);
  const page = await run.get("/", run.withPrs);
  assert.ok(colIds(page, "merge").includes(6), "#6 is in Merge by its open PR");
  assert.match(text(oneByAttr(page, "data-col-head", "merge")), new RegExp(`^Merge\\s+${colIds(page, "merge").length}\\b`));
  const unknown = await (await truth(t, { github: false })).get("/");
  assert.ok(colIds(unknown, "building").includes(6) && !colIds(unknown, "merge").includes(6), "no read: #6 stays in Build");
});

test("part name: a sub-story titled '<text> part N: <name>' reads 'Part N · Name' with the full title in its tooltip; other titles are unchanged", { timeout: 120000 }, async (t) => {
  const run = await truth(t);
  const page = await run.get("/");
  const title = (id) => oneByAttr(cardOf(page, id), "class", "card-title");
  assert.equal(text(title(P.p3)), "Part 3 · Facts by tools");
  assert.equal(attr(title(P.p3), "title"), "Self-maintaining stories part 3: facts by tools");
  assert.equal(text(title(P.p6)), "Part 6 · Board cleanup sweep", "a Next row too");
  assert.match(text(oneByAttr(cardOf(page, P.p3), "data-main-label")), /^#\d+ Self-maintaining stories$/, "the main's title is the label, not repeated in the name");
  assert.equal(text(title(4)), "Cart total", "no part in the title: the title");
  assert.equal(text(title(P.loose)), "Loose work", "no main: never a Part");
});

test("chips: the main label on top, then the agent, with kind and route on the time line", { timeout: 120000 }, async (t) => {
  const run = await truth(t);
  run.where.patch(P.p3, { route: { path: "risky", by: "auto", why: "risky: x" } });
  const card = cardOf(await run.get("/"), P.p3);
  const at = (needle) => card.indexOf(needle);
  assert.ok(at("data-main-label") >= 0 && at("data-main-label") < at("data-card-status"), "the main label is above the status line");
  assert.ok(at("data-agent-chip") < at("data-kind-chip") && at("data-kind-chip") < at("data-route-chip"), "agent, kind, route");
  assert.equal(text(oneByAttr(oneByAttr(card, "data-card-status"), "data-agent-chip")), "builder");
});

test("needs-you pill: the popover says what it counts and groups its rows by kind with the story's state", async (t) => {
  const run = await truth(t);
  const page = await run.get("/", run.withPrs);
  const pop = oneByAttr(page, "data-needs-pop");
  const ids = byAttr(pop, "data-need").map((row) => Number(attr(row, "data-need"))).sort((a, b) => a - b);
  assert.deepEqual(ids, [6, 8, 9, 11, P.p3, P.p4], "an open PR makes a merge row (6 and part 3), as in the Merge column");
  assert.match(text(oneByAttr(page, "data-needs-pill")), /6 need you/);
  assert.equal(text(oneByAttr(pop, "data-needs-title")), "6 stories wait on you");
  const group = (kind) => oneByAttr(pop, "data-need-group", kind);
  // the look-asked fact that puts #8 in Your look writes its needs line (sync.js), and a needs line is a question row (#438 Fix 7: no stage-only look)
  assert.equal(byAttr(pop, "data-need-group", "look").length, 0);
  assert.deepEqual(byAttr(group("merge"), "data-need").map((row) => Number(attr(row, "data-need"))).sort((a, b) => a - b), [6, 9, P.p3, P.p4]);
  assert.deepEqual(byAttr(group("question"), "data-need").map((row) => attr(row, "data-need")), ["8", "11"]);
  assert.match(text(group("merge")), /^\s*Merge\b[^]*\b4\b/, "the group's heading names it and its count");
  const state = (id) => text(oneByAttr(oneByAttr(pop, "data-need", id), "data-need-state"));
  assert.equal(state(P.p3), "fix round");
  assert.equal(state(P.p4), "waiting merge");
  assert.match(state(8), /^your look: PR #808/);
});

test("Next: with a goal the goal path comes first in batch order, then every other story in the same column body, no fold", async (t) => {
  const run = await truth(t);
  const next = oneByAttr(await run.get("/"), "data-col", "todo");
  assert.equal(byAttr(next, "data-other-fold").length, 0, "#370: no 'N more · not on the goal' fold");
  const batch = run.where.store.read().batch.ids;
  const todo = run.where.store.read().items.filter((one) => one.level !== "main" && one.stage === "todo");
  const path = todo.filter((one) => batch.includes(one.id)).map((one) => one.id).sort((a, b) => batch.indexOf(a) - batch.indexOf(b));
  const others = todo.filter((one) => !batch.includes(one.id)).map((one) => one.id);
  assert.ok(others.length, "the fixture has stories off the goal");
  const shown = idsIn(next);
  assert.deepEqual(shown.slice(0, path.length), path, "the goal path first, in batch order");
  assert.deepEqual(shown.slice(path.length).sort((a, b) => a - b), others.sort((a, b) => a - b), "then every other story");
});

test("stage counts on the other pages: a cell per Board column; a zero stage is dimmed, Look and Merge carry the owner mark", async (t) => {
  const run = await truth(t);
  run.where.move(7, "building"); // Checks is now empty
  const page = await run.get("/todo", run.withPrs);
  const cells = byAttr(page, "data-legend");
  assert.deepEqual(cells.map((one) => attr(one, "data-legend")), ["inbox", "todo", "spec", "tests", "building", "checks", "look", "merge"]);
  for (const one of cells) assert.match(text(one), /^[A-Za-z ]+ \d+$/, "a label and its count");
  assert.match(text(oneByAttr(page, "data-legend", "todo")), /^Todo \d+$/);
  assert.match(startTag(oneByAttr(page, "data-legend", "checks"), "<[^>]*data-legend[^>]*>"), /\sdata-zero\b/);
  for (const id of ["look", "merge"]) assert.match(startTag(oneByAttr(page, "data-legend", id), "<[^>]*data-legend[^>]*>"), /\sdata-you\b/, id);
  assert.doesNotMatch(startTag(oneByAttr(page, "data-legend", "building"), "<[^>]*data-legend[^>]*>"), /\sdata-(zero|you)\b/);
});

test("stage counts on the other pages: each cell counts the store's stories and opens its stage; Inbox goes to its column", { timeout: 120000 }, async (t) => {
  const run = await truth(t, { github: false }); // no PR read: a story is drawn in its stored stage
  const page = await run.get("/todo");
  const items = run.where.store.read().items.filter((one) => one.level !== "main");
  const snoozed = (one) => one.snoozeUntil && Date.parse(one.snoozeUntil) > Date.now();
  for (const id of ["inbox", "todo", "spec", "tests", "building", "checks", "look", "merge"]) {
    const cell = oneByAttr(page, "data-legend", id);
    assert.equal(Number(/\d+$/.exec(text(cell))?.[0]), items.filter((one) => one.stage === id && !(id === "inbox" && snoozed(one))).length, id);
    if (id === "inbox") assert.match(startTag(cell, "<[^>]*data-legend[^>]*>"), /\sdata-inbox-open\b/);
    else assert.match(startTag(cell, "<[^>]*data-legend[^>]*>"), new RegExp(`href="/?\\?stage=${id}"`), id);
  }
});

test("empty column: a slim strip in its own place among the columns with its label and 0; no end rail", async (t) => {
  const run = await truth(t);
  run.where.move(7, "building");
  const page = await run.get("/", run.withPrs);
  assert.equal(byAttr(page, "data-end-rail").length, 0);
  assert.equal(byAttr(page, "data-col", "checks").length, 0, "no Checks panel");
  const strip = oneByAttr(page, "data-empty-strip", "checks");
  assert.match(text(strip), /Checks\s*0/);
  const at = (needle) => page.indexOf(needle);
  assert.ok(at('data-col="building"') < at('data-empty-strip="checks"') && at('data-empty-strip="checks"') < at('data-col="look"'), "between Build and Your look");
});

test("In flight: the console is folded by default to one summary line; the agent rows stay shown", async (t) => {
  const run = await truth(t);
  const page = await run.get("/");
  const band = oneByAttr(page, "data-inflight");
  const open = startTag(band, "<[^>]*data-console[^>]*>");
  assert.match(open, /^<details\b/);
  assert.doesNotMatch(open, /\sopen\b/, "closed by default");
  const con = oneByAttr(band, "data-console");
  assert.ok(/<summary\b/.test(con), "its one line");
  assert.ok(byAttr(without(band, con), "data-agent-row").length >= 2, "the agent rows are outside the fold");
});
