// Board part 2: the goal rail and Group by main (docs/specs/board-redesign-part2.md "Goal rail", "Part states", "Group by main").
// Page contract: `[data-goal-rail]` holds `[data-rail-nav]`, `[data-goal]`, `[data-goal-merged]`, `[data-goal-states]` with
// `[data-count="you|agent|todo"]` and a box `[data-rail-main="<id>"]` per main on the goal path: `[data-parts-count]` "N/M",
// `[data-parts-track]` of `i[data-part-state]`, `[data-needs-marker]`, `[data-rail-merged]`, `[data-rail-part="<id>"]` (with
// `data-part-state`, `data-tone`, `[data-part-meta]`), `[data-rail-next]`, `[data-rail-todo]`. Group by main: `?group=main`, a
// lane `[data-lane="<id|none>"]` with `[data-lane-label]` (`[data-parts-track]`, `[data-needs-marker]`, `[data-lane-parent]`,
// `[data-lane-agents]`) and no main chip on its cards.
const test = require("node:test");
const assert = require("node:assert/strict");
const { truth, P } = require("./helpers/board-truth");
const { byAttr, oneByAttr, attr, text, laneIds, lanesOf, lib } = require("./helpers/board3");

const rail = (page) => oneByAttr(page, "data-goal-rail");
const box = (page, id) => oneByAttr(rail(page), "data-rail-main", id);
const states = (html) => byAttr(oneByAttr(html, "data-parts-track"), "data-part-state").map((one) => attr(one, "data-part-state"));
/** The rail test's goal: the fixture's batch without #4 (a Checkout story), so only #27 and #29 are on it */
async function onGoal(t) {
  const run = await truth(t);
  run.where.store.change((list) => ({ status: 200, list: { ...list, batch: { ...list.batch, ids: list.batch.ids.filter((id) => id !== 4) } } }));
  return { ...run, page: await run.get("/", run.withPrs) };
}

test("goal rail: the goal line is the batch goal; 'N of M parts merged' sums its boxes; counts of what waits, works and is to do", async (t) => {
  const { page } = await onGoal(t);
  assert.equal(text(oneByAttr(rail(page), "data-goal")), "First new user: parts of #27 and the work router");
  assert.match(text(oneByAttr(rail(page), "data-goal-merged")), /^2 of 8 parts merged$/);
  const count = (kind) => text(oneByAttr(oneByAttr(rail(page), "data-goal-states"), "data-count", kind));
  assert.match(count("you"), /^1\b/, "part 4 waits on the owner");
  assert.match(count("agent"), /^2\b/, "parts 3 and 5 have an agent");
  assert.match(count("todo"), /^3\b/, "parts 6, 7 and the router's part 3");
});

test("goal rail: no batch shows 'No goal set' and no boxes", async (t) => {
  const run = await truth(t);
  run.where.store.change((list) => ({ status: 200, list: { ...list, batch: undefined } }));
  const page = await run.get("/");
  assert.equal(text(oneByAttr(rail(page), "data-goal")), "No goal set");
  assert.equal(byAttr(rail(page), "data-rail-main").length, 0);
});

test("goal rail: the side nav is its top block; a box only for a main with a sub-story on the goal path", async (t) => {
  const { page } = await onGoal(t);
  const nav = oneByAttr(rail(page), "data-rail-nav");
  assert.ok(byAttr(nav, "href", "/runs").length && byAttr(nav, "href", "/checks").length, "the nav's links");
  assert.deepEqual(byAttr(rail(page), "data-rail-main").map((one) => attr(one, "data-rail-main")), [String(P.main), String(P.router)], "not Checkout or Search: nothing of theirs is on the goal");
});

test("goal rail box: #id, the main's short title, parts done/total, one track cell per part in part order", async (t) => {
  const { page } = await onGoal(t);
  const head = box(page, P.main);
  assert.match(text(head), new RegExp(`^#${P.main} Self-maintaining stories\\b`));
  assert.match(text(oneByAttr(head, "data-parts-count")), /^2\s*\/\s*7$/);
  assert.deepEqual(states(head), ["merged", "merged", "fix-round", "waiting-merge", "building", "next", "todo"]);
});

test("goal rail box: the needs-you marker counts only parts that wait on the owner, never one an agent works on", async (t) => {
  const { page } = await onGoal(t);
  assert.equal(text(oneByAttr(box(page, P.main), "data-needs-marker")), "1 needs you", "part 4 waits; part 3 is in Merge but the builder is on it");
  assert.equal(byAttr(box(page, P.router), "data-needs-marker").length, 0, "nothing waits in Work router");
});

test("goal rail lines: merged parts collapse into one line; a moving part names its story, its open PR, its agent", async (t) => {
  const { page } = await onGoal(t);
  const head = box(page, P.main);
  assert.equal(text(oneByAttr(head, "data-rail-merged")), "Part 1–2 · Invariants, Typed steps");
  for (const id of [P.p1, P.p2]) assert.equal(byAttr(head, "data-rail-part", id).length, 0, `#${id} is not drawn twice`);
  const line = (id) => oneByAttr(head, "data-rail-part", id);
  assert.match(text(line(P.p3)), /^Part 3 · Facts by tools\b.*fix round/);
  assert.match(text(oneByAttr(line(P.p3), "data-part-meta")), new RegExp(`#${P.p3}\\b.*PR #161\\b.*builder\\b`));
  assert.match(text(line(P.p4)), /waiting merge/);
  assert.match(text(oneByAttr(line(P.p4), "data-part-meta")), new RegExp(`#${P.p4}\\b.*PR #159\\b`));
  const five = text(oneByAttr(line(P.p5), "data-part-meta"));
  assert.match(five, /codex/);
  assert.doesNotMatch(five, /PR #/, "no open PR: none shown");
});

test("goal rail lines: the first To-do part is the dashed next, the others one 'to do' line", async (t) => {
  const { page } = await onGoal(t);
  const head = box(page, P.main);
  assert.match(text(oneByAttr(head, "data-rail-next")), /^Part 6 · Board cleanup sweep\b/);
  assert.match(text(oneByAttr(head, "data-rail-todo")), /^Part 7\b.*to do/);
});

test("part tones: merged muted, an agent on it accent (never orange), waiting on the owner 'you', next dashed", async (t) => {
  const { page } = await onGoal(t);
  const head = box(page, P.main);
  const tone = (id) => attr(oneByAttr(head, "data-rail-part", id), "data-tone");
  assert.equal(tone(P.p3), "accent", "fix round with the builder");
  assert.equal(tone(P.p5), "accent", "building with Codex");
  assert.equal(tone(P.p4), "you", "waits on the owner");
  assert.equal(attr(oneByAttr(head, "data-rail-next"), "data-tone"), "dashed");
  assert.equal(attr(oneByAttr(head, "data-rail-merged"), "data-tone"), "muted");
});

test("Group by main: off by default; ?group=main draws a lane per open main and the No main lane last", async (t) => {
  const run = await truth(t);
  assert.equal(lanesOf(await run.get("/")).length, 0, "Flat by default: no lanes");
  const grouped = await run.get("/?group=main", run.withPrs);
  const ids = laneIds(grouped);
  assert.equal(byAttr(grouped, "data-lane-label").length, ids.length, "each lane has its label column");
  assert.equal(ids.at(-1), "none", "No main last");
  assert.ok(ids.includes(String(P.main)) && ids.includes(String(P.router)));
});

test("Group by main: the label column holds #id, name, the parts track, 'N of M merged', the needs marker, the main's own main and its agent count", async (t) => {
  const run = await truth(t);
  const lane = oneByAttr(await run.get("/?group=main", run.withPrs), "data-lane", P.main);
  const label = oneByAttr(lane, "data-lane-label");
  assert.match(text(label), new RegExp(`#${P.main}\\s+Self-maintaining stories`));
  assert.deepEqual(states(label), ["merged", "merged", "fix-round", "waiting-merge", "building", "next", "todo"]);
  assert.match(text(label), /2 of 7 merged/);
  assert.equal(text(oneByAttr(label, "data-needs-marker")), "1 needs you");
  assert.equal(text(oneByAttr(label, "data-lane-parent")), "Workflow parity");
  assert.equal(text(oneByAttr(label, "data-lane-agents")), "2 agents");
});

test("Group by main: a lane card drops the main chip and reads 'Part N · name', in its stage's cell", async (t) => {
  const run = await truth(t);
  const lane = oneByAttr(await run.get("/?group=main", run.withPrs), "data-lane", P.main);
  assert.equal(byAttr(lane, "data-main-label").length, 0, "the lane names the main once, in its label");
  const card = oneByAttr(lane, "data-story", P.p3);
  assert.equal(text(oneByAttr(card, "class", "card-title")), "Part 3 · Facts by tools");
  const cell = oneByAttr(lane, "data-column", "merge");
  assert.ok(cell.includes(`data-story="${P.p3}"`), "in the Merge cell: its PR is open");
});

test("Group by main: the No main lane is labelled with its open count", async (t) => {
  const run = await truth(t);
  const page = await run.get("/?group=main", run.withPrs);
  const state = lib("dashboard", "data.js").readState(run.where.main);
  const open = state.list.items.filter((one) => one.level !== "main" && !lib("dashboard", "filters.js").mainOf(one, state.list.items) && !["done", "inbox", "hold"].includes(one.stage)).length;
  const label = oneByAttr(oneByAttr(page, "data-lane", "none"), "data-lane-label");
  assert.match(text(label), new RegExp(`^No main\\s+stories outside a main story\\s+${open} open$`));
});
