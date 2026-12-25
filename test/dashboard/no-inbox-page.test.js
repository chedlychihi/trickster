// Journey no-inbox-page (#1021, docs/specs/no-inbox-page.md): the dashboard has the Board and Checks, new ideas are lines in the joined To do column (#1271),
// the old addresses land on the Board. A real server; the built file in a page without a browser (test/helpers/new-page.js).
//
// THE HOOKS the tests read, beside those of test/helpers/new-board-sample.js:
//   Idea    in [data-column="todo"]: one line [data-idea="<id>"] an idea, newest first
const test = require("node:test");
const assert = require("node:assert/strict");
const { sample, board, fixture, patch, legacyMove, lib, serve, ask, json, keyed, words, type, openPage, TOKEN } = require("../helpers/new-board-sample");

const DAY = 86400000;
const day = (offset) => new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);
function idea(where, title, fields = {}) {
  const made = where.store.change((list) => lib("story", "inbox.js").idea(list, title, { config: where.store.config, now: Date.now() })).item;
  patch(where, made.id, fields);
  return made.id;
}
const column = (page) => page.$('[data-column="todo"]');
const ideasOf = (page) => page.$$('[data-column="todo"] [data-idea]').map((el) => Number(el.getAttribute("data-idea")));
const todoOf = (page) => page.$$('[data-column="todo"] [data-card]').map((el) => Number(el.getAttribute("data-card")));
const head = (page) => words(column(page).querySelector("[data-column-head]"));
const filterCounts = (page) => page.$$("[data-filter] .cnt").map(words);

test("new ideas are lines in the joined column, a snoozed one left out, and To do, Needs you and the filter counts stay", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  const dashboard = await serve(t, where.main);
  const before = await board(t, dashboard, { address: "/" });
  const accepted = todoOf(before);
  const needs = words(before.$('[data-menu] [data-count="needs"]')), filters = filterCounts(before);
  assert.equal(accepted.length, 3, "the sample's accepted stories");
  const ids = [
    idea(where, "Night runs keep their mode", { details: "A night run stays in Normal mode. More words.", by: "claude" }),
    idea(where, "Colours of the footer"),
    idea(where, "Dates read the same everywhere", { addedAt: new Date(Date.now() - 20 * DAY).toISOString() }),
    idea(where, "Plans show an end date", { snoozeUntil: day(-1) }),
  ];
  const later = idea(where, "Search page is slow", { snoozeUntil: day(10) });
  const page = await board(t, dashboard, { address: "/" });
  await page.until(() => ideasOf(page).length === 4, 6000, "the ideas");
  assert.deepEqual([...ideasOf(page)].sort((a, b) => a - b), ids, "old, woken and agent-filed ideas; never the snoozed one");
  assert.ok(!page.$(`[data-idea="${later}"]`));
  assert.deepEqual(todoOf(page), accepted, "To do holds the accepted stories only");
  assert.match(head(page), /^To do and ideas\s*7/);
  assert.equal(words(page.$('[data-menu] [data-count="needs"]')), needs, "Needs you does not change");
  assert.deepEqual(filterCounts(page), filters, "nor do the filter counts");
  assert.equal(page.$(`[data-idea="${ids[0]}"]`).querySelector("button:not(.rc)"), null, "no button on the line but the eye (#1346)");
});

test("with no accepted story, the joined column still holds the ideas", { timeout: 120000 }, async (t) => {
  const where = fixture(t);
  for (const item of where.store.read().items) legacyMove(where.store, item.id, "done");
  const id = idea(where, "Colours of the footer");
  const page = await board(t, await serve(t, where.main), { address: "/" });
  await page.until(() => ideasOf(page).length, 6000, "the idea");
  assert.deepEqual(ideasOf(page), [id]);
  assert.match(head(page), /^To do and ideas\s*1/);
});

test("an idea card opens the story window, which has no accept or decline and says ideas are sorted in chat", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  const id = idea(where, "Colours of the footer");
  const page = await board(t, await serve(t, where.main), { address: "/" });
  await page.until(() => page.$(`[data-idea="${id}"]`), 6000, "the idea's line");
  page.$(`[data-idea="${id}"]`).click();
  await page.until(() => page.$(`[data-story-window="${id}"] .story-sub`), 6000, "the story window of the idea");
  const window = page.$(`[data-story-window="${id}"]`);
  await page.until(() => /\bchat\b/i.test(words(window)), 6000, "the sentence that ideas are sorted in chat");
  assert.deepEqual([...window.querySelectorAll("[data-control]")].map((el) => el.getAttribute("data-control")).filter((name) => name.startsWith("idea-")), []);
  assert.deepEqual([...window.querySelectorAll("button")].map(words).filter((text) => /accept|decline/i.test(text)), []);
});

test("the header's new idea button stays, its sentence names the Idea column, and the idea written appears there", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  const page = await board(t, await serve(t, where.main), { address: "/" });
  page.$('[data-control="idea"]').click();
  const field = () => page.$('[data-idea-window] [data-field="text"]');
  await page.until(field, 6000, "the window for a new idea");
  const said = words(page.$("[data-idea-window]"));
  assert.match(said, /under Idea/);
  assert.doesNotMatch(said, /Inbox/);
  page.$("[data-idea-window] [data-submit]").click();
  assert.deepEqual(page.writes(), [], "an empty idea is not sent");
  type(page, field(), "Show the time until the next merge");
  page.$("[data-idea-window] [data-submit]").click();
  await page.until(() => [...(column(page)?.querySelectorAll("[data-idea]") ?? [])].some((el) => words(el).includes("Show the time until the next merge")), 6000, "the new idea's line");
  assert.ok(where.store.read().items.some((one) => one.stage === "inbox" && one.title === "Show the time until the next merge"), "stored as an idea, stage unchanged");
});

test("the served menu has Board and Checks, with no Inbox entry or count", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  const dashboard = await serve(t, where.main);
  for (const route of ["/", "/checks"]) {
    const page = await openPage(t, dashboard, route, { storage: keyed() });
    assert.deepEqual(page.$$("[data-menu] [data-menu-item]").map((el) => [el.getAttribute("data-menu-item"), el.getAttribute("href")]), [["board", "/"], ["checks", "/checks"]], route);
    assert.equal(page.$('[data-menu] [data-count="inbox"]'), null, route);
  }
});

test("old Inbox addresses land on the Board, keyless and on this host only, and nothing is rewritten", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  const id = idea(where, "Colours of the footer");
  const dashboard = await serve(t, where.main);
  const stored = where.store.read().items;
  const { rightOf } = lib("dashboard", "routes.js");
  for (const route of ["/inbox", "/new/inbox", "/sweep", "/inbox?tab=old"]) {
    const answer = await new Promise((resolve, reject) => {
      require("node:http").get({ host: "127.0.0.1", port: dashboard.address().port, path: route, agent: false }, (res) => { res.resume(); resolve({ status: res.statusCode, location: res.headers.location }); }).on("error", reject);
    });
    assert.deepEqual(answer, { status: 302, location: "/" }, route);
    assert.equal(rightOf("GET", route.split("?")[0]), "read", route);
    assert.equal((await ask(dashboard, route, { host: "evil.example:80" })).status, 403, route);
  }
  const page = await board(t, dashboard, { address: "/#inbox" });
  assert.ok(page.$("[data-columns]"), "/#inbox loads the Board");
  assert.equal(json(await ask(dashboard, "/api/state")).stories.find((one) => one.id === id).stage, "inbox");
  assert.deepEqual(where.store.read().items, stored, "reading wrote nothing");
});

test("the write route that sorted ideas is gone, even with the key", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  const id = idea(where, "Colours of the footer");
  const dashboard = await serve(t, where.main);
  const stored = where.store.read().items.find((one) => one.id === id);
  const answer = await ask(dashboard, `/api/inbox/${id}/triage`, { method: "POST", origin: `http://127.0.0.1:${dashboard.address().port}`, token: TOKEN, body: { exit: "decline", reason: "no", expect: stored.updatedAt } });
  assert.equal(answer.status, 404);
  assert.equal(lib("dashboard", "routes.js").rightOf("POST", `/api/inbox/${id}/triage`), null);
  assert.deepEqual(where.store.read().items.find((one) => one.id === id), stored);
});
