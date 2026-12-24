// Journey new-plan-docs, Part C of docs/specs/dashboard-complete.md (#980; values 3 and 9; targets dash-30 to dash-33): the documents per
// goal, per track and by date, opened and closed. A real server over test/helpers/new-docs-sample.js; the built file in a page without a browser.
//
// THE DATA: GET /api/reports[?from=<n>&kind=<kind>&track=<id>] -> { total, rows: [at most 20, newest first: { dir, name, kind, title, at,
//   story: { id, short } | null }] }; kind is handoff | night | spec | review | pictures; `dir`/`name` open with /api/reports/<dir>/<name>.
// THE HOOKS: [data-docs="all"] (the goal's), [data-track="<id>"] [data-docs="track"], [data-docs="all"] (the table); a row [data-doc]
//   data-kind with [data-doc-title], [data-doc-date] (title = exact date) and a control [data-doc-open]; [data-docs-all] ("All <n>
//   documents", "Show all <n>") opens the list window; in it [data-docs-filter="all|<kind>"] and [data-docs-more]. A window is
//   [data-dialog]; a document's text is [data-doc-text]; [data-doc-close] closes a window.
const test = require("node:test");
const assert = require("node:assert/strict");
const { words, serve, patch } = require("../helpers/new-board-sample");
const { world, notes, section } = require("../helpers/board-live-sample");
const { openPage } = require("../helpers/new-page");
const { docsSample, manyNotes, listing, openDocs, rows, titles, put, fs, path } = require("../helpers/new-docs-sample");

const CHIPS = { handoff: "Hand-off", night: "Night report", review: "Review" };

test("the listing gives every document newest first, with its kind, subject, date and story", { timeout: 120000 }, async (t) => {
  const s = docsSample(t);
  const list = await listing(await serve(t, s.where.main));
  assert.equal(list.total, 6, "the spec is left out (#965)");
  assert.deepEqual(list.rows.map((row) => [row.kind, row.title, row.story?.id ?? null]), s.docs.filter((one) => one.kind !== "spec").map((one) => [one.kind, one.subject, one.story]));
  assert.equal(list.rows[0].story.short, "Temp folders", "the story by its short title");
  assert.ok(list.rows.every((row) => Number.isFinite(Date.parse(row.at))), "each with its date");
});

test("the listing comes 20 at a time, and filters by kind and by track", { timeout: 120000 }, async (t) => {
  const s = docsSample(t);
  manyNotes(s.where.main, 25);
  const dashboard = await serve(t, s.where.main);
  const first = await listing(dashboard), next = await listing(dashboard, "?from=20");
  assert.deepEqual([first.total, first.rows.length, next.rows.length], [31, 20, 11]);
  assert.equal(new Set([...first.rows, ...next.rows].map((row) => `${row.dir}/${row.name}`)).size, 31, "no row twice");
  const night = await listing(dashboard, "?kind=night");
  assert.deepEqual([night.total, night.rows.map((row) => row.title)], [2, ["7 stories merged", "An older night"]]);
  const track = await listing(dashboard, "?track=dashboard");
  assert.deepEqual(track.rows.map((row) => row.title), [s.docs[0].subject], "the documents of the track's open stories only (a merged story's are not kept, #1127)");
});

test("Reports shows the rows newest first with their story or the whole goal, five then a footer, and no button to a list", { timeout: 120000 }, async (t) => {
  const s = docsSample(t);
  manyNotes(s.where.main, 1);
  const page = await openDocs(t, s.where);
  const table = page.$('[data-docs="all"]');
  const shown = rows(page, '[data-docs="all"]');
  assert.deepEqual(titles(shown).slice(0, 5), ["Built", "Built", "Security review", "Built", "Night report"], "named by role, not by heading");
  assert.match(words(table.querySelector("[data-list-foot]")), /^2 more/, "the rest scrolls inside (#965)");
  const story = shown[0].querySelector(`a[href="/story/${s.building}"]`);
  assert.equal(words(story), "Temp folders", "the story's title is the link");
  assert.match(words(shown[0]), new RegExp(`#${s.building}`));
  assert.match(words(shown[4]), /Whole goal/);
  assert.ok(words(shown[2]).includes(CHIPS.review));
  assert.equal(page.$('[data-section="reports"] [data-docs-all]'), null);
});

test("the night report opens as read-only text with its path, and closing returns to the Plan", { timeout: 120000 }, async (t) => {
  const s = docsSample(t);
  const page = await openDocs(t, s.where);
  rows(page, '[data-docs="all"]').find((el) => el.getAttribute("data-kind") === "night").querySelector("[data-doc-open]").click();
  await page.until(() => page.$("[data-dialog] [data-doc-text]"), 6000, "the document's window");
  const said = words(page.$("[data-dialog]"));
  for (const part of ["7 stories merged", CHIPS.night, "session-reports/night-report-run.md", "Read only"]) assert.ok(said.includes(part), part);
  const text = page.$("[data-doc-text]").textContent;
  assert.ok(text.includes("## Merged") && text.includes("One helper for every git call"), "the file's text as written");
  assert.equal(page.$("[data-dialog] textarea"), null, "nothing to edit");
  page.$("[data-dialog] [data-doc-close]").click();
  await page.until(() => !page.$("[data-dialog]"), 6000, "the window closed");
  assert.ok(page.$('[data-strip="plan"]').hasAttribute("open") && page.$("[data-plan-goal]"), "the Plan is still open");
  assert.equal(page.writes().length, 0, "reading writes nothing");
});

test("a hand-off window names the folder the file is really in", { timeout: 120000 }, async (t) => {
  const s = docsSample(t);
  const page = await openDocs(t, s.where);
  rows(page, '[data-docs="all"]')[0].querySelector("[data-doc-open]").click();
  await page.until(() => page.$("[data-dialog] [data-doc-text]"), 6000, "the hand-off's window");
  assert.ok(words(page.$("[data-dialog]")).includes(`.trickster/handoffs/${s.building}-builder.md`));
});

test("a story's target and after screenshots are no row of Reports (#965)", { timeout: 120000 }, async (t) => {
  const s = docsSample(t);
  const names = ["20261216090000-0000000a.png", "20261216090100-0000000b.png", "20261216090200-0000000c.png"];
  const folder = path.join(s.where.store.dir, "pictures");
  fs.mkdirSync(folder, { recursive: true });
  for (const name of names) fs.writeFileSync(path.join(folder, name), "png");
  const at = new Date().toISOString();
  patch(s.where, s.building, { pictures: ["Target: plan", "After: plan", "A sketch"].map((label, i) => ({ label, at, path: `pictures/${names[i]}` })) });
  const page = await openDocs(t, s.where);
  assert.equal(rows(page, '[data-docs="all"]').filter((el) => el.getAttribute("data-kind") === "pictures").length, 0, "left out of Reports (#965)");
});

test("a report's name, second line and sign say what it is and how it ended", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const sha = "a".repeat(40);
  const doc = (role, minutes) => { const id = w.add(`story of ${role}`); w.doc(`.trickster/handoffs/${id}-${role}.md`, minutes); return id; };
  const verdict = (id, role, value) => w.fact(id, "verdict", { role, verdict: value, sha }, 5);
  const approved = doc("card-reviewer", 1), changes = doc("security-reviewer", 2), critic = doc("spec-reviewer", 3);
  const tests = doc("test-writer", 4), unknown = doc("window-cleaner", 5), settled = doc("ux-reviewer", 6);
  verdict(approved, "card-reviewer", "APPROVED");
  verdict(changes, "security-reviewer", "CHANGES");
  verdict(settled, "ux-reviewer", "CHANGES");
  w.fact(settled, "built", { branch: "feature/a", commit: sha }, 1);
  w.fact(critic, "critiqued", { branch: "feature/a", commit: sha, spec: "docs/specs/a.md", findings: "8" }, 5);
  put(w.main, "session-reports/night-report-24.md", "# Night report: 7 stories merged\n", 7);
  const page = await openPage(t, await w.server(), "/new", {});
  await page.until(() => page.$("[data-columns]"), 6000, "the Board");
  await section(page, "reports", "[data-doc]");
  await page.until(() => page.$('[data-section="reports"] [data-show-all]') || page.$$('[data-section="reports"] [data-doc]').length === 7, 6000, "the seven rows");
  const reports = page.$$('[data-section="reports"] [data-doc]');
  const want = [
    [/Code review\s*Approved/, "green"], [/Security review\s*Points to fix/, "amber"], [/Spec review\s*8 points/, "amber"],
    [/Tests written\s*Hand-off/, "blue"], [/window.cleaner\s*Hand-off/i, "blue"], [/Screen review\s*Points to fix/, "grey"],
    [/Night report\s*7 stories merged/, "violet"],
  ];
  want.forEach(([said, sign], at) => {
    assert.match(words(reports[at].querySelector("[data-doc-title]").parentElement), said);
    assert.equal(reports[at].querySelector("[data-sign]")?.getAttribute("data-sign"), sign, String(said));
  });
});

/** Reports open with 45 documents, 20 read; `scroll(row)` moves the list to that row and tells the page */
async function longReports(t) {
  const w = world(t);
  notes(w, 45);
  const hold = {};
  const page = await openPage(t, await w.server(), "/new", { hold });
  await page.until(() => page.$("[data-columns]"), 6000, "the Board");
  await section(page, "reports", "[data-doc]");
  const scroll = async (row) => {
    const list = page.$('[data-section="reports"] .scroll');
    list.scrollTop = row * 51;
    // a fake element has no onscroll, so the page listens under the prop's own spelling
    for (const name of ["scroll", "Scroll"]) list.dispatchEvent(new page.doc.defaultView.Event(name));
    await page.until(() => true);
  };
  const all = () => rows(page, '[data-docs="all"]').map(words); // each has its own minute: names repeat
  const foot = () => words(page.$('[data-section="reports"] [data-list-foot]'));
  const asked = () => page.requests.filter((one) => one.path.startsWith("/api/reports?from=")).map((one) => one.path);
  return { page, hold, scroll, all, foot, asked };
}

test("several scrolls before the next rows arrive read them once, and each document is one row", { timeout: 120000 }, async (t) => {
  const s = await longReports(t);
  for (const [at, total] of [[15, 40], [35, 45]]) {
    let release;
    s.hold["/api/reports"] = new Promise((done) => { release = done; });
    for (let i = 0; i < 4; i += 1) await s.scroll(at);
    release();
    await s.page.until(() => s.all().length >= total && !s.page.pending(), 6000, `${total} rows`);
    assert.equal(s.all().length, total);
  }
  assert.equal(new Set(s.all()).size, 45, "no row twice");
  assert.deepEqual(s.asked(), ["/api/reports?from=20", "/api/reports?from=40"]);
});

test("a failed read of more documents is said in the footer, keeps the rows and is read again only by Try again", { timeout: 120000 }, async (t) => {
  const s = await longReports(t);
  s.page.fail.add("/api/reports");
  await s.scroll(15);
  await s.page.until(() => /Could not load more documents/.test(s.foot()), 6000, "the failure in the footer");
  await s.scroll(15);
  assert.equal(s.all().length, 20);
  assert.equal(s.asked().length, 1, "a scroll alone does not ask again");
  s.page.fail.clear();
  s.page.$('[data-section="reports"] [data-list-foot] [data-retry]').click();
  await s.page.until(() => s.all().length === 40, 6000, "the next rows");
  assert.doesNotMatch(s.foot(), /Could not load/);
});
