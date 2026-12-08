// #406 part 9 journey (docs/specs/dashboard-components.md, Test plan; keep-list rows 1, 2, 23, 47): one stage row of `column`s,
// the Inbox stale count on its head, the panel's stepper and the bars of parts as `stageGraph`. Read by data-*, never a class.
const test = require("node:test");
const assert = require("node:assert/strict");
const { board3, linked, serve, ask, post, stream, byAttr, oneByAttr, attr, text } = require("../helpers/board3");

const get = async (dashboard, route = "/") => { const answer = await ask(dashboard, route); assert.equal(answer.status, 200, route); return answer.body; };
const columnsOf = (page) => byAttr(oneByAttr(page, "data-board-cols"), "data-ui", "column");
const STAGES = ["inbox", "todo", "spec", "building", "checks", "look", "merge", "done"];

test("every stage draws one column in order; an empty stage and Done are the slim box (rows 1, 2)", { timeout: 120000 }, async (t) => {
  const where = board3(t);
  where.move(8, "done");
  const columns = columnsOf(await get(await serve(t, where.main)));
  assert.deepEqual(columns.map((one) => attr(one, "data-stage")), STAGES);
  const of = (id) => columns.find((one) => attr(one, "data-stage") === id);
  assert.equal(attr(of("look"), "data-empty"), "true");
  assert.equal(attr(of("look"), "data-empty-strip"), "look");
  assert.equal(attr(of("look"), "href"), "?stage=look");
  assert.match(text(of("look")), /^Your look 0$/);
  assert.equal(attr(of("done"), "data-empty"), "true");
  assert.match(text(of("done")), /^Done [1-9]\d*$/);
  assert.equal(attr(of("done"), "data-empty-strip"), null, "Done holds stories: not an empty stage");
});

test("the Inbox column holds its stories and carries the stale count on its head (row 23)", { timeout: 120000 }, async (t) => {
  const page = await get(await serve(t, board3(t).main));
  const inbox = oneByAttr(page, "data-col", "inbox");
  assert.deepEqual(byAttr(inbox, "data-story").map((card) => Number(attr(card, "data-story"))), [22, 24, 25, 26], "the snoozed one is out");
  const head = oneByAttr(inbox, "data-col-head", "inbox");
  assert.match(text(head), /^Inbox 4 1 stale$/);
});

test("?col= keeps one stage's cards; the Inbox part is its column (row 1)", { timeout: 120000 }, async (t) => {
  const dashboard = await serve(t, board3(t).main);
  const filtered = await get(dashboard, "/?col=building");
  assert.deepEqual(byAttr(oneByAttr(filtered, "data-board-cols"), "data-col").map((one) => attr(one, "data-col")), ["building"]);
  assert.equal(byAttr(await get(dashboard, "/api/part/col-inbox"), "data-col", "inbox").length, 1);
});

test("a Snooze from the triage route announces the Inbox column to an open page", { timeout: 120000 }, async (t) => {
  const where = board3(t);
  const dashboard = await serve(t, where.main);
  const reader = await stream(t, dashboard);
  await reader.waitFor((one) => one.events.length >= 1);
  const expect = where.store.read().items.find((one) => one.id === 22).updatedAt;
  assert.equal((await post(dashboard, "/api/inbox/22/triage", { exit: "snooze", until: "2099-01-01", expect })).status, 200);
  const changed = (one) => one.events.filter((event) => event.event === "changed");
  await reader.waitFor((one) => changed(one).length >= 1);
  assert.ok(changed(reader)[0].data.parts.includes("col-inbox"), String(changed(reader)[0].data.parts));
});

test("Group by main: the heads carry the grid rule the client applies", { timeout: 120000 }, async (t) => {
  const heads = oneByAttr(await get(await serve(t, board3(t).main), "/?group=main"), "data-grid");
  assert.match(attr(heads, "data-grid"), /^(?:(?:minmax\(170px,1fr\)|34px) ?){6}$/);
});

test("the panel's stepper shows nine steps with the time under each reached one (row 47)", { timeout: 120000 }, async (t) => {
  const where = board3(t);
  const panel = await get(await serve(t, where.main), "/api/part/panel-6");
  const stepper = oneByAttr(panel, "data-ui", "stage-graph");
  assert.equal(attr(stepper, "data-look"), "stepper");
  const steps = byAttr(stepper, "data-step");
  assert.deepEqual(steps.map((one) => attr(one, "data-step")), ["inbox", "todo", "spec", "tests", "building", "checks", "look", "merge", "done"]);
  assert.match(text(steps.find((one) => attr(one, "data-state") === "now")), /^Building \d\d:\d\d$/);
  assert.doesNotMatch(text(steps.at(-1)), /\d/, "a step not reached has no time");
});

test("the sub-stories section and the parts track are bars", { timeout: 120000 }, async (t) => {
  const where = linked(t);
  const dashboard = await serve(t, where.main);
  const subs = oneByAttr(await get(dashboard, `/api/part/panel-${where.A}`), "data-subs");
  assert.equal(attr(oneByAttr(subs, "data-ui", "stage-graph"), "data-look"), "bar");
  const track = oneByAttr(await get(dashboard, "/?group=main"), "data-parts-track");
  assert.deepEqual([attr(track, "data-ui"), attr(track, "data-look")], ["stage-graph", "bar"]);
});

test("In flight draws no per-job node graph", { timeout: 120000 }, async (t) => {
  const page = await get(await serve(t, board3(t).main));
  assert.equal(byAttr(page, "data-check-running", "2000-running").length, 1);
  assert.equal(byAttr(page, "data-graph").length + byAttr(page, "data-node").length, 0);
});
