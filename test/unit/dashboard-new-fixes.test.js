// Fix round of story #405 (docs/specs/new-dashboard.md, values 1 and 12): the package check judges only trickster's own dashboard-src, and a
// first read of the state that fails is tried again and ends in the red line, not in loading for ever.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { ROOT } = require("../helpers/project");
const { fixture, serve } = require("../helpers/dashboard-live");
const { openPage } = require("../helpers/new-page");

test("another project's dashboard-src (ranges, no lock file) is not judged by the package check", { timeout: 60000 }, (t) => {
  const { checkPackages } = require(path.join(ROOT, "scripts", "checks", "packages.js"));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster fremd ä "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); } catch { /* a later cleanup still runs */ } });
  fs.mkdirSync(path.join(dir, "dashboard-src", "node_modules", "left-pad"), { recursive: true });
  fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "shop" }));
  fs.writeFileSync(path.join(dir, "dashboard-src", "package.json"), JSON.stringify({ name: "shop-dashboard", dependencies: { "left-pad": "^1.0.0" } }));
  fs.writeFileSync(path.join(dir, "dashboard-src", "node_modules", "left-pad", "package.json"), JSON.stringify({ version: "1.3.0" }));
  assert.deepEqual(checkPackages(dir).problems, []);
  fs.writeFileSync(path.join(dir, "dashboard-src", "package.json"), JSON.stringify({ name: "trickster-dashboard-src", dependencies: { "left-pad": "^1.0.0" } }));
  assert.match(checkPackages(dir).problems.join("\n"), /dashboard-src/, "trickster's own file, by its name, is judged");
});

test("a first read of the state that fails is asked again and the page shows the lost line", { timeout: 120000 }, async (t) => {
  const dashboard = await serve(t, fixture(t).main);
  const never = Promise.reject(new Error("no answer"));
  never.catch(() => {}); // the page's read fails; nothing else waits on this
  const page = await openPage(t, dashboard, "/new", { hold: { "/api/state": never } });
  await page.until(() => page.$("[data-frame]"), 6000, "the frame");
  assert.equal(page.$("[data-frame]").getAttribute("data-state"), "loading");
  const reads = () => page.requests.filter((one) => one.path === "/api/state").length;
  await page.advance(16000);
  assert.equal(page.$("[data-frame]").getAttribute("data-state"), "lost", "no answer for 15 s: the red line");
  assert.equal(page.$("[data-lost]")?.getAttribute("role"), "alert");
  const before = reads();
  await page.advance(6000);
  assert.ok(reads() > before, "the page asks again by itself");
});
