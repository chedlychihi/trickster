// #659 dashboard speed, values 4, 6 and 7 (docs/specs/dashboard-speed.md): the Inbox rows and the Done cards load when
// opened, the first page stays under 300 KB, and every shown text stays escaped in the lazily loaded parts.
const test = require("node:test");
const assert = require("node:assert/strict");
const { serveCounting, small, big } = require("./helpers/dashboard-speed");
const { ask, partOf } = require("./helpers/dashboard-live");

const rows = (html, attr) => (html.match(new RegExp(`${attr}="\\d+"`, "g")) || []).length;

test("the first page holds no Inbox row and no Done card, only their counts", async (t) => {
  const where = small(t);
  const page = (await ask(await serveCounting(t, where.main), "/")).body;
  assert.equal(rows(page, "data-inbox-item"), 0);
  assert.equal(rows(page, "data-done-row"), 0);
  assert.equal(rows(page, "data-closed-row"), 0);
  assert.match(partOf(page, "inbox") ?? "", new RegExp(`\\b${where.inbox.length}\\b`));
  assert.match(partOf(page, "done") ?? "", new RegExp(`\\b${where.done.length}\\b`));
});

test("the Inbox part returns every row and the Done part every card", async (t) => {
  const where = small(t);
  const dashboard = await serveCounting(t, where.main);
  await ask(dashboard, "/");
  const inbox = await ask(dashboard, "/api/part/inbox");
  const done = await ask(dashboard, "/api/part/done");
  assert.equal(inbox.status, 200);
  assert.equal(done.status, 200);
  for (const item of where.inbox) assert.match(inbox.body, new RegExp(`data-inbox-item="${item.id}"`));
  for (const item of where.done) assert.match(done.body, new RegExp(`data-done-row="${item.id}"`));
  assert.match(inbox.body, /data-part="inbox"/);
  assert.match(done.body, /data-part="done"/);
});

test("a deep link with the Inbox drawer open (?col=inbox) shows the rows", async (t) => {
  const where = small(t);
  const page = (await ask(await serveCounting(t, where.main), "/?col=inbox")).body;
  assert.equal(rows(page, "data-inbox-item"), where.inbox.length);
});

test("the palette still lists an Inbox story, and a Done story's page still opens", async (t) => {
  const where = small(t);
  const dashboard = await serveCounting(t, where.main);
  const page = (await ask(dashboard, "/")).body;
  const idea = where.inbox[1];
  assert.match(page, new RegExp(`data-jump href="/story/${idea.id}">#${idea.id} ${idea.title}<`));
  const shipped = await ask(dashboard, `/story/${where.done[1].id}`);
  assert.equal(shipped.status, 200);
  assert.match(shipped.body, new RegExp(where.done[1].title));
});

test("shown text stays escaped in the lazily loaded parts", async (t) => {
  const where = small(t);
  const dashboard = await serveCounting(t, where.main);
  for (const [id, hostile] of [["inbox", "<img src=x onerror=alert(7)>"], ["done", "<b onmouseover=alert(8)>"]]) {
    const body = (await ask(dashboard, `/api/part/${id}`)).body;
    assert.ok(!body.includes(hostile), `${id} part shows raw HTML`);
    assert.ok(body.includes(hostile.replace("<", "&lt;").replace(">", "&gt;")), `${id} part shows the escaped text`);
  }
  assert.ok(!(await ask(dashboard, "/?col=inbox")).body.includes("<img src=x onerror=alert(7)>"));
});

test("the first page of 500 stories and 7000 facts is under 300 KB, with no Inbox row and no Done card", async (t) => {
  const where = big(t);
  const page = (await ask(await serveCounting(t, where.main), "/")).body;
  assert.ok(Buffer.byteLength(page) < 300 * 1024, `the first page is ${Math.round(Buffer.byteLength(page) / 1024)} KB`);
  assert.equal(rows(page, "data-inbox-item") + rows(page, "data-done-row"), 0);
  assert.ok(where.inbox.length > 100 && where.done.length > 100);
});

test("on the big fixture the Inbox and Done parts still return every row", async (t) => {
  const where = big(t);
  const dashboard = await serveCounting(t, where.main);
  const inbox = (await ask(dashboard, "/api/part/inbox")).body;
  const done = (await ask(dashboard, "/api/part/done")).body;
  assert.equal(rows(inbox, "data-inbox-item"), where.inbox.length);
  assert.equal(rows(done, "data-done-row") + rows(done, "data-closed-row"), where.done.length);
});
