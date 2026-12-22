// Journey new-plan-docs-guards, Part C of docs/specs/dashboard-complete.md (#980; values 3 and 8, the Threat model): fixed sources, links,
// the size cap, escaping, a swapped or deleted file. The data and hooks are in new-plan-docs.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const { words, serve, ask, json } = require("../helpers/new-board-sample");
const { docsSample, listing, open, openDocs, rows, put, fs, path } = require("../helpers/new-docs-sample");

const KB = 1024;
const names = (list) => list.rows.map((row) => row.name);
/** A file link; without the right for one (Windows), a junction to its folder: a link either way */
const linkTo = (target, at) => { try { fs.symlinkSync(target, at, "file"); } catch { fs.symlinkSync(path.dirname(target), at, "junction"); } };
/** A folder beside the project that holds one secret document */
const outsideOf = (main) => put(path.dirname(main), "outside docs/secret.md", "# Secret\n", 1);

test("only the fixed folders are listed, and no other file opens", { timeout: 120000 }, async (t) => {
  const s = docsSample(t);
  for (const rel of ["notes.md", "docs/other.md", "docs/specs/deep/inner.md", "session-reports/notes.txt", ".trickster/handoffs/session.json"]) put(s.where.main, rel, "# Secret\n", 1);
  const dashboard = await serve(t, s.where.main);
  const list = await listing(dashboard);
  assert.equal(list.total, 7);
  assert.ok(!list.rows.some((row) => row.title === "Secret"));
  const spec = list.rows.find((row) => row.kind === "spec");
  for (const name of ["..%2Fother.md", "..%5Cother.md", "deep%2Finner.md", encodeURIComponent(path.join(s.where.main, "notes.md"))])
    assert.equal((await ask(dashboard, `/api/reports/${spec.dir}/${name}`)).status, 404, name);
  assert.equal((await ask(dashboard, "/api/reports", { host: "evil.example:80" })).status, 403, "another host");
});

test("a linked file and a linked folder are never listed", { timeout: 120000 }, async (t) => {
  const s = docsSample(t);
  const secret = outsideOf(s.where.main);
  linkTo(secret, path.join(s.where.main, "session-reports", "linked.md"));
  const specs = path.join(s.where.main, "docs", "specs");
  fs.rmSync(specs, { recursive: true, force: true });
  fs.symlinkSync(path.dirname(secret), specs, "junction");
  const list = await listing(await serve(t, s.where.main));
  assert.equal(list.total, 6, "the spec folder is a link now, its files are gone");
  assert.ok(!names(list).includes("linked.md") && !names(list).includes("secret.md"));
});

test("a file swapped for a link or deleted after the list says not found, and the next list leaves it out", { timeout: 120000 }, async (t) => {
  const s = docsSample(t);
  const dashboard = await serve(t, s.where.main);
  const [night, older] = (await listing(dashboard)).rows.filter((row) => row.kind === "night");
  assert.equal((await open(dashboard, night)).status, 200, "it opens first");
  const file = path.join(s.where.main, "session-reports", night.name);
  fs.rmSync(file);
  linkTo(outsideOf(s.where.main), file);
  assert.equal((await open(dashboard, night)).status, 404, "swapped for a link");
  fs.rmSync(path.join(s.where.main, "session-reports", older.name));
  assert.equal((await open(dashboard, older)).status, 404, "deleted");
  const after = await listing(dashboard);
  assert.equal(after.total, 5);
  assert.ok(!names(after).includes(older.name) && !names(after).includes(night.name));
});

test("a document deleted before it is opened says not found in its window, and the Board stays", { timeout: 120000 }, async (t) => {
  const s = docsSample(t);
  const page = await openDocs(t, s.where);
  fs.rmSync(path.join(s.where.main, ...s.docs[0].rel.split("/")));
  rows(page, '[data-docs="all"]')[0].querySelector("[data-doc-open]").click();
  await page.until(() => /not found/i.test(words(page.$("[data-dialog]"))), 6000, "the window says not found");
  page.$("[data-dialog] [data-doc-close]").click();
  await page.until(() => !page.$("[data-dialog]"), 6000, "closed");
  assert.ok(page.$("[data-needs]") && page.$("[data-plan-goal]"));
});

test("markup in a heading or a body shows as text, never as elements", { timeout: 120000 }, async (t) => {
  const s = docsSample(t);
  put(s.where.main, "session-reports/evil.md", "# Bad <img src=x onerror=alert(1)>\n\n<script>alert(2)</script>\n", 1);
  const page = await openDocs(t, s.where);
  const row = rows(page, '[data-docs="all"]')[0];
  assert.match(words(row), /Bad <img src=x onerror=alert\(1\)>/);
  row.querySelector("[data-doc-open]").click();
  await page.until(() => page.$("[data-doc-text]"), 6000, "the text");
  assert.ok(page.$("[data-doc-text]").textContent.includes("<script>alert(2)</script>"));
  for (const sel of ["[data-docs] img", "[data-docs] script", "[data-dialog] img", "[data-dialog] script"]) assert.equal(page.$(sel), null, sel);
});

test("a huge document is cut at 200 KB, and a heading is read from the first 4 KB only", { timeout: 120000 }, async (t) => {
  const s = docsSample(t);
  put(s.where.main, "session-reports/big.md", `# Big\n${"x".repeat(300 * KB)}\n`, 1);
  put(s.where.main, "session-reports/late.md", `${"y\n".repeat(3 * KB)}# Heading far down\n`, 2);
  const dashboard = await serve(t, s.where.main);
  const list = await listing(dashboard);
  assert.equal(list.rows[0].title, "Big");
  assert.equal(list.rows[1].name, "late.md", "listed without a heading");
  assert.notEqual(list.rows[1].title, "Heading far down");
  assert.equal(json(await open(dashboard, list.rows[0])).truncated, true);
  const page = await openDocs(t, s.where);
  rows(page, '[data-docs="all"]')[0].querySelector("[data-doc-open]").click();
  await page.until(() => page.$("[data-doc-text]"), 6000, "the cut text");
  assert.ok(page.$("[data-doc-text]").textContent.length <= 200 * KB);
});

test("a new document shows at the next read, and an unchanged file's heading is not read again", { timeout: 120000 }, async (t) => {
  const s = docsSample(t);
  const dashboard = await serve(t, s.where.main);
  await listing(dashboard);
  put(s.where.main, "session-reports/new.md", "# Just written\n", 0);
  assert.equal((await listing(dashboard)).rows[0].title, "Just written");
  const file = path.join(s.where.main, "session-reports", "older-run.md"), before = fs.statSync(file);
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace("older", "OLDER"));
  fs.utimesSync(file, before.atime, before.mtime);
  assert.ok((await listing(dashboard)).rows.some((row) => row.title === "An older night"), "same time and size: the kept heading");
});

test("a file swapped between the list and the heading read gives no heading", { timeout: 120000 }, async (t) => {
  const s = docsSample(t);
  const dashboard = await serve(t, s.where.main);
  const file = path.join(s.where.main, "session-reports", "older-run.md");
  const other = path.join(path.dirname(s.where.main), "outside docs", "swap.md");
  put(path.dirname(s.where.main), "outside docs/swap.md", "# Secret\n", 1);
  const openSync = fs.openSync;
  let swapped = false;
  t.mock.method(fs, "openSync", (target, ...more) => {
    if (!swapped && String(target).endsWith("older-run.md")) { swapped = true; fs.renameSync(other, file); }
    return openSync(target, ...more);
  });
  const list = await listing(dashboard);
  assert.ok(swapped, "the file was swapped");
  assert.ok(!list.rows.some((row) => row.title === "Secret"));
});
