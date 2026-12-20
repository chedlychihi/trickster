// Inbox edge states of #941: the offered data, pagination, Later, escaping, and the read aliases.
const test = require("node:test");
const assert = require("node:assert/strict");
const { fixture, serve, ask, json, lib, patch, add, keyed, openPage, words } = require("../helpers/new-board-sample");

async function sample(t, many = 1) {
  const where = fixture(t);
  const main = add(where, { title: "Home <b>safe</b>" }).id;
  patch(where, main, { level: "main", mainState: "active" });
  const ids = [];
  for (let i = 0; i < many; i++) {
    const item = where.store.change((list) => lib("story", "inbox.js").idea(list, "Search page <img src=x>", { config: where.store.config, now: Date.now() })).item;
    ids.push(item.id);
    patch(where, item.id, { parent: main, size: "S", addedAt: new Date(Date.now() - i * 1000).toISOString() });
  }
  const dashboard = await serve(t, where.main);
  const page = await openPage(t, dashboard, "/inbox", { storage: keyed() });
  await page.until(() => page.$("[data-inbox]"));
  return { where, main, ids, dashboard, page };
}

test("the state adds proposed home, quick win and similar stories without changing the existing row fields", { timeout: 120000 }, async (t) => {
  const { dashboard, main, ids } = await sample(t);
  const row = json(await ask(dashboard, "/api/state")).stories.find((one) => one.id === ids[0]);
  assert.equal(row.parent, main);
  assert.equal(row.proposedHome, main);
  assert.equal(row.quickWin, true);
  assert.ok(row.similar.some((one) => one.id === 3 && one.reason));
});

test("Show more reveals the remaining ideas, and Later has no active key 4", { timeout: 120000 }, async (t) => {
  const { where, ids, page } = await sample(t, 35);
  assert.equal(page.$$("[data-idea]").length, 20);
  const more = page.$('[aria-label="Ideas"] [data-inbox-more]');
  assert.equal(words(more.querySelector("span")), "15");
  assert.ok(!more.closest(".inbox-rows"), "Show more is the panel's foot, not a row of the scrolling list");
  page.$("[data-inbox-more]").click();
  assert.equal(page.$$("[data-idea]").length, 35);
  patch(where, ids[0], { snoozeUntil: "2099-01-01" });
  await page.untilAdvancing(() => Boolean(page.$('[data-inbox-tab="later"] [data-tab-count]')?.textContent.trim() === "1"));
  page.$('[data-inbox-tab="later"]').click();
  assert.ok(page.$('[data-control="idea-later"]').hasAttribute("disabled"));
  const event = new page.doc.defaultView.KeyboardEvent("keydown", { bubbles: true });
  Object.assign(event, { key: "4" }); page.doc.body.dispatchEvent(event);
  await page.advance(9000);
  assert.deepEqual(page.writes(), []);
});

test("picture targets: day-first dates, no outcomes line, similar story with its number and reason, home list with counts and None first", { timeout: 120000 }, async (t) => {
  const { page, main } = await sample(t);
  assert.match(words(page.$("[data-idea] time")), /^\d{1,2} [A-Z][a-z]{2}$/);
  assert.match(words(page.$("[data-idea-detail]")), /Your idea · \d{1,2} [A-Z][a-z]{2}/); // inbox-look value 5
  assert.doesNotMatch(words(page.$("[data-idea-detail]")), /Later: in 14 days/);
  assert.match(words(page.$('[data-similar="3"]')), /#3.+same words in the title/); // inbox-look value 6
  assert.ok(!page.$('[data-similar="3"] a').classList.contains("lk"), "indigo link, not the orange underlined one");
  assert.ok(page.$(".inbox-home summary .chev"), "a chevron after None");
  const choices = [...page.$$("[data-big]")];
  assert.equal(choices[0].getAttribute("data-big"), "");
  assert.match(words(choices[0]), /^None/);
  choices[0].click();
  await page.until(() => /\d+ open$/.test(words(page.$(`[data-big="${main}"]`))), 6000, "the count of open stories");
});

test("idea and home text are escaped, and the new addresses open and the legacy Board is gone", { timeout: 120000 }, async (t) => {
  const { page, dashboard } = await sample(t);
  assert.match(words(page.$("[data-idea-detail]")), /<img src=x>/);
  assert.match(words(page.$('[data-control="idea-todo"]')), /<b>safe<\/b>/);
  assert.equal(page.$("[data-inbox] img"), null);
  for (const route of ["/", "/new", "/inbox", "/new/inbox"]) {
    const reply = await ask(dashboard, route);
    assert.equal(reply.status, 200);
    assert.match(reply.body, /data-root/);
  }
  assert.equal((await ask(dashboard, "/old")).status, 404);
});
