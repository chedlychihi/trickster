// Journey new-finish, part 7 of docs/specs/new-dashboard.md (#943, values 13 and 14, Contract): the old page addresses lead to the new place
// (/todo and /changes to the Board, /runs to Checks, /sweep to the Inbox's Old, /codex to the Board filtered on Codex), Checks has the address
// /checks (and /new/checks still works), /old and the old pages and their code are gone, "Group by" is on the Board, and the rule that no old
// file is deleted that a page still imports. A real server; the built file in a page without a browser (test/helpers/new-page.js).
//
// THE HOOKS the tests read (the builder gives the page these names):
//   address  an old address answers 301/302/303/307/308 with Location, or 200 at once with the new page; the place it ends at is the one asked for
//   Board    /?f=codex: [data-filter="codex"] (Codex finished, waits to be collected) shows only those cards, the filter stands in the address
//            Group by (the filter menu's second part): [data-group-by="none|big"] (aria-pressed), the address gets g=big; with big every column
//            holds [data-big-group="<main story id>"] heads (the main story's short title) and [data-big-group="none"] for the stories with no
//            bigger story; a head is followed by its cards (siblings) up to the next head
//   Checks   /checks: [data-checks]; the menu item [data-menu-item="checks"] leads to /checks (aria-current="page")
//   Inbox    /inbox?tab=old opens the Old tab: [data-inbox-tab="old"] aria-pressed="true"
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { sample, board, words, patch, add, ago, keyed, serve, ask, lib, openPage } = require("../helpers/new-board-sample");
const H = require("../helpers/new-story-window");

const ROOT = path.join(__dirname, "..", "..");
const DAY = 86400000;
const PAGE = /<div[^>]*\sid="app"[^>]*\sdata-project=/;
const ids = (page, sel) => page.$$(sel).map((one) => Number(one.getAttribute("data-card")));

/** One GET without following: { status, location } */
function hop(dashboard, route) {
  return new Promise((resolve, reject) => {
    const port = dashboard.address().port;
    const req = http.request({ host: "127.0.0.1", port, path: route, method: "GET", headers: { host: `127.0.0.1:${port}` }, agent: false }, (res) => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => { body += chunk; });
      res.on("end", () => resolve({ status: res.statusCode, location: res.headers.location, body }));
    });
    req.on("error", reject);
    req.end();
  });
}
/** Follows up to four redirects: where an address ends ("/path?query") and the last answer */
async function lead(dashboard, route) {
  let at = route;
  for (let n = 0; n < 4; n += 1) {
    const answer = await hop(dashboard, at);
    if (answer.status < 300 || answer.status > 399) return { status: answer.status, at, body: answer.body };
    assert.ok(answer.location, `${at} redirects with a Location`);
    const next = new URL(answer.location, `http://127.0.0.1:${dashboard.address().port}`);
    at = next.pathname + next.search;
  }
  assert.fail(`${route} redirects without end`);
}
/** An old idea (20 days in the Inbox) in the sample, for the Old tab */
function oldIdea(where) {
  const made = where.store.change((list) => lib("story", "inbox.js").idea(list, "Dates read the same everywhere", { config: where.store.config, now: Date.now() })).item;
  const at = ago(20 * DAY);
  patch(where, made.id, { addedAt: at, touchedAt: at, updatedAt: at, expiresAt: new Date(Date.now() + 60 * DAY).toISOString() });
  return made.id;
}

test("/todo and /changes lead to the Board, which opens there", { timeout: 120000 }, async (t) => {
  const dashboard = await serve(t, sample(t).where.main);
  for (const old of ["/todo", "/changes"]) {
    const end = await lead(dashboard, old);
    assert.equal(end.at, "/", `${old} ends at the Board`);
    assert.equal(end.status, 200);
    assert.match(end.body, PAGE, "and that is the new page");
  }
  const page = await board(t, dashboard, { address: "/" });
  assert.ok(page.$("[data-needs]"));
});

test("/runs leads to Checks at /checks, which opens on its runs; /new/checks keeps working", { timeout: 120000 }, async (t) => {
  const dashboard = await serve(t, sample(t).where.main);
  const end = await lead(dashboard, "/runs");
  assert.equal(end.at, "/checks");
  assert.equal(end.status, 200);
  assert.match(end.body, PAGE);
  const page = await openPage(t, dashboard, "/checks", { storage: keyed() });
  await page.until(() => page.$("[data-checks]"), 6000, "the Checks page at /checks");
  const item = page.$('[data-menu] [data-menu-item="checks"]');
  assert.equal(item.getAttribute("href"), "/checks");
  assert.equal(item.getAttribute("aria-current"), "page");
  const old = await lead(dashboard, "/new/checks");
  assert.equal(old.status, 200, "the address of before still works");
  assert.match(old.body, PAGE);
});

test("/sweep leads to the Inbox's Old tab, which holds what waits over 14 days", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  const old = oldIdea(where);
  const dashboard = await serve(t, where.main);
  const end = await lead(dashboard, "/sweep");
  assert.equal(end.at, "/inbox?tab=old");
  assert.equal(end.status, 200);
  const page = await openPage(t, dashboard, end.at, { storage: keyed() });
  await page.until(() => page.$("[data-inbox]"), 6000, "the Inbox");
  assert.equal(page.$('[data-inbox-tab="old"]').getAttribute("aria-pressed"), "true", "opened on Old");
  assert.deepEqual(page.$$("[data-idea]").map((el) => Number(el.getAttribute("data-idea"))), [old]);
});

test("/codex leads to the Board filtered on Codex, which shows only the stories whose job waits to be collected", { timeout: 120000 }, async (t) => {
  const { where } = H.sample(t);
  H.codexJob(t, where);
  const dashboard = await H.serve(t, where.main);
  const end = await lead(dashboard, "/codex");
  assert.equal(end.at, "/?f=codex");
  assert.equal(end.status, 200);
  const page = await board(t, dashboard, { address: end.at });
  assert.deepEqual(ids(page, "[data-card]"), [1], "only the story with the finished job");
  assert.ok(page.$('[data-filter="codex"]'), "the Codex filter is on the Board");
  page.$('[data-filter="codex"]').click();
  assert.doesNotMatch(page.url(), /[?&]f=codex\b/, "off again, and the address says so");
  assert.ok(ids(page, "[data-card]").length > 1, "every card is back");
});

test("an address that writes, /story/<id> and /codex/<id>/changes are still served", { timeout: 120000 }, async (t) => {
  const dashboard = await serve(t, sample(t).where.main);
  assert.equal((await ask(dashboard, "/story/1")).status, 200);
  assert.equal((await ask(dashboard, "/api/state")).status, 200);
  assert.equal(lib("dashboard", "routes.js").rightOf("GET", "/codex/1/changes"), "read");
  assert.equal(lib("dashboard", "routes.js").rightOf("POST", "/api/inbox/1/triage"), "key");
});

test("/old is gone: no address, no page", { timeout: 120000 }, async (t) => {
  const dashboard = await serve(t, sample(t).where.main);
  assert.equal(lib("dashboard", "routes.js").rightOf("GET", "/old"), null, "no row for it in the table of addresses");
  assert.equal((await ask(dashboard, "/old")).status, 404);
  for (const old of ["/todo", "/runs", "/changes", "/sweep", "/codex", "/checks"]) {
    const end = await lead(dashboard, old);
    assert.match(end.body, PAGE, `${old} never shows an old page: it ends at the new one`);
    assert.doesNotMatch(end.body, /class="topbar"|data-live-zone/, `${old}: no old page markup`);
  }
});

test("the old pages' code is deleted: each file only they imported", { timeout: 60000 }, () => {
  for (const file of ["scripts/dashboard/changes-page.js", "scripts/dashboard/lists.js", "scripts/dashboard/list-card.js"])
    assert.equal(fs.existsSync(path.join(ROOT, file)), false, `${file} is deleted with its page`);
});

test("Group by: Bigger story puts each column's cards under their main story, None puts them back, and the address keeps it", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  const main = add(where, { title: "Dashboard", kind: "feature" }).id;
  patch(where, main, { level: "main", mainState: "active" });
  patch(where, 1, { parent: main });
  patch(where, 2, { parent: main });
  const dashboard = await serve(t, where.main);
  const page = await board(t, dashboard, { address: "/" });
  const column = '[data-column="todo"]';
  const groupOf = (p, id) => {
    let head = null;
    for (const el of p.$(column).children) {
      const named = el.querySelector?.("[data-big-group]"); // the head holds it (#943: with its toggle and count)
      if (named) head = named.getAttribute("data-big-group");
      if (Number(el.getAttribute("data-card")) === id) return head;
    }
    return undefined;
  };
  assert.equal(page.$("[data-big-group]"), null, "no grouping unless asked");
  page.$('[data-group-by="big"]').click();
  assert.match(page.url(), /[?&]g=big\b/);
  assert.equal(groupOf(page, 1), String(main));
  assert.equal(groupOf(page, 2), String(main));
  assert.equal(groupOf(page, 6), "none", "a story with no bigger story");
  assert.match(words(page.$(`${column} [data-big-group="${main}"]`)), /Dashboard/, "the head names the main story");
  const again = await board(t, dashboard, { address: "/?g=big" });
  assert.equal(groupOf(again, 1), String(main), "an address with Group by opens with it");
  page.$('[data-group-by="none"]').click();
  assert.equal(page.$("[data-big-group]"), null);
  assert.doesNotMatch(page.url(), /[?&]g=/);
});

test("rule: no file is deleted that a page, the server or a command still imports", { timeout: 60000 }, () => {
  const missing = [];
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((one) => {
    const at = path.join(dir, one.name);
    return one.isDirectory() ? (one.name === "node_modules" ? [] : walk(at)) : /\.js$/.test(one.name) ? [at] : [];
  });
  for (const file of [...walk(path.join(ROOT, "scripts")), ...walk(path.join(ROOT, "bin"))]) {
    for (const [, spec] of fs.readFileSync(file, "utf8").matchAll(/require\(\s*["'](\.{1,2}\/[^"']*)["']\s*\)/g)) {
      const target = path.resolve(path.dirname(file), spec);
      if (![target, `${target}.js`, `${target}.json`, path.join(target, "index.js")].some((one) => fs.existsSync(one) && fs.statSync(one).isFile()))
        missing.push(`${path.relative(ROOT, file)} requires ${spec}`);
    }
  }
  assert.deepEqual(missing, [], "a deleted file is still imported");
  assert.ok(fs.existsSync(path.join(ROOT, "scripts", "dashboard", "new", "page.js")), "the new page's frame stays");
});
