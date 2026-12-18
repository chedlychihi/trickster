// Journey new-inbox, part 5 of docs/specs/new-dashboard.md (#941, value 7; pictures dash-24..27): the Inbox at /inbox, the list left and
// the idea right, one key to sort each idea with Undo for 8 s, then one write to POST /api/inbox/<id>/triage; New, Later and Old;
// "+ Idea"; and the swap: / is the new Board. A real server; the built file in a page without a browser (test/helpers/new-page.js).
//
// THE HOOKS the tests read (the builder gives the page these `data-` names):
//   list    [data-inbox]; [data-inbox-tab="new|later|old"] (aria-pressed) with [data-tab-count]; [data-idea="<id>"] a row, the open one
//           aria-current="true", [data-quick] the "small, can go at once" mark; input[data-search]; [data-inbox-order="old|new"],
//           [data-inbox-filter="mine"]; [data-inbox-empty]; [data-menu] [data-count="inbox"] the New number
//   idea    [data-idea-detail="<id>"]; controls (data-control) idea-todo (its text names the home), idea-no, idea-same, idea-later;
//           keys 1 to 4 and J, K (keydown on the page); [data-big="<main id>"] a choice of a bigger story; [data-similar="<id>"] with
//           [data-why-similar]; [data-same="<id>"] a story to pick after idea-same
//   after   one [data-undo] on the page; [data-reason] a refusal's words; [data-why] why the controls are off
//   + Idea  [data-control="idea"] in the head of every new page; [data-idea-window] (role=dialog) with [data-field="text"], [data-submit]
const test = require("node:test");
const assert = require("node:assert/strict");
const { patch, add, ago, keyed, words, type, serve, ask, json, lib, fixture, openPage } = require("../helpers/new-board-sample");

const DAY = 86400000;
const NO = "not doing (owner, at the dashboard)";

/** Fixture stories 1..4 (3 is "Search page"), a main story, three fresh ideas (newest first: one, two, slow), one old and one snoozed */
function sample(t) {
  const where = fixture(t);
  const main = add(where, { title: "Dashboard", kind: "feature" }).id;
  patch(where, main, { level: "main", mainState: "active" });
  const idea = (title, days, fields = {}) => {
    const made = where.store.change((list) => lib("story", "inbox.js").idea(list, title, { config: where.store.config, now: Date.now() })).item;
    const at = ago(days * DAY);
    patch(where, made.id, { addedAt: at, touchedAt: at, updatedAt: at, expiresAt: new Date(Date.now() + 60 * DAY).toISOString(), ...fields });
    return made.id;
  };
  const ids = {
    main,
    one: idea("Night runs keep their mode", 0.1, { parent: main, details: "A night run stays in Normal mode." }),
    two: idea("Colours of the footer", 1, { by: "claude" }),
    slow: idea("Search page is slow", 2),
    old: idea("Dates read the same everywhere", 20, { parent: main, size: "S" }),
    later: idea("Plans show an end date", 3, { snoozeUntil: new Date(Date.now() + 10 * DAY).toISOString().slice(0, 10) }),
  };
  return { where, ids };
}
const story = (where, id) => where.store.read().items.find((one) => one.id === id);
const shown = (page) => page.$$("[data-idea]").map((el) => Number(el.getAttribute("data-idea")));
const open = (page) => Number(page.$("[data-idea-detail]")?.getAttribute("data-idea-detail") || 0);
const count = (page) => words(page.$("[data-menu] [data-count=\"inbox\"]"));
const control = (page, id) => page.$(`[data-control="${id}"]`);
const press = (page, name, more = {}, on = page.doc.body) => {
  const event = new (page.doc.defaultView.KeyboardEvent)("keydown", { bubbles: true, cancelable: true });
  Object.assign(event, { key: name, ...more });
  on.dispatchEvent(event);
};
async function inbox(t, dashboard, { storage = keyed(), first } = {}) {
  const page = await openPage(t, dashboard, "/inbox", { storage });
  await page.until(() => page.$("[data-inbox]") && (!first || open(page) === first), 6000, "the Inbox with its newest idea open");
  return page;
}
/** Past the 8 s of Undo, then the n-th write is out and answered */
async function written(page, n = 1) {
  await page.advance(8500);
  await page.until(() => page.writes().length >= n && page.pending() === 0, 6000, `write ${n}`);
  return page.writes()[n - 1];
}
async function start(t) {
  const { where, ids } = sample(t);
  const dashboard = await serve(t, where.main);
  return { where, ids, dashboard };
}

test("the Inbox lists the ideas left, newest first, the first one open, with the same number in the tab and the menu", { timeout: 120000 }, async (t) => {
  const { ids, dashboard } = await start(t);
  const page = await inbox(t, dashboard, { first: ids.one });
  assert.deepEqual(shown(page), [ids.one, ids.two, ids.slow], "new ideas only: not the old one, not the snoozed one");
  assert.equal(page.$(`[data-idea="${ids.one}"]`).getAttribute("aria-current"), "true");
  assert.equal(count(page), "3");
  assert.equal(words(page.$('[data-inbox-tab="new"] [data-tab-count]')), "3");
  assert.equal(words(page.$('[data-inbox-tab="later"] [data-tab-count]')), "1");
  assert.equal(words(page.$('[data-inbox-tab="old"] [data-tab-count]')), "1");
  assert.match(words(control(page, "idea-todo")), /Dashboard/, "what key 1 will write stands beside it: the proposed home");
  press(page, "j");
  assert.equal(open(page), ids.two, "J opens the next one");
  press(page, "k");
  assert.equal(open(page), ids.one, "K the one before");
});

test("key 1 sends an idea to To do under its home after 8 seconds, the next opens and the counts follow; the next idea takes the last home", { timeout: 120000 }, async (t) => {
  const { where, ids, dashboard } = await start(t);
  const page = await inbox(t, dashboard, { first: ids.one });
  const expect = story(where, ids.one).updatedAt;
  press(page, "1");
  assert.deepEqual(shown(page), [ids.two, ids.slow], "the idea leaves the list at once");
  assert.equal(open(page), ids.two, "the next one opens");
  assert.equal(count(page), "2");
  assert.equal(page.$$("[data-undo]").length, 1, "Undo stands in one place");
  await page.advance(7000);
  assert.deepEqual(page.writes(), [], "nothing is sent within 8 s");
  const write = await written(page);
  assert.deepEqual([write.path, write.body], [`/api/inbox/${ids.one}/triage`, { exit: "accept", main: ids.main, expect }]);
  assert.equal(story(where, ids.one).stage, "todo");
  assert.match(words(control(page, "idea-todo")), /Dashboard/, "an idea with no home takes the last one used here");
  press(page, "1");
  assert.deepEqual((await written(page, 2)).body.main, ids.main);
});

test("key 1 with no proposed home and none used before asks for one and sends nothing until it is picked", { timeout: 120000 }, async (t) => {
  const { where, ids, dashboard } = await start(t);
  const page = await inbox(t, dashboard, { first: ids.one });
  press(page, "j");
  press(page, "1");
  assert.deepEqual(shown(page), [ids.one, ids.two, ids.slow], "the idea stays");
  await page.advance(9000);
  assert.deepEqual(page.writes(), []);
  await page.until(() => page.$(`[data-big="${ids.main}"]`), 6000, "the choice of a bigger story");
  page.$(`[data-big="${ids.main}"]`).click();
  press(page, "1");
  const write = await written(page);
  assert.deepEqual([write.path, write.body.exit, write.body.main], [`/api/inbox/${ids.two}/triage`, "accept", ids.main]);
  assert.equal(story(where, ids.two).parent, ids.main);
});

test("key 2 is not doing with the owner's reason, key 4 is later in 14 days, and each moves the counts", { timeout: 120000 }, async (t) => {
  const { where, ids, dashboard } = await start(t);
  const page = await inbox(t, dashboard, { first: ids.one });
  press(page, "2");
  const no = await written(page);
  assert.deepEqual([no.path, no.body.exit, no.body.reason], [`/api/inbox/${ids.one}/triage`, "decline", NO]);
  press(page, "4");
  const later = await written(page, 2);
  const day = (ms) => [new Date(ms).toISOString().slice(0, 10), new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 10)];
  assert.equal(later.body.exit, "snooze");
  assert.ok(day(page.clock.t + 14 * DAY).includes(later.body.until), `14 days from now, got ${later.body.until}`);
  assert.equal(story(where, ids.two).snoozeUntil?.slice(0, 10), later.body.until);
  await page.until(() => words(page.$('[data-inbox-tab="later"] [data-tab-count]')) === "2", 6000, "Later counts it");
  assert.equal(count(page), "1");
  press(page, "2");
  await written(page, 3);
  await page.until(() => page.$("[data-inbox-empty]"), 6000, "the empty Inbox says so");
});

test("Undo brings a sorted idea back, open, and nothing is sent; a page that closes sends what waits, once", { timeout: 120000 }, async (t) => {
  const { ids, dashboard } = await start(t);
  const page = await inbox(t, dashboard, { first: ids.one });
  press(page, "2");
  page.$("[data-undo]").click();
  assert.deepEqual(shown(page), [ids.one, ids.two, ids.slow]);
  assert.equal(open(page), ids.one);
  assert.equal(count(page), "3");
  await page.advance(12000);
  assert.deepEqual(page.writes(), []);
  press(page, "2");
  page.fire("pagehide");
  await page.until(() => page.writes().length === 1, 6000, "the write when the page closes");
  assert.equal(page.writes()[0].keepalive, true);
  await page.advance(12000);
  assert.equal(page.writes().length, 1);
});

test("a similar story is offered with its reason, and key 3 makes the idea the same as the one picked", { timeout: 120000 }, async (t) => {
  const { where, ids, dashboard } = await start(t);
  const page = await inbox(t, dashboard, { first: ids.one });
  press(page, "j");
  press(page, "j");
  await page.until(() => page.$('[data-similar="3"]'), 6000, "the similar story, Search page");
  assert.ok(words(page.$('[data-similar="3"] [data-why-similar]')), "with why it is offered");
  press(page, "3");
  assert.deepEqual(page.writes(), [], "key 3 asks which story first");
  await page.until(() => page.$('[data-same="3"]'), 6000, "the stories to pick from");
  page.$('[data-same="3"]').click();
  const write = await written(page);
  assert.deepEqual([write.path, write.body.exit, write.body.to], [`/api/inbox/${ids.slow}/triage`, "duplicate", 3]);
  assert.equal(story(where, ids.slow).stage === "inbox" && !story(where, ids.slow).resolution, false, "it left the Inbox");
});

test("Old holds what waits over 14 days with its home and the quick wins; search, order and Your ideas narrow the list", { timeout: 120000 }, async (t) => {
  const { ids, dashboard } = await start(t);
  const page = await inbox(t, dashboard, { first: ids.one });
  type(page, page.$("input[data-search]"), "footer");
  assert.deepEqual(shown(page), [ids.two]);
  type(page, page.$("input[data-search]"), "");
  page.$('[data-inbox-filter="mine"]').click();
  assert.deepEqual(shown(page), [ids.one, ids.slow], "not the one an agent filed");
  page.$('[data-inbox-filter="mine"]').click();
  page.$('[data-inbox-order="old"]').click();
  assert.deepEqual(shown(page), [ids.slow, ids.two, ids.one]);
  page.$('[data-inbox-tab="old"]').click();
  assert.deepEqual(shown(page), [ids.old]);
  const line = page.$(`[data-idea="${ids.old}"]`);
  assert.match(words(line), /Dashboard/, "its proposed home");
  assert.ok(line.querySelector("[data-quick]"), "a small one is marked");
  page.$('[data-inbox-tab="later"]').click();
  assert.deepEqual(shown(page), [ids.later]);
});

test("a refused sort says why and the idea is back; without the key the keys and controls do nothing", { timeout: 120000 }, async (t) => {
  const { where, ids, dashboard } = await start(t);
  const page = await inbox(t, dashboard, { first: ids.one });
  press(page, "2");
  page.drop(20);
  patch(where, ids.one, { updatedAt: new Date(Date.now() + 5000).toISOString() });
  await written(page);
  await page.until(() => page.$("[data-reason]") && shown(page).includes(ids.one), 6000, "the refusal and the idea back");
  assert.match(words(page.$("[data-reason]")), /changed since/);
  const look = await inbox(t, dashboard, { storage: new Map(), first: ids.one });
  assert.equal(control(look, "idea-no").hasAttribute("disabled"), true);
  assert.match(words(look.$("[data-why]")), /only look/i);
  press(look, "2");
  await look.advance(9000);
  assert.deepEqual(look.writes(), []);
  assert.equal(shown(look).length, 3);
});

test("+ Idea on the Inbox and the Board adds an idea to the Inbox; an empty one sends nothing; its typing sorts nothing", { timeout: 120000 }, async (t) => {
  const { where, ids, dashboard } = await start(t);
  const page = await inbox(t, dashboard, { first: ids.one });
  control(page, "idea").click();
  await page.until(() => page.$("[data-idea-window] [data-field=\"text\"]"), 6000, "the window for a new idea");
  const field = () => page.$("[data-idea-window] [data-field=\"text\"]");
  page.$("[data-idea-window] [data-submit]").click();
  await page.advance(9000);
  assert.deepEqual(page.writes(), [], "an empty idea is not sent");
  press(page, "2", {}, field());
  assert.equal(shown(page).length, 3, "a key typed in the field sorts nothing");
  type(page, field(), "Show the time until the next merge");
  press(page, "Enter", { ctrlKey: true }, field());
  const write = await written(page);
  assert.deepEqual([write.path, write.body.text], ["/api/stories", "Show the time until the next merge"]);
  await page.until(() => count(page) === "4", 6000, "the new idea counts");
  assert.ok(where.store.read().items.some((one) => one.stage === "inbox" && one.title === "Show the time until the next merge"));
  const board = await openPage(t, dashboard, "/", { storage: keyed() });
  await board.until(() => control(board, "idea"), 6000, "+ Idea on the Board");
});

test("the swap: / is the new Board, the menu leads to /inbox and every read of /inbox needs no key", { timeout: 120000 }, async (t) => {
  const { dashboard } = await start(t);
  for (const route of ["/", "/inbox"]) {
    const answer = await ask(dashboard, route);
    assert.equal(answer.status, 200, route);
    assert.match(answer.body, /<div[^>]*\sid="app"[^>]*\sdata-project=/, `${route} is a new page`);
    assert.match(answer.body, /<a[^>]*data-menu-item="inbox"[^>]*href="\/inbox"/);
  }
  assert.equal(lib("dashboard", "routes.js").rightOf("GET", "/inbox"), "read");
  assert.equal((await ask(dashboard, "/inbox", { host: "evil.example:80" })).status, 403);
  assert.equal(json(await ask(dashboard, "/api/state")).status.stages.inbox > 0, true);
});
