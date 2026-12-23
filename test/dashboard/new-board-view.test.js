// Journey new-board (second file), part 3 of docs/specs/new-dashboard.md (#939, values 4, 5, 8, 10): the strips that open in place and stay open,
// the cards per stage with the empty stages as one slim rail, the short titles, search and filter in the address, a change that moves only its own
// card. The hooks are listed in test/helpers/new-board-sample.js. Done and "since you left" are in new-board-done.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { sample, board, words, stateOf, patch, serve, ago, type, openRow, keyed, add, lib } = require("../helpers/new-board-sample");
const { statusProject } = require("../helpers/status-band");
const { EVIL } = require("../helpers/dashboard-live");

const ids = (page, sel) => page.$$(sel).map((one) => Number(one.getAttribute("data-card") ?? one.getAttribute("data-result")));
const columns = (page) => page.$$("[data-columns] > *").map((one) => (one.hasAttribute("data-rail") ? `rail:${one.getAttribute("data-stages")}` : `column:${one.getAttribute("data-column")}`));
const cardOf = (page, id) => { const el = page.$(`[data-card="${id}"]`); assert.ok(el, `the card of #${id} is there`); return el; };
const running = (where) => { fs.mkdirSync(path.join(where.dir, "checks"), { recursive: true }); fs.writeFileSync(path.join(where.dir, "checks", "5000-live.json"), JSON.stringify({ at: ago(2 * 60000), branch: "feature/a-3-search", story: 3, lanes: [{ name: "unit", status: "green", seconds: 40 }, { name: "dashboard", status: "running", seconds: 0 }] })); };

test("one column per stage that has cards, and the empty stages next to each other are one slim rail at their place", { timeout: 120000 }, async (t) => {
  const dashboard = await serve(t, sample(t).where.main);
  const page = await board(t, dashboard);
  assert.deepEqual(columns(page), ["column:todo", "rail:spec tests", "column:building", "rail:checks", "column:look", "rail:merge"]);
  assert.deepEqual(ids(page, '[data-column="todo"] [data-card]'), [1, 2, 6], "the cards of a stage, in the story's order");
  assert.deepEqual(ids(page, '[data-column="building"] [data-card]'), [3]);
  assert.deepEqual(ids(page, '[data-column="look"] [data-card]'), [5]);
  assert.match(words(page.$('[data-column="todo"] [data-column-head]')), /To do\s*3/, "the head: the stage's word and its count");
  assert.match(words(page.$('[data-column="look"] [data-column-head]')), /Look\s*1/);
  assert.equal(page.$("[data-rail][data-stages=\"spec tests\"]").getAttribute("aria-label"), "No stories in Spec, Tests");
  assert.equal(page.$("[data-card=\"4\"]"), null, "a finished story is no card: it is under Done");
});

test("a card shows the short title, the first sentence, its labels and leads to the story; text is never markup", { timeout: 120000 }, async (t) => {
  const dashboard = await serve(t, sample(t).where.main);
  const page = await board(t, dashboard);
  assert.equal(words(page.$("[data-card=\"1\"] [data-card-title]")), "Cart", "the short title, not the whole one");
  assert.ok(!page.$("[data-card=\"1\"] [data-card-about]"), "a To do card has no description line (tracks-tidy R6; other columns keep it: board-todo-orderof)");
  assert.equal(words(page.$("[data-card=\"2\"] [data-card-title]")), `${EVIL} title`, "a title with markup is text");
  assert.equal(page.$("img"), null);
  assert.deepEqual(page.$$("[onerror]"), []);
  const cut = words(page.$("[data-card=\"6\"] [data-card-title]"));
  assert.ok(cut.length <= 61 && cut.endsWith("…") && cut.startsWith("A very long technical name"), `no short title: the title cut at a word with an ellipsis (${cut})`);
  assert.match(words(page.$("[data-card=\"3\"] [data-card-labels]")), /builder/i, "the label of the agent who works on it");
  const card = cardOf(page, 3);
  assert.equal((card.localName === "a" ? card : card.querySelector("a[href]")).getAttribute("href"), "/story/3", "a click leads to the story's address");
});

test("under the needs: one strip each for the plan, the check and the agents, with a state and a time; they open in place and stay open after a reload", { timeout: 120000 }, async (t) => {
  const where = sample(t, { placed: false }).where;
  running(where);
  const storage = keyed();
  const dashboard = await serve(t, where.main);
  const one = await board(t, dashboard, { storage });
  assert.deepEqual(one.$$("[data-strip]").map((el) => el.getAttribute("data-strip")), ["checks", "agents", "plan"]);
  assert.match(words(one.$('[data-strip="checks"] summary')), /running 2 min/, "its state and one time with its verb");
  assert.match(words(one.$('[data-strip="agents"] summary')), /1 quiet/); // the sample's agent gave no sign for 10 min (quietMinutes, #965)
  const before = one.requests.length;
  for (const strip of ["plan", "checks", "agents"]) one.$(`[data-strip="${strip}"] summary`).click();
  assert.equal(one.$$("[data-strip][open]").length, 3, "they open where they are");
  assert.deepEqual(one.requests.slice(before).map((asked) => asked.path), ["/api/plan"], "only the Plan reads, its goal and finished lists (#965)");
  one.$('[data-strip="checks"] [data-check] summary').click(); // a check's parts stand in its open row (#965)
  assert.deepEqual(one.$$('[data-strip="checks"] [data-lane]').map((el) => el.getAttribute("data-lane")), ["unit", "dashboard"], "the check's parts");
  assert.match(words(one.$('[data-strip="agents"]')), /Search page/, "what the agent does");
  openRow(one, 2);
  one.close();
  const two = await board(t, dashboard, { storage });
  assert.equal(two.$$("[data-strip][open]").length, 3, "the strips are open again");
  assert.equal(two.$('[data-need="2"]').hasAttribute("open"), false, "a needs row starts closed");
});

test("a card of a story with steps shows a small bar and 'n of m'; one without steps shows none", { timeout: 120000 }, async (t) => {
  const where = sample(t).where;
  patch(where, 1, { steps: [{ id: 1, text: "first", done: true }, { id: 2, text: "second", done: false }, { id: 3, text: "third", done: false }], nextStep: 4 });
  const page = await board(t, await serve(t, where.main));
  assert.match(words(cardOf(page, 1).querySelector("[data-card-progress]")), /1 of 3/);
  assert.equal(cardOf(page, 2).querySelector("[data-card-progress]"), null, "no steps, no bar");
});

test("the plan strip shows its tracks as progress with their numbers", { timeout: 120000 }, async (t) => {
  const where = statusProject(t);
  const dashboard = await serve(t, where.main);
  const plan = (await stateOf(dashboard)).plan;
  assert.ok(plan.tracks.length >= 2, "the fixture has tracks");
  const page = await board(t, dashboard);
  page.$('[data-strip="plan"] summary').click();
  assert.deepEqual(page.$$("[data-track]").map((el) => el.getAttribute("data-track")).sort(), plan.tracks.map((track) => String(track.id)).sort()); // the Plan puts a waiting or working track first (#965)
  for (const track of plan.tracks) assert.match(page.$(`[data-track="${track.id}"] [data-track-toggle] [aria-label]`).getAttribute("aria-label"), new RegExp(`${track.name}.*${track.done} of ${track.all} done`));
  assert.match(words(page.$('[data-strip="plan"] summary')), new RegExp(`${plan.done} of ${plan.all} stories done|no line set`));
});

test("Stop on the running check asks first; the question can be turned down; yes sends the stop", { timeout: 120000 }, async (t) => {
  const where = sample(t).where;
  running(where);
  const page = await board(t, await serve(t, where.main));
  page.$('[data-strip="checks"] summary').click();
  page.$('[data-strip="checks"] [data-check] summary').click();
  page.$('[data-strip="checks"] [data-control="stop-check"]').click();
  assert.match(words(page.$("[data-dialog]")), /Stop this check\?/);
  assert.deepEqual(page.writes(), [], "nothing is sent before the answer");
  page.$("[data-dialog] [data-cancel]").click();
  assert.equal(page.$("[data-dialog]"), null);
  assert.deepEqual(page.writes(), []);
  page.$('[data-strip="checks"] [data-control="stop-check"]').click();
  page.$("[data-dialog] [data-confirm]").click();
  await page.until(() => page.writes().length === 1, 6000, "the stop");
  assert.deepEqual([page.writes()[0].method, page.writes()[0].path], ["POST", "/api/checks/5000-live/stop"]);
  assert.equal(page.$("[data-dialog]"), null, "the question closes");
});

test("search lists stories by title, number and label, and stands in the address; a filter does too", { timeout: 120000 }, async (t) => {
  const dashboard = await serve(t, sample(t).where.main);
  const page = await board(t, dashboard);
  const search = page.$("input[data-search]");
  type(page, search, "search");
  assert.deepEqual(ids(page, "[data-search-results] [data-result]"), [3], "a word of a title");
  assert.match(page.url(), /[?&]q=search\b/, "the address holds the search");
  type(page, search, "#5");
  assert.deepEqual(ids(page, "[data-search-results] [data-result]"), [5], "a number");
  type(page, search, "builder");
  assert.deepEqual(ids(page, "[data-search-results] [data-result]"), [3], "a label");
  type(page, search, "zzzz");
  await page.advance(250); // the finished stories are asked after 200 ms (#1175)
  await page.until(() => /No story matches/.test(words(page.$("[data-search-results]"))), 6000, "no match, once both answered");
  assert.match(words(page.$("[data-search-results]")), /No story matches/);
  type(page, search, "");
  assert.doesNotMatch(page.url(), /[?&]q=/, "an empty search leaves the address");
  const reopened = await board(t, dashboard, { address: "/new?q=search" });
  assert.equal(reopened.$("input[data-search]").value, "search", "an address with a search opens with it");
  assert.deepEqual(ids(reopened, "[data-search-results] [data-result]"), [3]);
});

test("the filter 'Needs you' shows only the stories that wait for the owner, stands in the address, and says so when nothing matches", { timeout: 120000 }, async (t) => {
  const dashboard = await serve(t, sample(t).where.main);
  const page = await board(t, dashboard);
  page.$('[data-filter="needs"]').click();
  assert.deepEqual(ids(page, "[data-card]"), [2, 5]);
  assert.match(page.url(), /[?&]f=needs\b/);
  page.$('[data-filter="needs"]').click();
  assert.deepEqual(ids(page, "[data-card]"), [1, 2, 6, 3, 5], "off again: every card");
  assert.doesNotMatch(page.url(), /[?&]f=/);
  const failed = await board(t, dashboard, { address: "/new?f=failed" });
  assert.deepEqual(ids(failed, "[data-card]"), [], "no story has a failed check here");
  assert.match(words(failed.$("[data-columns]")), /No story matches Failed/);
  failed.$('[data-filter="clear"]').click();
  assert.deepEqual(ids(failed, "[data-card]"), [1, 2, 6, 3, 5]);
  const needs = await board(t, dashboard, { address: "/new?f=needs" });
  assert.deepEqual(ids(needs, "[data-card]"), [2, 5], "an address with a filter opens with it");
});

test("a change to one story moves only its own card: the others, the open strips and the open row are not touched", { timeout: 120000 }, async (t) => {
  const where = sample(t, { placed: false }).where;
  const dashboard = await serve(t, where.main);
  const page = await board(t, dashboard);
  page.$('[data-strip="agents"] summary').click(); // not the Plan: it names every story, the changed one too (#965)
  openRow(page, 5);
  const [others, strip, open] = [[2, 3, 5].map((id) => cardOf(page, id)), page.$('[data-strip="agents"]'), page.$('[data-need="5"]')];
  page.doc.log.length = 0;
  patch(where, 1, { short: "Cart basket" });
  await page.until(() => words(page.$("[data-card=\"1\"] [data-card-title]")) === "Cart basket", 6000, "the card's new title");
  for (const el of others) assert.equal(page.touched(el), false, "another card was left alone");
  assert.equal(page.touched(strip), false, "the open strip was left alone");
  assert.equal(page.touched(open), false, "so was the open row");
  assert.equal(open.hasAttribute("open"), true, "and it stayed open");
});

test("the To do column stands in the order of work: what the plan does next with its place, then each track under its name, then Other, then the new ideas; a search keeps the order and drops empty groups", { timeout: 120000 }, async (t) => {
  const where = statusProject(t);
  const late = [];
  const tracks = lib("story", "tracks.js");
  assert.ok(!tracks.write(where.store, (plan, list) => tracks.VERBS.add({ words: ["Late"], direction: "go", now: Date.now() }, plan, list)).error, "fixture: the track");
  for (let at = 1; at <= 8; at++) late.push(add(where, { title: `Late ${at}`, kind: "chore" }, "late").id);
  const dashboard = await serve(t, where.main);
  const page = await board(t, dashboard);
  const column = '[data-column="todo"]';
  while (page.$(`${column} .more`)) page.$(`${column} .more`).click(); // the column draws five first, the rest on a click
  const todo = (await stateOf(dashboard)).plan.todo;
  const shown = ids(page, `${column} [data-card]`);
  assert.deepEqual(shown.slice(0, todo.length), todo.map((one) => one.id), "the order is the server's");
  assert.deepEqual(page.$$(`${column} [data-group]`).map((el) => words(el)), ["Next in the plan", "Late", "Other", "New ideas"]);
  assert.deepEqual(page.$$(`${column} [data-card-place]`).map((el) => words(el)), ["1", "2", "3", "4", "5", "6"], "the place of the next ones, as a small number");
  const every = page.$$(`${column} [data-card]`).length;
  const filtered = await board(t, dashboard, { address: "/new?f=needs" });
  const heads = filtered.$$(`${column} [data-group]`);
  assert.ok(filtered.$$(`${column} [data-card]`).length < every, "the filter hides stories");
  assert.ok(heads.length < 3 && heads.every((head) => head.nextSibling?.hasAttribute?.("data-card")), "a group with no story left has no head");
  const kept = ids(filtered, `${column} [data-card]`);
  assert.deepEqual(kept, todo.map((one) => one.id).filter((id) => kept.includes(id)), "the rest keep the server's order");
});
