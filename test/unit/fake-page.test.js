// The page without a browser that the dashboard's tests run in (test/helpers/fake-dom.js, new-page.js): a failing test must end soon.
const test = require("node:test");
const assert = require("node:assert/strict");
const { Document } = require("../helpers/fake-dom");
const { openPage } = require("../helpers/new-page");
const { serve } = require("../helpers/dashboard-live");
const { project, minimalConfig } = require("../helpers/project");

test("a failed assert on an element prints its short name, not the page around it", { timeout: 120000 }, () => {
  const doc = new Document();
  doc.body.innerHTML = `<div class="card" data-card="965">${"<p>a line of the page</p>".repeat(50)}</div>`;
  const card = doc.querySelector("[data-card]");
  card.__k = { __e: card, __: { __k: [doc.body] } }; // what Preact hangs on a node it drew
  assert.throws(() => assert.equal(card, null), (error) => error.message.includes("<div.card#965>") && error.message.length < 500 && !error.message.includes("a line of the page"));
});

test("until gives up after its time, not after a count of turns", { timeout: 120000 }, async (t) => {
  const where = project(t, { config: minimalConfig() });
  const page = await openPage(t, await serve(t, where.main), "/new");
  let turns = 0;
  const slow = () => {
    turns += 1;
    const end = performance.now() + 100; // a turn as slow as on a page that redraws without end
    while (performance.now() < end);
    return false;
  };
  await assert.rejects(page.until(slow, 300), /gave up waiting/);
  assert.ok(turns < 10, `${turns} turns of 100 ms in a wait of 300 ms`);
});
