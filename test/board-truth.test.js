// Board part 2 "Board tells the truth" (docs/specs/board-redesign-part2.md, story #355): the served Board over helpers/board-truth.js.
// Page contract: a card is `[data-story="<id>"]`; its title `.card-title` (full title in `title`); chips `[data-main-label]` (a
// story with no main: `data-none`, "no main"), `.kind-chip`, `[data-route-chip]`; a rich card's last row `[data-card-foot]` holds
// `[data-agent-chip]`; a Merge card's `[data-state-pill]` ("fix round" | "waiting merge"); the popover `[data-needs-pop]` with
// `[data-needs-title]`, groups `[data-need-group="look|merge|question|blocker"]` (heading first) and rows `[data-need]` with
// `[data-need-state]`; Next's `<details data-other-fold>`; the stage cells `[data-legend="<id>"]` (`data-zero`, `data-you`), no
// `[data-stage-bar]`; an empty column `[data-empty-strip="<id>"]`, no `[data-end-rail]`; the console `[data-console]` is a closed <details>.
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
  assert.match(text(oneByAttr(page, "data-legend", "merge")), new RegExp(`Merge\\s+${colIds(page, "merge").length}\\b`));
  const unknown = await (await truth(t, { github: false })).get("/");
  assert.ok(colIds(unknown, "building").includes(6) && !colIds(unknown, "merge").includes(6), "no read: #6 stays in Build");
});

test("state pill: a Merge card by an open PR says 'fix round' while an agent works on it, else 'waiting merge'", async (t) => {
  const run = await truth(t);
  const page = await run.get("/", run.withPrs);
  assert.equal(text(oneByAttr(cardOf(page, P.p3), "data-state-pill")), "fix round", "part 3 has the builder");
  assert.equal(text(oneByAttr(cardOf(page, P.p4), "data-state-pill")), "waiting merge", "part 4 has no agent");
});

test("part name: a sub-story titled '<text> part N: <name>' reads 'Part N · Name' with the full title in its tooltip; other titles are unchanged", async (t) => {
  const run = await truth(t);
  const page = await run.get("/");
  const title = (id) => oneByAttr(cardOf(page, id), "class", "card-title");
  assert.equal(text(title(P.p3)), "Part 3 · Facts by tools");
  assert.equal(attr(title(P.p3), "title"), "Self-maintaining stories part 3: facts by tools");
  assert.equal(text(title(P.p6)), "Part 6 · Board cleanup sweep", "a Next row too");
  assert.equal(text(oneByAttr(cardOf(page, P.p3), "data-main-label")), "Self-maintaining stories", "the main's title is the chip, not repeated in the name");
  assert.equal(text(title(4)), "Cart total", "no part in the title: the short title");
  assert.equal(text(title(P.loose)), "Loose work", "no main: never a Part");
});

test("chips: the main chip first, the kind chip second, then the route; the agent chip moves to the card's foot with the id", async (t) => {
  const run = await truth(t);
  run.where.patch(P.p3, { route: { path: "risky", by: "auto", why: "risky: x" } });
  const page = await run.get("/");
  const card = cardOf(page, P.p3);
  const at = (needle) => card.indexOf(needle);
  assert.ok(at("data-main-label") >= 0 && at("data-main-label") < at("kind-chip") && at("kind-chip") < at("data-route-chip"), "main, kind, route");
  const foot = oneByAttr(card, "data-card-foot");
  assert.equal(text(oneByAttr(foot, "data-agent-chip")), "builder");
  assert.match(text(foot), new RegExp(`#${P.p3}\\b`));
  assert.equal(byAttr(without(card, foot), "data-agent-chip").length, 0, "the agent chip is not among the chips");
  const row = cardOf(page, 4);
  assert.ok(row.indexOf("data-main-label") < row.indexOf("kind-chip"), "a Next row: main chip, then kind");
});

test("chips: a story with no main shows a dashed 'no main' chip first, on a Build card (#12) and a Next row (#38)", async (t) => {
  const run = await truth(t);
  const page = await run.get("/");
  for (const id of [12, P.loose]) {
    const card = cardOf(page, id), none = oneByAttr(card, "data-main-label");
    assert.equal(text(none), "no main", `#${id}`);
    assert.match(startTag(none, "<[^>]*data-main-label[^>]*>"), /\sdata-none\b/);
    assert.ok(card.indexOf("data-main-label") < card.indexOf("kind-chip"), `#${id}: the chip comes first`);
  }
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
  assert.deepEqual(byAttr(group("look"), "data-need").map((row) => attr(row, "data-need")), ["8"]);
  assert.deepEqual(byAttr(group("merge"), "data-need").map((row) => Number(attr(row, "data-need"))).sort((a, b) => a - b), [6, 9, P.p3, P.p4]);
  assert.deepEqual(byAttr(group("question"), "data-need").map((row) => attr(row, "data-need")), ["11"]);
  assert.match(text(group("merge")), /^\s*Merge\b[^]*\b4\b/, "the group's heading names it and its count");
  const state = (id) => text(oneByAttr(oneByAttr(pop, "data-need", id), "data-need-state"));
  assert.equal(state(P.p3), "fix round");
  assert.equal(state(P.p4), "waiting merge");
  assert.equal(state(8), "Your look");
});

test("Next: with a goal the goal path comes first in batch order, the rest sit in a closed fold 'N more · not on the goal'", async (t) => {
  const run = await truth(t);
  const page = await run.get("/");
  const next = oneByAttr(page, "data-col", "todo");
  const fold = oneByAttr(next, "data-other-fold");
  assert.doesNotMatch(startTag(fold, "<details[^>]*>"), /\sopen\b/, "closed by default");
  assert.deepEqual(idsIn(without(next, fold)).slice(0, 3), [P.p6, P.r3, 4], "the goal path, in batch order");
  const batch = new Set(run.where.store.read().batch.ids);
  const others = run.where.store.read().items.filter((one) => one.level !== "main" && one.stage === "todo" && !batch.has(one.id)).map((one) => one.id);
  assert.match(text(/<summary\b[\s\S]*?<\/summary>/.exec(fold)[0]), new RegExp(`^${others.length} more · not on the goal$`));
  assert.deepEqual(idsIn(fold).sort((a, b) => a - b), others.sort((a, b) => a - b), "the rest, and only the rest, are in the fold");
});

test("Next: the fold is the goal's: without a goal there is none", async (t) => {
  const run = await truth(t);
  assert.equal(byAttr(await run.get("/"), "data-other-fold").length, 1, "with a goal there is one");
  run.where.store.change((list) => ({ status: 200, list: { ...list, batch: undefined } }));
  assert.equal(byAttr(await run.get("/"), "data-other-fold").length, 0);
});

test("stage counts: seven equal labelled cells, no proportional bar; a zero stage is dimmed, Your look and Merge carry the owner mark", async (t) => {
  const run = await truth(t);
  run.where.patch(7, { stage: "building" }); // Checks is now empty
  const page = await run.get("/", run.withPrs);
  assert.equal(byAttr(page, "data-stage-bar").length, 0, "the proportional bar is gone");
  const cells = byAttr(page, "data-legend");
  assert.deepEqual(cells.map((one) => attr(one, "data-legend")), ["inbox", "todo", "spec", "building", "checks", "look", "merge"]);
  for (const one of cells) assert.match(text(one), /^[A-Za-z ]+ \d+$/, "a label and its count");
  assert.match(text(oneByAttr(page, "data-legend", "todo")), /^Next \d+$/);
  assert.match(startTag(oneByAttr(page, "data-legend", "checks"), "<[^>]*data-legend[^>]*>"), /\sdata-zero\b/);
  for (const id of ["look", "merge"]) assert.match(startTag(oneByAttr(page, "data-legend", id), "<[^>]*data-legend[^>]*>"), /\sdata-you\b/, id);
  assert.doesNotMatch(startTag(oneByAttr(page, "data-legend", "building"), "<[^>]*data-legend[^>]*>"), /\sdata-(zero|you)\b/);
});

test("empty column: a slim strip in its own place among the columns with its label and 0; no end rail", async (t) => {
  const run = await truth(t);
  run.where.patch(7, { stage: "building" });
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
