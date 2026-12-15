// Journey new-base, part 2 of docs/specs/new-dashboard.md (#405, values 10, 11, 12 and 13 as far as the frame goes): the new frame at /new
// with its menu, the project's theme, the state's age, loading, connection lost and back, the sections kept open. No page in it yet.
// A real server on port 0; the built file in a page without a browser (test/helpers/new-page.js, test/helpers/fake-dom.js).
//
// THE INTERFACE (the builder follows it; the tests read these names):
//  GET /new -> 200 text/html: a read (routes.js row, no key, the host and origin checks of every read, no POST). It holds <title>, the inline
//    :root style of tokens.js (rootCss, so dashboard.theme works) as <style data-theme>, <link href="/assets/app.css">, <div id="app"
//    data-project="<project.name>"> and scripts: /assets/rows.js and /assets/app.js (and /assets/key.js); no <form>, no key, no inline script.
//    The finished files are scripts/dashboard/assets/app.js and app.css, built from dashboard-src/ (value 1).
//  The frame's menu is in the served page itself (scripts/dashboard/new/), so it is there before any script runs: <nav data-menu> with
//    <a data-menu-item="<id>" href>. board "/", inbox "/inbox", checks "/checks" stand flat; runs "/runs", changes "/changes",
//    todo "/todo" and a page of the project's own "x/<slug>" -> "/x/<slug>" stand inside <details data-fold="old-pages"> (closed at first):
//    each is an old page until a new one replaces it. Since the swap (#941) "/" is the new Board and the old pages' menu leads there.
//  The page: <div id="app"> holds [data-frame] with data-state = loading (until the first /api/state answer) | ready | lost, a
//    [data-main] (where a page will be drawn) and [data-age] (empty while live, "as of HH:MM" by rows.js stateAge, as the trial's).
//    Lost (the age is not empty): a [data-lost] with role="alert", a <time datetime="<ISO time of the last message>"> and the control
//    <button data-control="retry">; the element is absent otherwise. The menu and [data-main] are not touched when it comes or goes.
//  A <details data-fold="<id>"> keeps its open state in the browser's localStorage, per project (#app[data-project]).
//  A control is <* data-control="<id>"> with a row in dashboard-src/shared/controls.json (rules in test/unit/dashboard-new-rules.test.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const { fixture, serve, ask, json, lib, TOKEN, EVIL, withExtensions } = require("../helpers/dashboard-live");
const { openPage, servedPage } = require("../helpers/new-page");
const { Document } = require("../helpers/fake-dom");
const { controls } = require("../helpers/new-sources");

const FLAT = { board: "/", inbox: "/inbox", checks: "/new/checks" };
const FOLDED = { runs: "/runs", changes: "/changes", todo: "/todo", "x/throws": "/x/throws" };
const age = (page) => page.$("[data-age]")?.textContent.trim() ?? "";
const frame = (page) => page.$("#app [data-frame]");
/** The served page parsed, without any script: what a browser shows before the built file runs */
const parsed = (html) => { const doc = new Document(); doc.body.innerHTML = /<body\b[^>]*>([\s\S]*?)<\/body>/i.exec(html)?.[1] ?? ""; return doc; };
const open = async (t, dashboard, options) => {
  const page = await openPage(t, dashboard, "/new", options);
  await page.until(() => frame(page)?.getAttribute("data-state") === "ready", 6000, "the frame to be ready");
  return page;
};
const items = (doc) => Object.fromEntries(doc.querySelectorAll("[data-menu] [data-menu-item]").map((a) => [a.getAttribute("data-menu-item"), a.getAttribute("href")]));

test("/new answers a read without a key, refuses another host, takes no change, and is in the table of addresses", { timeout: 120000 }, async (t) => {
  const dashboard = await serve(t, fixture(t).main);
  const answer = await ask(dashboard, "/new");
  assert.equal(answer.status, 200, "no key: reading works");
  assert.match(answer.type, /^text\/html/);
  assert.equal((await ask(dashboard, "/new", { host: "evil.example:80" })).status, 403);
  assert.equal((await ask(dashboard, "/new", { origin: "http://evil.example" })).status, 403);
  const post = await ask(dashboard, "/new", { method: "POST", origin: `http://127.0.0.1:${dashboard.address().port}`, token: TOKEN, body: {} });
  assert.ok(post.status >= 400, `a change sent to /new is refused, even with the key (${post.status})`);
  const { rightOf } = lib("dashboard", "routes.js");
  assert.equal(rightOf("GET", "/new"), "read");
  assert.equal(rightOf("POST", "/new"), null);
  const html = answer.body;
  assert.doesNotMatch(html, /<form\b/i);
  assert.ok(!html.includes(TOKEN), "the key is not in the page");
  assert.doesNotMatch(html, /<script(?![^>]*\ssrc=)[^>]*>/i, "no inline script: the page's CSP would refuse it");
  assert.match(html, /<div[^>]*\sid="app"[^>]*\sdata-project="shop"/, "the app's place names the project");
  assert.match(html, /<title>[^<]+<\/title>/);
});

test("/new loads only the dashboard's own built files, and the running page reaches for nothing else", { timeout: 120000 }, async (t) => {
  const dashboard = await serve(t, fixture(t).main);
  const served = await servedPage(dashboard, "/new");
  assert.ok(served.scripts.includes("/assets/app.js") && served.styles.includes("/assets/app.css"), "the two built files");
  assert.deepEqual([...served.scripts, ...served.styles].filter((one) => !["/assets/app.js", "/assets/app.css", "/assets/rows.js", "/assets/key.js"].includes(one)), [], "no other file, no other host, no hashed name");
  assert.doesNotMatch(served.html, /https?:\/\/|\/\/[a-z0-9.-]+\.[a-z]{2,}\//i, "no address of another host in the page");
  const page = await open(t, dashboard);
  assert.deepEqual(page.outside, [], "the running page reached for nothing outside the dashboard");
  assert.deepEqual(page.errors, [], "the page ran without an error");
  assert.deepEqual([...new Set(page.requests.map((one) => one.method))], ["GET"], "a page that only reads sends reads only");
  assert.equal(page.es.length, 1, "one live connection");
});

test("the menu is in the served page: three pages flat, the old ones folded, each an address that opens", { timeout: 120000 }, async (t) => {
  const where = fixture(t, { extra: { extensions: withExtensions.extensions } });
  const dashboard = await serve(t, where.main);
  const doc = parsed((await ask(dashboard, "/new")).body);
  assert.deepEqual(items(doc), { ...FLAT, ...FOLDED }, "the pages of today, each at its old address, and the project's own page");
  for (const id of Object.keys(FLAT)) assert.equal(doc.querySelector(`[data-menu-item="${id}"]`).closest("[data-fold]"), null, `${id} stands flat`);
  const fold = doc.querySelector('[data-fold="old-pages"]');
  assert.ok(fold && !fold.hasAttribute("open"), "the old pages are folded, closed at first");
  for (const id of Object.keys(FOLDED)) assert.equal(doc.querySelector(`[data-menu-item="${id}"]`).closest("[data-fold]"), fold, `${id} is in the fold`);
  // the fixture's page of its own throws on render by design: the address is served and answers 500, as the old tests expect; every other one is strict
  for (const href of Object.values({ ...FLAT, ...FOLDED })) assert.equal((await ask(dashboard, href.split("#")[0])).status, href === "/x/throws" ? 500 : 200, `${href} opens`);
  assert.doesNotMatch((await ask(dashboard, "/new")).body, /\/trial\//, "nothing of the trial");
});

test("a project with no pages of its own has the pages of today in the menu, and the old menu leads to the new Board at /", { timeout: 120000 }, async (t) => {
  const dashboard = await serve(t, fixture(t).main);
  assert.deepEqual(Object.keys(items(parsed((await ask(dashboard, "/new")).body))).sort(), [...Object.keys(FLAT), "runs", "changes", "todo"].sort());
  assert.match((await ask(dashboard, "/todo")).body, /<a[^>]*\shref="\/"/, "the menu of /todo links to the Board");
  assert.match((await ask(dashboard, "/")).body, /<div[^>]*\sid="app"[^>]*\sdata-project=/, "and / is the new frame");
});

test("the project's theme is in the new page after the base palette", { timeout: 120000 }, async (t) => {
  const dashboard = await serve(t, fixture(t, { extra: { dashboard: { theme: { accent: "#123abc" } } } }).main);
  assert.match((await ask(dashboard, "/")).body, /--accent:#123abc/, "the Board of today shows the project's theme (the fixture works)");
  const { status, html } = await servedPage(dashboard, "/new");
  assert.equal(status, 200);
  assert.match(html, /<style[^>]*data-theme[^>]*>:root\{[^}]*--bg:[^<]*--accent:#123abc/, "the base palette, then the theme");
});

test("a project name or owner with markup is text in the frame, never an element", { timeout: 120000 }, async (t) => {
  const dashboard = await serve(t, fixture(t, { extra: { project: { name: "shop", owner: EVIL } } }).main);
  const answer = await ask(dashboard, "/new");
  assert.doesNotMatch(answer.body, /<img\b[^>]*onerror/i, "the served page makes nothing of it");
  const page = await open(t, dashboard);
  assert.equal(page.$("img"), null, "no image was made from it");
  assert.deepEqual(page.$$("[onerror]"), [], "no handler was made from it");
});

test("loading: the frame and its menu are there at once, the state says loading until the first answer, then ready", { timeout: 120000 }, async (t) => {
  const dashboard = await serve(t, fixture(t).main);
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const page = await openPage(t, dashboard, "/new", { hold: { "/api/state": gate } });
  await page.until(() => frame(page), 6000, "the frame");
  assert.equal(frame(page).getAttribute("data-state"), "loading");
  assert.ok(page.$("[data-menu] [data-menu-item]"), "the menu is there while the data loads");
  assert.equal(age(page), "");
  release();
  await page.until(() => frame(page).getAttribute("data-state") === "ready", 6000, "ready after the answer");
  assert.equal(page.$("[data-lost]"), null);
});

test("connection lost: after 15 s the age and a red line with its time; back again: both go and the page asks again", { timeout: 120000 }, async (t) => {
  const R = lib("dashboard", "rows.js");
  const where = fixture(t);
  const first = await serve(t, where.main);
  const port = first.address().port;
  const page = await open(t, first);
  const [menu, main] = [page.$("[data-menu]"), page.$("[data-main]")];
  assert.ok(menu && main, "a menu and a main part");
  assert.equal(age(page), "", "live: no age");
  assert.equal(page.$("[data-lost]"), null, "live: no red line");
  const lastAt = page.lastEventAt;
  assert.ok(lastAt, "the page has had a message from the server");
  const reads = () => page.requests.filter((one) => one.path === "/api/state").length;
  const before = reads();
  await first.close();
  await page.until(() => page.es[0].readyState === 0, 6000, "the page to see the connection gone");
  const shape = () => [...main.querySelectorAll("*")].map((el) => el.localName).join(" ");
  const shapeBefore = shape();
  page.doc.log.length = 0;
  await page.advance(14000);
  assert.equal(age(page), "", "gone for 14 s: nothing yet");
  assert.equal(page.$("[data-lost]"), null, "gone for 14 s: no red line yet");
  await page.advance(2000);
  assert.equal(age(page), R.stateAge({ lastAt, goneSince: 0, now: 20000 }), "gone over 15 s: the time of the last message");
  const lost = page.$("[data-lost]");
  assert.ok(lost, "the red line is there");
  assert.equal(lost.getAttribute("role"), "alert");
  assert.equal(lost.querySelector("time").getAttribute("datetime"), new Date(lastAt).toISOString(), "it says since when");
  assert.equal(frame(page).getAttribute("data-state"), "lost");
  assert.equal(page.touched(menu), false, "the menu was not touched");
  // the Board turns its answer buttons off while the line is red (spec value 11): an attribute changes, no element moves
  assert.equal(shape(), shapeBefore, "nothing under the page shifted");
  await serve(t, where.main, { port });
  await page.untilAdvancing(() => age(page) === "" && !page.$("[data-lost]") && frame(page).getAttribute("data-state") === "ready", 40, "the page to catch up");
  assert.ok(reads() > before, "back again: the state is read again");
  assert.equal(page.es[0].readyState, 1, "the live connection is back");
  assert.deepEqual(page.errors, []);
});

for (const withKey of [false, true]) {
  test(`"Try now" asks for the state again and stays lost while the server is gone, ${withKey ? "with" : "without"} the key`, { timeout: 120000 }, async (t) => {
    const where = fixture(t);
    const first = await serve(t, where.main);
    const port = first.address().port;
    const storage = new Map(withKey ? [["trickster-key", TOKEN]] : []);
    const page = await open(t, first, { storage });
    await first.close();
    await page.until(() => page.es[0].readyState === 0, 6000, "the connection gone");
    await page.advance(16000);
    const control = page.$('[data-control="retry"]');
    assert.ok(control && !control.hasAttribute("disabled"), "Try now is there and on: reading needs no key");
    const row = controls().find((one) => one.id === "retry");
    assert.ok(row, "the table of controls lists it");
    const sent = () => page.requests.filter((one) => one.method === row.method && one.path === row.address).length;
    const before = sent();
    control.click();
    await page.until(() => sent() > before, 6000, "the request of the control");
    assert.ok(page.$("[data-lost]"), "still lost: the server is not there");
    await serve(t, where.main, { port });
    page.$('[data-control="retry"]').click();
    await page.untilAdvancing(() => !page.$("[data-lost]") && frame(page).getAttribute("data-state") === "ready", 40, "the page to be back");
    assert.equal(age(page), "");
  });
}

test("the sections left open are kept in this browser, per project", { timeout: 120000 }, async (t) => {
  const storage = new Map(); // one browser, three visits
  const dashboard = await serve(t, fixture(t).main);
  const one = await open(t, dashboard, { storage });
  assert.equal(one.$("#app").getAttribute("data-project"), "shop");
  const fold = () => one.$('[data-fold="old-pages"]');
  assert.equal(fold().hasAttribute("open"), false, "closed at first");
  fold().querySelector("summary").click();
  assert.equal(fold().hasAttribute("open"), true, "a person opens it");
  one.close();
  const two = await open(t, dashboard, { storage });
  await two.until(() => two.$('[data-fold="old-pages"]').hasAttribute("open"), 6000, "the fold to open again");
  const elsewhere = await serve(t, fixture(t, { extra: { project: { name: "atelier", owner: "alice" } } }).main);
  const other = await open(t, elsewhere, { storage });
  assert.equal(other.$("#app").getAttribute("data-project"), "atelier");
  assert.equal(other.$('[data-fold="old-pages"]').hasAttribute("open"), false, "another project's folds are its own");
  two.$('[data-fold="old-pages"]').querySelector("summary").click();
  assert.equal(two.$('[data-fold="old-pages"]').hasAttribute("open"), false, "closing is kept too");
  two.close();
  const three = await open(t, dashboard, { storage });
  assert.equal(three.$('[data-fold="old-pages"]').hasAttribute("open"), false, "the next visit finds it closed");
  assert.equal(json(await ask(dashboard, "/api/state")).stories.length, 4, "nothing was sent to the server for it");
});
