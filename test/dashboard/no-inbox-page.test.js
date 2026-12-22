// Journey no-inbox-page (#1021, docs/specs/no-inbox-page.md): the dashboard has the Board and Checks, new ideas are cards in To do,
// the old addresses land on the Board. A real server; the built file in a page without a browser (test/helpers/new-page.js).
//
// THE HOOKS the tests read, beside those of test/helpers/new-board-sample.js:
//   To do   in [data-column="todo"]: the head [data-group="ideas"] ("New ideas") after the accepted cards, then the idea cards;
//           an idea card is a [data-card] with data-edge="none" and a `.top .chip` that says "idea"; `.more` is "Show more n"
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
const inColumn = (page) => [...column(page).querySelectorAll("*")].flatMap((el) => (el.hasAttribute("data-card") ? [Number(el.getAttribute("data-card"))] : el.getAttribute("data-group") === "ideas" ? ["ideas"] : []));
const cardsOf = (page) => inColumn(page).filter((one) => one !== "ideas");
const head = (page) => words(column(page).querySelector("[data-column-head]"));
const filterCounts = (page) => page.$$("[data-filter] .cnt").map(words);

test("new ideas are cards in To do after the accepted stories, three before 'Show more', a snoozed one left out, and only To do's count grows", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  const dashboard = await serve(t, where.main);
  const before = await board(t, dashboard, { address: "/" });
  await before.until(() => column(before), 6000, "the To do column");
  const accepted = cardsOf(before);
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
  await page.until(() => column(page)?.querySelector('[data-group="ideas"]'), 6000, "the New ideas head in To do (ideas are not on the Board yet)");
  const shown = inColumn(page);
  assert.deepEqual(shown.slice(0, 4), [...accepted, "ideas"], "accepted stories first, as before, then the head");
  assert.equal(words(column(page).querySelector('[data-group="ideas"]')), "New ideas");
  assert.equal(shown.length, 7, "three ideas, a limit of their own");
  assert.match(head(page), /^To do\s*7$/, "three accepted and four ideas, and no 'Old ideas' link");
  assert.equal(words(page.$('[data-menu] [data-count="needs"]')), needs, "Needs you does not change");
  assert.deepEqual(filterCounts(page), filters, "nor do the filter counts");
  const more = column(page).querySelector(".more");
  assert.equal(words(more), "Show more 1");
  more.click();
  await page.until(() => cardsOf(page).length === 7, 6000, "the fourth idea");
  assert.deepEqual(cardsOf(page).slice(3).sort((a, b) => a - b), ids, "old, woken and agent-filed ideas; never the snoozed one");
  assert.ok(!page.$(`[data-card="${later}"]`));
  const card = page.$(`[data-card="${ids[0]}"]`);
  assert.equal(words(card.querySelector(".top .chip")), "idea");
  assert.equal(card.getAttribute("data-edge"), "none");
  assert.equal(words(card.querySelector("[data-card-title]")), "Night runs keep their mode");
  assert.equal(words(card.querySelector("[data-card-about]")), "A night run stays in Normal mode.");
  assert.ok(card.querySelector(".ft time"), "its age");
  assert.equal(card.querySelector("button"), null, "no buttons on the card");
  assert.ok(!page.$(`[data-card="${accepted[0]}"] .top .chip`)?.textContent.includes("idea"), "an accepted story is not marked");
});

test("with no accepted story, To do is still a column that holds the ideas", { timeout: 120000 }, async (t) => {
  const where = fixture(t);
  for (const item of where.store.read().items) legacyMove(where.store, item.id, "done");
  const id = idea(where, "Colours of the footer");
  const page = await board(t, await serve(t, where.main), { address: "/" });
  await page.until(() => column(page), 6000, "a To do column, not a rail");
  assert.deepEqual(inColumn(page), ["ideas", id]);
  assert.match(head(page), /^To do\s*1$/);
});

test("an idea card opens the story window, which has no accept or decline and says ideas are sorted in chat", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  const id = idea(where, "Colours of the footer");
  const page = await board(t, await serve(t, where.main), { address: "/" });
  await page.until(() => page.$(`[data-card="${id}"]`), 6000, "the idea's card");
  page.$(`[data-card="${id}"]`).click();
  await page.until(() => page.$(`[data-story-window="${id}"] [data-stage-form="inbox"]`), 6000, "the story window of the idea");
  const window = page.$(`[data-story-window="${id}"]`);
  await page.until(() => /\bchat\b/i.test(words(window)), 6000, "the sentence that ideas are sorted in chat");
  assert.deepEqual([...window.querySelectorAll("[data-control]")].map((el) => el.getAttribute("data-control")).filter((name) => name.startsWith("idea-")), []);
  assert.deepEqual([...window.querySelectorAll("button")].map(words).filter((text) => /accept|decline/i.test(text)), []);
});

test("the header's new idea button stays, its sentence says To do, and the idea written appears there", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  const page = await board(t, await serve(t, where.main), { address: "/" });
  page.$('[data-control="idea"]').click();
  const field = () => page.$('[data-idea-window] [data-field="text"]');
  await page.until(field, 6000, "the window for a new idea");
  const said = words(page.$("[data-idea-window]"));
  assert.match(said, /To do/);
  assert.doesNotMatch(said, /Inbox/);
  page.$("[data-idea-window] [data-submit]").click();
  assert.deepEqual(page.writes(), [], "an empty idea is not sent");
  type(page, field(), "Show the time until the next merge");
  page.$("[data-idea-window] [data-submit]").click();
  await page.until(() => [...(column(page)?.querySelectorAll("[data-card-title]") ?? [])].some((el) => words(el) === "Show the time until the next merge"), 6000, "the new idea's card in To do");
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
