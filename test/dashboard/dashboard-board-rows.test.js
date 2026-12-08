// #406 part 7 journey (docs/specs/dashboard-components.md, Test plan; keep-list rows 10, 12, 13, 22, 69, 70): the Board's row
// kinds are the ui `row` and keep their data-* actions. Read by data-ui, data-<param> and data-*, never a class.
const test = require("node:test");
const assert = require("node:assert/strict");
const { board3, serve, ask, post, byAttr, oneByAttr, attr, text, part } = require("../helpers/board3");

const get = async (dashboard, route = "/") => { const answer = await ask(dashboard, route); assert.equal(answer.status, 200, route); return answer.body; };
const rowOf = (html, name, value) => { const found = oneByAttr(html, name, value); assert.equal(attr(found, "data-ui"), "row", `${name} is a ui row`); return found; };

test("In flight: agent rows and the check's head are two-line rows; Stop and its confirm keep their actions (row 10)", { timeout: 120000 }, async (t) => {
  const page = await get(await serve(t, board3(t).main));
  const agent = rowOf(page, "data-agent-row", "builder");
  assert.equal(attr(agent, "data-look"), "two");
  assert.match(text(agent), /^#6 Search box builder · Edit search\.js Working 10 min$/);
  const check = oneByAttr(page, "data-check-running", "2000-running");
  const head = rowOf(check, "data-flight-head");
  assert.equal(attr(head, "data-look"), "two");
  assert.equal(byAttr(head, "data-stop").length, 1, "Stop sits in the row");
  for (const hook of ["data-stop-box", "data-stop-send", "data-stop-cancel"]) assert.equal(byAttr(check, hook).length, 1, hook);
});

test("header: the last run is a one-line row linking to Runs (row 12)", { timeout: 120000 }, async (t) => {
  const last = rowOf(await get(await serve(t, board3(t).main)), "data-last-run");
  assert.deepEqual([attr(last, "data-look"), attr(last, "href")], ["one", "/runs"]);
  assert.match(text(last), /^Last run: #\d+ /);
});

test("needs popover: each need is a two-line row with its kind, its state and one verb to the story", { timeout: 120000 }, async (t) => {
  const need = rowOf(await get(await serve(t, board3(t).main), "/api/part/top-needs"), "data-need", "11");
  assert.deepEqual([attr(need, "data-look"), attr(need, "data-kind")], ["two", "question"]);
  assert.match(text(oneByAttr(need, "data-need-state")), /Which tax rule applies\?/);
  assert.equal(byAttr(need, "href", "/story/11").length, 2, "the id and the verb");
});

test("goal rail: the goal is a two-line row, a part's line a row keeping its tone and meta (row 22)", { timeout: 120000 }, async (t) => {
  const where = board3(t);
  where.store.change((list) => ({ status: 200, list: { ...list, batch: { name: "b", goal: "Ship checkout", ids: [4, 5], at: new Date().toISOString() } } }));
  const page = await get(await serve(t, where.main));
  const goal = rowOf(page, "data-goal-row");
  assert.equal(attr(goal, "data-look"), "two");
  assert.equal(text(oneByAttr(goal, "data-goal")), "Ship checkout");
  assert.match(text(oneByAttr(goal, "data-goal-merged")), /parts merged$/);
  const line = rowOf(oneByAttr(page, "data-rail-main", "1"), "data-rail-next");
  assert.deepEqual([attr(line, "data-look"), attr(line, "data-tone")], ["two", "dashed"]);
  assert.ok(byAttr(line, "data-part-meta").length);
});

test("Waiting first use: a two-line row whose Mark used still removes it (row 69)", { timeout: 120000 }, async (t) => {
  const where = board3(t);
  where.store.record({ story: "4", kind: "first-use", by: "you", data: { value: "waiting", try: "Open the cart" } });
  const dashboard = await serve(t, where.main);
  const page = await get(dashboard);
  const use = rowOf(page, "data-first-use", "4");
  assert.equal(attr(use, "data-look"), "two");
  assert.match(text(use), /Cart total Try: Open the cart Mark used$/);
  assert.equal(attr(oneByAttr(use, "data-mark-used"), "data-story-id"), "4");
  assert.equal((await post(dashboard, "/api/story/4/first-use", {})).status, 200);
  assert.equal(byAttr(await get(dashboard), "data-first-use", "4").length, 0, "used: the row goes");
});

test("On hold keeps its folded story (row 13)", { timeout: 120000 }, async (t) => {
  const page = await get(await serve(t, board3(t).main));
  assert.match(part(page, "col-hold"), /data-story="15"/);
});

test("Done: shipped and closed stories are one-line rows with their seven cells, under the same segments (row 70)", { timeout: 120000 }, async (t) => {
  const done = await get(await serve(t, board3(t).main), "/api/part/done");
  for (const [hook, id] of [["data-done-row", "16"], ["data-closed-row", "19"]]) {
    const row = rowOf(done, hook, id);
    assert.equal(attr(row, "data-look"), "one", hook);
    assert.equal(byAttr(row, "data-cell").length, 7, hook);
    assert.ok(byAttr(row, "href", `/story/${id}`).length, hook);
  }
  assert.deepEqual(byAttr(done, "data-done-seg").map((one) => attr(one, "data-done-seg")), ["all", "pr", "closed"]);
});
