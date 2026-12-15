// The goal on the Board (docs/specs/dashboard-plan.md "Board (part 2)", #783): the goal rail of board-redesign-part2.md is
// gone; the batch's goal and its next stories are In flight's first row (more in test/dashboard/in-flight.test.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const { truth } = require("./helpers/board-truth");
const { byAttr, oneByAttr, text } = require("./helpers/board3");

const goalRow = (page) => oneByAttr(oneByAttr(page, "data-inflight"), "data-goal-row");

test("the goal row reads the batch's goal", { timeout: 120000 }, async (t) => {
  const run = await truth(t);

  const page = await run.get("/old", run.withPrs);

  assert.equal(text(oneByAttr(goalRow(page), "data-goal")), "First new user: parts of #27 and the work router");
});

test("without a batch the goal row says no goal is set and names no next story", { timeout: 120000 }, async (t) => {
  const run = await truth(t);
  run.where.store.change((list) => ({ status: 200, list: { ...list, batch: undefined } }));

  const page = await run.get("/old");

  assert.equal(text(oneByAttr(goalRow(page), "data-goal")), "No goal set");
  assert.equal(byAttr(goalRow(page), "data-goal-next").length, 0);
});

test("the sidebar keeps its links, with no goal in it", { timeout: 120000 }, async (t) => {
  const run = await truth(t);

  const side = oneByAttr(await run.get("/old"), "data-side");

  assert.ok(byAttr(side, "href", "/runs").length && byAttr(side, "href", "/checks").length, "the nav's links");
  assert.equal(byAttr(side, "data-goal").length, 0);
});
