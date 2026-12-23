// Rules retained from the retired pages: safe local reads, bounded streams, direct story links,
// literal group names, stable card order and a link opened in an already running tab.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { sample, board, serve, ask, keyed, patch, add, words, lib, openPage, TOKEN } = require("../helpers/new-board-sample");
const { stream } = require("../helpers/dashboard-live");
const K = require("../helpers/dashboard-key");
const { ROOT } = require("../helpers/project");

test("redirects are reads with the same Host and Origin guards, HEAD works, and old assets and parts are absent", { timeout: 120000 }, async (t) => {
  const dashboard = await serve(t, sample(t).where.main);
  assert.equal(dashboard.address().address, "127.0.0.1");
  assert.equal(lib("lib", "config.js").withDefaults({}).dashboard.port, null); // #1065: derived per clone
  for (const route of ["/todo", "/changes", "/runs", "/sweep", "/codex", "/checks"]) {
    assert.equal(lib("dashboard", "routes.js").rightOf("HEAD", route), "read");
    assert.equal((await ask(dashboard, route, { host: "localhost.evil.example:80" })).status, 403);
    assert.equal((await ask(dashboard, route, { origin: "null" })).status, 403);
    const head = await ask(dashboard, route, { method: "HEAD" });
    assert.ok(head.status >= 200 && head.status < 400);
    assert.equal(head.body, "");
  }
  for (const route of ["/api/part/card-1", "/api/part/panel-1", "/assets/client.js", "/assets/board.css", "/assets/panel.js", "/assets/__proto__"])
    assert.equal((await ask(dashboard, route)).status, 404, route);
});

test("a live connection sends hello and ping, HEAD subscribes nobody, the limit is 20 and closing releases it", { timeout: 120000 }, async (t) => {
  const dashboard = await serve(t, sample(t).where.main);
  assert.equal((await ask(dashboard, "/api/events", { method: "HEAD" })).status, 200);
  assert.equal(dashboard.streams(), 0);
  const readers = [];
  for (let n = 0; n < 20; n += 1) readers.push(await stream(t, dashboard));
  await readers[0].waitFor((one) => one.events.some((event) => event.event === "hello") && one.pings > 0);
  assert.equal(dashboard.streams(), 20);
  assert.equal((await ask(dashboard, "/api/events")).status, 503);
  await dashboard.close();
  assert.equal(dashboard.streams(), 0);
});

test("Group by keeps each column's order inside its one group, No bigger story (#1192), and composes with filters", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  const main = add(where, { title: '<img src=x onerror=alert(1)>', kind: "feature" }).id;
  patch(where, main, { level: "main", mainState: "active", short: "<b>Main</b>" });
  patch(where, 1, { parent: main });
  patch(where, 2, { parent: main }); // one level: a part of a part joins the main story (story-pipeline R2), promoteParents makes a parent main
  const dashboard = await serve(t, where.main);
  const normal = await board(t, dashboard);
  const before = normal.$('[data-column="todo"]').querySelectorAll("[data-card]").map((el) => el.getAttribute("data-card"));
  const page = await board(t, dashboard, { address: "/?g=big&f=needs" });
  assert.equal(page.$('[data-group-by="big"]').getAttribute("aria-pressed"), "true");
  assert.equal(page.$('[data-group-by="none"]').getAttribute("aria-pressed"), "false");
  assert.equal(page.$(`[data-big-group="${main}"]`), null);
  assert.equal(page.$("[data-columns] img"), null);
  page.$('[data-filter="needs"]').click();
  const ids = page.$('[data-column="todo"]').querySelectorAll("[data-card]").map((el) => el.getAttribute("data-card"));
  assert.deepEqual(ids.filter((id) => ["1", "2"].includes(id)), before.filter((id) => ["1", "2"].includes(id)));
  assert.match(page.url(), /[?&]g=big\b/);
  page.$('[data-group-by="none"]').click();
  assert.deepEqual(page.$('[data-column="todo"]').querySelectorAll("[data-card]").map((el) => el.getAttribute("data-card")), before);
});

test("direct story and Codex-change addresses open the shared window; missing and invalid stories are 404", { timeout: 120000 }, async (t) => {
  const dashboard = await serve(t, sample(t).where.main);
  for (const route of ["/story/1", "/codex/1/changes"]) {
    const page = await openPage(t, dashboard, route, { storage: keyed() });
    await page.until(() => page.$('[data-story-window="1"]'), 6000, route);
  }
  for (const route of ["/story/999", "/story/abc", "/codex/999/changes", "/runs/..%2Fstories"])
    assert.equal((await ask(dashboard, route)).status, 404, route);
});

test("a code added to an open new page is exchanged and removed from its address", { timeout: 120000 }, async (t) => {
  const dashboard = await serve(t, sample(t).where.main);
  const page = await board(t, dashboard, { key: false });
  const code = (await K.post(dashboard.address().port, "/api/key/code", {}, { key: TOKEN })).json.code;
  page.doc.defaultView.location.hash = `#code=${code}`;
  page.fire("hashchange");
  await page.until(() => page.storage.get("trickster-key") === TOKEN && !page.doc.defaultView.location.hash.includes("code="), 6000, "the code is exchanged");
  assert.equal(page.storage.get("trickster-key"), TOKEN);
});

test("the shipped dashboard contains no retired scripts or styles", { timeout: 120000 }, () => {
  assert.deepEqual(fs.readdirSync(path.join(ROOT, "scripts/dashboard/assets")).sort(), ["app.css", "app.js", "inter-OFL.txt", "inter-latin-wght-normal.woff2"]); // the page's font and its licence (#965)
});

test("an unknown page that accepts HTML is a 404 page with the menu and a way back; an API address stays JSON", { timeout: 120000 }, async (t) => {
  const dashboard = await serve(t, sample(t).where.main);
  const html = await ask(dashboard, "/old", { headers: { accept: "text/html,application/xhtml+xml" } });
  assert.equal(html.status, 404);
  assert.match(html.type, /text\/html/);
  assert.match(html.body, /Back to the Board/);
  assert.match(html.body, /href="\/checks"/, "the menu is on it");
  const json = await ask(dashboard, "/api/nothing", { headers: { accept: "text/html" } });
  assert.equal(json.status, 404);
  assert.match(json.type, /json/);
});

test("Group by: the View button holds it, a chip says so and undoes it; every card stands under No bigger story (#1192), a heading that folds and is no card", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  const main = add(where, { title: "Dashboard", kind: "feature" }).id;
  patch(where, main, { level: "main", mainState: "active" });
  patch(where, 1, { parent: main });
  patch(where, 2, { parent: main });
  const dashboard = await serve(t, where.main);
  const page = await board(t, dashboard, { address: "/?g=big" });
  assert.match(words(page.$(".tools .pop > button")), /^View$/);
  assert.match(words(page.$("[data-group-chip]")), /Grouped by: Bigger story/);
  assert.equal(page.$(`[data-big-group="${main}"]`), null);
  const head = page.$(`[data-column="todo"] [data-big-group="none"]`);
  assert.match(words(head), /No bigger story/);
  assert.equal(head.closest("[data-card]"), null);
  assert.match(words(head.parentElement.querySelector(`[data-group-count="none"]`)), /^\d+ stor(y|ies)$/);
  const cards = () => page.$$('[data-column="todo"] [data-card]').map((el) => el.getAttribute("data-card"));
  assert.ok(cards().includes("1"));
  const toggle = page.$(`[data-group-toggle="none"]`);
  assert.equal(toggle.getAttribute("aria-expanded"), "true");
  toggle.click();
  assert.equal(page.$(`[data-group-toggle="none"]`).getAttribute("aria-expanded"), "false");
  assert.ok(!cards().includes("1") && !cards().includes("2"), "the group's cards fold away");
  page.$("[data-group-chip]").click();
  assert.equal(page.$("[data-big-group]"), null);
  assert.equal(page.$("[data-group-chip]"), null);
});

test("an empty filter shows one empty state as the whole Board width", { timeout: 120000 }, async (t) => {
  const dashboard = await serve(t, sample(t).where.main);
  const page = await board(t, dashboard, { address: "/?f=failed" });
  assert.equal(page.$("[data-columns]").getAttribute("data-empty"), "true");
});
