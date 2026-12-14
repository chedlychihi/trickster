// The Status band's page script (docs/specs/dashboard-status-band.md, #873, Test plan 9): every `assets/board-*.js` in a
// vm context (helpers/panel-env.js) with a localStorage kept across a reload. DOM contract these tests pin:
//  - the band is `details[data-status-band][data-fold-key="status"]`; its open state is kept per browser (board-keys.js SAVED);
//  - a report row is `button[data-report-open][data-report-group][data-report-name]`; a click fetches
//    `/api/reports/<group>/<name>` and opens the side pane `[data-report-pane]` (made under the body when missing) holding
//    the answer's html in `[data-report-body]` and its name in `[data-report-title]`;
//  - the pane closes on Esc and on `[data-report-close]`: afterwards it is gone from the page or carries `hidden`.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");
const { makeEnv } = require("../helpers/panel-env");

const T = { timeout: 60000 };
const ASSETS = path.join(ROOT, "scripts", "dashboard", "assets");
const boardScripts = () => fs.readdirSync(ASSETS).filter((name) => /^board-.*\.js$/.test(name)).sort();

/** A page holding the band and two report rows; `storage`: the browser's localStorage, shared across reloads */
function page(storage = new Map()) {
  const env = makeEnv();
  env.window.localStorage = { getItem: (key) => (storage.has(key) ? storage.get(key) : null), setItem: (key, value) => storage.set(key, String(value)), removeItem: (key) => storage.delete(key) };
  env.window.FormData = class {};
  const { h } = env;
  env.body.append(h("div", { "data-part": "status" }, h("details", { "data-status-band": "", "data-fold-key": "status" }, h("summary", {}, "Status"),
    h("div", { "data-status-reports": "" },
      h("button", { type: "button", "data-report-open": "", "data-report-group": "root", "data-report-name": "plan-status-06-12.md" }, "plan-status-06-12.md"),
      h("button", { type: "button", "data-report-open": "", "data-report-group": "session", "data-report-name": "night run.md" }, "night run.md")))));
  env.reply = async (call) => (/night/.test(call.url) ? [404, { error: "Not found" }] : [200, { name: "plan-status-06-12.md", at: "2026-12-06T16:35:00.000Z", html: "<h1>Plan status</h1>", truncated: false }]);
  env.load(...boardScripts());
  env.storage = storage;
  return env;
}
const pane = (env) => env.document.querySelector("[data-report-pane]");
const isOpen = (env) => { const found = pane(env); return Boolean(found) && found.isConnected && !found.hasAttribute("hidden") && !found.hidden; };
const rows = (env) => env.document.querySelectorAll("[data-report-open]");

test("status band client: a report click fetches the report and opens the side pane with it", T, async () => {
  const env = page();
  assert.equal(isOpen(env), false, "no pane before a click");
  rows(env)[0].click();
  await env.flush();
  assert.deepEqual(env.fetches.map((call) => call.url), ["/api/reports/root/plan-status-06-12.md"]);
  assert.ok(isOpen(env), "the side pane is open");
  assert.match(env.document.querySelector("[data-report-body]").textContent, /Plan status/);
  assert.match(env.document.querySelector("[data-report-title]").textContent, /plan-status-06-12\.md/);
});

test("status band client: Esc closes the side pane", T, async () => {
  const env = page();
  rows(env)[0].click();
  await env.flush();
  assert.ok(isOpen(env), "open first");
  env.dispatch(env.body, "keydown", { key: "Escape" });
  assert.equal(isOpen(env), false, "Esc closed it");
});

test("status band client: the close button closes the side pane, and a second report replaces the first", T, async () => {
  const env = page();
  rows(env)[0].click();
  await env.flush();
  assert.ok(isOpen(env), "open first");
  env.document.querySelector("[data-report-close]").click();
  assert.equal(isOpen(env), false, "the close button closed it");
  rows(env)[0].click();
  await env.flush();
  assert.ok(isOpen(env), "it opens again");
  assert.equal(env.document.querySelectorAll("[data-report-pane]").length, 1, "one pane, never two");
});

test("status band client: a report that cannot be read says so in the pane", T, async () => {
  const env = page();
  rows(env)[1].click();
  await env.flush();
  assert.ok(isOpen(env), "the pane opens");
  assert.match(env.document.querySelector("[data-report-body]").textContent, /not found|could not|no longer/i);
  assert.equal(env.fetches[0].url, "/api/reports/session/night%20run.md", "the name is encoded");
});

test("status band client: the band's open state survives a reload", T, () => {
  const before = page();
  const fold = before.document.querySelector("[data-status-band]");
  assert.equal(fold.open, false, "closed first");
  fold.open = true;
  before.dispatch(fold, "toggle");
  const after = page(before.storage);
  assert.equal(after.document.querySelector("[data-status-band]").open, true, "open again after the reload");
});
