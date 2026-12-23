// Journey new-plan-docs, Part C of docs/specs/dashboard-complete.md (#980; values 3 and 9; targets dash-30 to dash-33): the documents per
// goal, per track and by date, opened and closed. A real server over test/helpers/new-docs-sample.js; the built file in a page without a browser.
//
// THE DATA: GET /api/reports[?from=<n>&kind=<kind>&track=<id>] -> { total, rows: [at most 20, newest first: { dir, name, kind, title, at,
//   story: { id, short } | null }] }; kind is handoff | night | spec | review | pictures; `dir`/`name` open with /api/reports/<dir>/<name>.
// THE HOOKS: [data-docs="latest"] (the goal's), [data-track="<id>"] [data-docs="track"], [data-docs="all"] (the table); a row [data-doc]
//   data-kind with [data-doc-title], [data-doc-date] (title = exact date) and a control [data-doc-open]; [data-docs-all] ("All <n>
//   documents", "Show all <n>") opens the list window; in it [data-docs-filter="all|<kind>"] and [data-docs-more]. A window is
//   [data-dialog]; a document's text is [data-doc-text]; [data-doc-close] closes a window.
const test = require("node:test");
const assert = require("node:assert/strict");
const { words, serve, patch } = require("../helpers/new-board-sample");
const { docsSample, manyNotes, listing, openDocs, rows, titles, put, fs, path } = require("../helpers/new-docs-sample");

const CHIPS = { handoff: "Hand-off", night: "Night report", review: "Review" };

test("the listing gives every document newest first, with its kind, subject, date and story", { timeout: 120000 }, async (t) => {
  const s = docsSample(t);
  const list = await listing(await serve(t, s.where.main));
  assert.equal(list.total, 7);
  assert.deepEqual(list.rows.map((row) => [row.kind, row.title, row.story?.id ?? null]), s.docs.map((one) => [one.kind, one.subject, one.story]));
  assert.equal(list.rows[0].story.short, "Temp folders", "the story by its short title");
  assert.ok(list.rows.every((row) => Number.isFinite(Date.parse(row.at))), "each with its date");
});

test("the listing comes 20 at a time, and filters by kind and by track", { timeout: 120000 }, async (t) => {
  const s = docsSample(t);
  manyNotes(s.where.main, 25);
  const dashboard = await serve(t, s.where.main);
  const first = await listing(dashboard), next = await listing(dashboard, "?from=20");
  assert.deepEqual([first.total, first.rows.length, next.rows.length], [32, 20, 12]);
  assert.equal(new Set([...first.rows, ...next.rows].map((row) => `${row.dir}/${row.name}`)).size, 32, "no row twice");
  const night = await listing(dashboard, "?kind=night");
  assert.deepEqual([night.total, night.rows.map((row) => row.title)], [2, ["7 stories merged", "An older night"]]);
  const track = await listing(dashboard, "?track=dashboard");
  assert.deepEqual(track.rows.map((row) => row.title), [s.docs[0].subject], "the documents of the track's open stories only (a merged story's are not kept, #1127)");
});

test("the goal shows its latest hand-off and night report, each with its chip, subject and date", { timeout: 120000 }, async (t) => {
  const s = docsSample(t);
  const page = await openDocs(t, s.where);
  await page.until(() => rows(page, '[data-docs="latest"]').length, 6000, "the goal's latest documents");
  const latest = rows(page, '[data-docs="latest"]');
  assert.match(words(page.$('[data-docs="latest"]')), /Latest/);
  assert.deepEqual(latest.map((el) => el.getAttribute("data-kind")), ["handoff", "night"]);
  assert.deepEqual(titles(latest), ["Builder stopped at the last tests", "7 stories merged"]);
  assert.ok(words(latest[0]).includes(CHIPS.handoff) && words(latest[1]).includes(CHIPS.night), "the chips");
  const date = latest[0].querySelector("[data-doc-date]");
  assert.match(words(date), /today|yesterday/);
  assert.ok(date.getAttribute("title"), "the exact date on hover");
});

test("an opened track shows at most 3 documents of its stories and a way to all of them", { timeout: 120000 }, async (t) => {
  const s = docsSample(t);
  for (const [n, role] of ["critic", "builder", "tester"].entries()) put(s.where.main, `.trickster/handoffs/${s.waiting}-${role}.md`, `# Waiting note ${n}\n`, 100 + n);
  const page = await openDocs(t, s.where);
  await page.until(() => page.$('[data-track="dashboard"] [data-track-toggle]'), 6000, "the track");
  page.$('[data-track="dashboard"] [data-track-toggle]').click();
  const place = '[data-track="dashboard"] [data-docs="track"]';
  await page.until(() => rows(page, place).length, 6000, "the track's documents");
  assert.match(words(page.$(place)), /Notes and specs/);
  assert.deepEqual(titles(rows(page, place)), [s.docs[0].subject, "Waiting note 0", "Waiting note 1"]);
  const all = page.$(`${place} [data-docs-all]`);
  assert.equal(words(all), "All 4 documents");
  all.click();
  await page.until(() => rows(page, "[data-dialog]").length === 4, 6000, "the track's 4 documents in a window");
});

test("All reports shows the last 5 by date with their story or the whole goal, and Show all", { timeout: 120000 }, async (t) => {
  const s = docsSample(t);
  const page = await openDocs(t, s.where);
  const table = page.$('[data-docs="all"]');
  assert.match(words(table), /All reports/);
  const shown = rows(page, '[data-docs="all"]');
  assert.deepEqual(titles(shown).slice(0, 5), s.docs.slice(0, 5).map((one) => one.subject));
  assert.match(words(table.querySelector("[data-list-foot]")), /^2 more/, "the rest scrolls inside (#965)");
  assert.match(words(shown[0]), /Temp folders/);
  const number = shown[0].querySelector(`a[href="/story/${s.building}"]`);
  assert.equal(words(number), `#${s.building}`, "the story's number is the link");
  assert.match(words(shown[4]), /Whole goal/);
  assert.ok(words(shown[2]).includes(CHIPS.review));
  assert.match(words(table.querySelector("[data-docs-all]")), /Show all 7/);
});

test("the night report opens as read-only text with its path, and closing returns to the Plan", { timeout: 120000 }, async (t) => {
  const s = docsSample(t);
  const page = await openDocs(t, s.where);
  await page.until(() => rows(page, '[data-docs="latest"]').length === 2, 6000, "the latest documents");
  rows(page, '[data-docs="latest"]')[1].querySelector("[data-doc-open]").click();
  await page.until(() => page.$("[data-dialog] [data-doc-text]"), 6000, "the document's window");
  const said = words(page.$("[data-dialog]"));
  for (const part of ["7 stories merged", CHIPS.night, "session-reports/night-run.md", "Read only"]) assert.ok(said.includes(part), part);
  const text = page.$("[data-doc-text]").textContent;
  assert.ok(text.includes("## Merged") && text.includes("One helper for every git call"), "the file's text as written");
  assert.equal(page.$("[data-dialog] textarea"), null, "nothing to edit");
  page.$("[data-dialog] [data-doc-close]").click();
  await page.until(() => !page.$("[data-dialog]"), 6000, "the window closed");
  assert.ok(page.$('[data-strip="plan"]').hasAttribute("open") && page.$("[data-plan-goal]"), "the Plan is still open");
  assert.equal(page.writes().length, 0, "reading writes nothing");
});

test("Show all opens the full list 20 at a time, with kind filters, and a row opens its document", { timeout: 120000 }, async (t) => {
  const s = docsSample(t);
  manyNotes(s.where.main, 25);
  const page = await openDocs(t, s.where);
  page.$('[data-docs="all"] [data-docs-all]').click();
  await page.until(() => rows(page, "[data-dialog]").length === 20, 6000, "the first 20 rows");
  assert.match(words(page.$("[data-dialog]")), /32 documents, newest first/);
  assert.deepEqual([...page.$$("[data-dialog] [data-docs-filter]")].map(words), ["All", "Hand-off", "Night report", "Spec", "Review", "Pictures"]);
  page.$("[data-dialog] [data-docs-more]").click();
  await page.until(() => rows(page, "[data-dialog]").length === 32, 6000, "the rest");
  assert.equal(page.$("[data-dialog] [data-docs-more]"), null, "no more");
  page.$('[data-dialog] [data-docs-filter="review"]').click();
  await page.until(() => rows(page, "[data-dialog]").length === 1, 6000, "the reviews only");
  assert.deepEqual(titles(rows(page, "[data-dialog]")), ["Round 1, two fixes asked"]);
  page.$("[data-dialog] [data-doc-open]").click();
  await page.until(() => page.$("[data-doc-text]"), 6000, "the review's text");
});

test("a hand-off window names the folder the file is really in", { timeout: 120000 }, async (t) => {
  const s = docsSample(t);
  const page = await openDocs(t, s.where);
  rows(page, '[data-docs="all"]')[0].querySelector("[data-doc-open]").click();
  await page.until(() => page.$("[data-dialog] [data-doc-text]"), 6000, "the hand-off's window");
  assert.ok(words(page.$("[data-dialog]")).includes(`.trickster/handoffs/${s.building}-builder.md`));
});

test("a story's target and after screenshots are one Pictures row, and its window shows both", { timeout: 120000 }, async (t) => {
  const s = docsSample(t);
  const names = ["20261216090000-0000000a.png", "20261216090100-0000000b.png", "20261216090200-0000000c.png"];
  const folder = path.join(s.where.store.dir, "pictures");
  fs.mkdirSync(folder, { recursive: true });
  for (const name of names) fs.writeFileSync(path.join(folder, name), "png");
  const at = new Date().toISOString();
  patch(s.where, s.building, { pictures: ["Target: plan", "After: plan", "A sketch"].map((label, i) => ({ label, at, path: `pictures/${names[i]}` })) });
  const page = await openDocs(t, s.where);
  const found = rows(page, '[data-docs="all"]').filter((el) => el.getAttribute("data-kind") === "pictures");
  assert.deepEqual(titles(found), ["2 screenshots"]);
  found[0].querySelector("[data-doc-open]").click();
  await page.until(() => page.$("[data-dialog] img"), 6000, "the pictures window");
  assert.deepEqual([...page.$$("[data-dialog] img")].map((el) => el.getAttribute("src")), names.slice(0, 2).map((name) => `/api/pictures/${name}`));
});
