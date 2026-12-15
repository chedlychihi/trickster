// #680, the Board's stage row (docs/specs/dashboard-plan.md "Board (part 2)", dashboard-plan-build.md "Test plan" 2,
// target docs/specs/pictures/dashboard-plan-1.png; keep-list rows 1, 2, 4, 23, 24). Read by data-* and visible text only.
const test = require("node:test");
const assert = require("node:assert/strict");
const { board3, serve, ask, byAttr, oneByAttr, attr, text } = require("../helpers/board3");
const { makeEnv } = require("../helpers/panel-env");

const T = { timeout: 120000 };
const get = async (dashboard, route = "/old") => { const answer = await ask(dashboard, route); assert.equal(answer.status, 200, route); return answer.body; };
const pageOf = async (t, route = "/old") => get(await serve(t, board3(t).main), route);
const columnsOf = (page) => byAttr(oneByAttr(page, "data-board-cols"), "data-ui", "column");
const STAGES = ["inbox", "todo", "spec", "tests", "building", "checks", "look", "merge"];

test("the stage columns are named as the mock, with Tests as its own column", T, async (t) => {
  const columns = columnsOf(await pageOf(t));

  assert.deepEqual(columns.map((one) => attr(one, "data-stage")), STAGES);
  const names = ["Inbox", "Todo", "Spec", "Tests", "Building", "Checks", "Look", "Merge"];
  columns.forEach((one, i) => assert.match(text(one), new RegExp(`^${names[i]} \\d+`), names[i]));
});

test("a story whose tests are being written is in Tests, not in Spec", T, async (t) => {
  const columns = columnsOf(await pageOf(t));
  const ids = (stage) => byAttr(columns.find((one) => attr(one, "data-stage") === stage), "data-story").map((one) => attr(one, "data-story"));

  assert.deepEqual(ids("tests"), ["5"]);
  assert.deepEqual(ids("spec"), []);
});

test("the Board has no pipeline counts strip", T, async (t) => {
  const page = await pageOf(t);

  assert.equal(byAttr(page, "data-legend").length, 0);
});

test("the Board has no group by main story option", T, async (t) => {
  const page = await pageOf(t, "/old?group=main");

  assert.equal(byAttr(page, "data-display").length, 0, "no Display choice");
  assert.equal(byAttr(page, "data-lane-label").length, 0, "an old ?group=main link draws no lanes");
  assert.deepEqual(columnsOf(page).map((one) => attr(one, "data-stage")), STAGES);
});

test("the head line counts no failed lanes", T, async (t) => {
  const page = await pageOf(t);

  assert.doesNotMatch(text(oneByAttr(page, "data-head")), /\d+ lanes? red/);
});

test("a column scrolls on its own: its card list carries the scroll mark (#806)", T, async (t) => {
  const page = await pageOf(t);

  assert.ok(byAttr(oneByAttr(page, "data-board-cols"), "data-scroll").length > 0);
});

test("each card's id is a copy button", T, async (t) => {
  const six = oneByAttr(await pageOf(t), "data-story", "6");

  const copy = oneByAttr(six, "data-copy-id");
  assert.ok(copy.startsWith("<button "));
  assert.equal(text(copy), "#6");
});

/** One card with its id button, the Board's scripts loaded → { env, click } */
function card() {
  const env = makeEnv(), { h } = env;
  const pill = h("span", {});
  const link = h("a", { class: "story story-card", href: "/story/6", "data-story": "6", "data-updated": "2026-01-01" },
    h("button", { type: "button", "data-copy-id": "" }, pill), h("b", { class: "card-title", title: 'Search "box" (v2)' }));
  // what client.js looks up as it loads, and the parser its panel read uses
  env.body.append(link, h("dialog", { "data-palette": "" }), h("input", { "data-palette-input": "" }), h("dialog", { "data-idea": "" }),
    h("button", { "data-idea-open": "" }), h("button", { "data-idea-cancel": "" }));
  env.window.DOMParser = class { parseFromString() { return { querySelector: () => null }; } };
  env.load("client.js", "board-keys.js", "board-actions.js", "board-peek.js"); // the page's order: client.js first
  return { env, click: () => env.dispatch(pill, "click") };
}

test("a click on a card's id copies '#n (title)', says so and does not open the story", T, async () => {
  const { env, click } = card();

  const event = click();
  await env.flush();

  assert.deepEqual(env.clipboard, ['#6 (Search "box" (v2))']);
  assert.deepEqual(env.toasts.map((one) => one.text), ['Copied #6 (Search "box" (v2))']);
  assert.equal(event.defaultPrevented, true, "the card's link is not followed");
  assert.deepEqual(env.fetches.map((one) => one.url), [], "no story panel is read");
});

test("Space on the id button is left to the button, not the card's in-place peek", T, () => {
  const { env } = card();
  env.active = env.body.querySelector("[data-copy-id]");

  const event = env.dispatch(env.active, "keydown", { key: " " });

  assert.equal(event.defaultPrevented, false);
  assert.equal(env.body.querySelector("[data-peek]"), null);
});

test("a refused clipboard shows the text to copy by hand", T, async () => {
  const { env, click } = card();
  env.window.navigator.clipboard.writeText = async () => { throw new Error("denied"); };

  click();
  await env.flush();

  assert.deepEqual(env.toasts.map((one) => one.text), ['Not copied, copy it by hand: #6 (Search "box" (v2))']);
});
