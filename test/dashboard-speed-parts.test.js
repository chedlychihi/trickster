// #659 dashboard speed, values 4, 6 and 7 (docs/specs/dashboard-speed.md): the Done cards load when
// opened (the triage forms are drawn in an open story panel only, #781), the first page stays under 300 KB, and every shown text stays escaped in the lazily loaded parts.
const test = require("node:test");
const assert = require("node:assert/strict");
const { serveCounting, small, big } = require("./helpers/dashboard-speed");
const { ask, partOf } = require("./helpers/dashboard-live");

const rows = (html, attr) => (html.match(new RegExp(`${attr}="\\d+"`, "g")) || []).length;

test("the first page holds no triage form and no Done card, only the Done count", async (t) => {
  const where = small(t);
  const page = (await ask(await serveCounting(t, where.main), "/old")).body;
  assert.equal(rows(page, "data-triage-form"), 0);
  assert.equal(rows(page, "data-done-row"), 0);
  assert.equal(rows(page, "data-closed-row"), 0);
  assert.match(partOf(page, "done") ?? "", new RegExp(`\\b${where.done.length}\\b`));
});

test("the Done part returns every card", async (t) => {
  const where = small(t);
  const dashboard = await serveCounting(t, where.main);
  await ask(dashboard, "/old");
  const done = await ask(dashboard, "/api/part/done");
  assert.equal(done.status, 200);
  for (const item of where.done) assert.match(done.body, new RegExp(`data-done-row="${item.id}"`));
  assert.match(done.body, /data-part="done"/);
});

test("the palette still lists an Inbox story, and a Done story's page still opens", async (t) => {
  const where = small(t);
  const dashboard = await serveCounting(t, where.main);
  const page = (await ask(dashboard, "/old")).body;
  const idea = where.inbox[1];
  assert.match(page, new RegExp(`data-jump href="/story/${idea.id}">#${idea.id} ${idea.title}<`));
  const shipped = await ask(dashboard, `/story/${where.done[1].id}`);
  assert.equal(shipped.status, 200);
  assert.match(shipped.body, new RegExp(where.done[1].title));
});

test("shown text stays escaped in the Done part and the Inbox column", async (t) => {
  const where = small(t);
  const dashboard = await serveCounting(t, where.main);
  for (const [route, hostile] of [["/api/part/col-inbox", "<img src=x onerror=alert(7)>"], ["/api/part/done", "<b onmouseover=alert(8)>"]]) {
    const body = (await ask(dashboard, route)).body;
    assert.ok(!body.includes(hostile), `${route} shows raw HTML`);
    assert.ok(body.includes(hostile.replace("<", "&lt;").replace(">", "&gt;")), `${route} shows the escaped text`);
  }
});

test("the first page of 500 stories and 7000 facts is under 300 KB, with no triage form and no Done card", async (t) => {
  const where = big(t);
  const page = (await ask(await serveCounting(t, where.main), "/old")).body;
  assert.ok(Buffer.byteLength(page) < 300 * 1024, `the first page is ${Math.round(Buffer.byteLength(page) / 1024)} KB`);
  assert.equal(rows(page, "data-triage-form") + rows(page, "data-done-row"), 0);
  assert.ok(where.inbox.length > 100 && where.done.length > 100);
});

test("on the big fixture the Done part still returns every row", async (t) => {
  const where = big(t);
  const done = (await ask(await serveCounting(t, where.main), "/api/part/done")).body;
  assert.equal(rows(done, "data-done-row") + rows(done, "data-closed-row"), where.done.length);
});
