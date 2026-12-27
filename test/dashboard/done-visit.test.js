// Journey done-visit (docs/specs/done-section-data.md, "Test cases", #1194): what stays in a visit, what starts one, no earlier visit,
// late merges. The name says the part. Hooks: test/helpers/done-sample.js.
const h = require("../helpers/done-sample");
const { openPage } = require("../helpers/new-page");
const test = require("node:test");
const assert = require("node:assert/strict");

const { MIN, HOUR, ago, need, press } = h;

/** A story merged an hour ago; this browser last looked two hours ago and was active a minute ago */
async function visit(t, at = Date.now() - MIN) {
  const w = h.world(t);
  const id = h.merged(w, "Merged an hour ago", 60);
  const base = Date.now() - 2 * HOUR;
  return { w, id, base, at, storage: h.seen(base, at), dashboard: await w.server() };
}

test("part D: a reload, a second tab and 29 quiet minutes stay in the visit", { timeout: 120000 }, async (t) => {
  const { base, storage, dashboard } = await visit(t);
  const first = await h.board(t, dashboard, { storage });
  assert.match(h.headWords(first), /1 since/);
  const second = await h.board(t, dashboard, { storage });
  assert.match(h.headWords(second), /1 since/, "the second tab");
  second.close();
  first.close();
  const again = await h.board(t, dashboard, { storage });
  assert.match(h.headWords(again), /1 since/, "after a reload");
  for (let i = 0; i < 2; i += 1) {
    await again.advance(29 * MIN);
    h.touch(again);
  }
  await again.advance(2000);
  assert.equal(h.visitOf(storage).base, base);
  assert.ok(h.visitOf(storage).at - Date.now() > 50 * MIN, "the activity is kept (the page's clock)");
  assert.match(h.headWords(again), /1 since/);
});

test("part D: the first move after 31 quiet minutes starts a new visit and reads again, without a reload", { timeout: 120000 }, async (t) => {
  const { storage, dashboard } = await visit(t);
  const page = await h.board(t, dashboard, { storage });
  assert.match(h.headWords(page), /1 since/);
  h.touch(page);
  const last = h.visitOf(storage).at;
  await page.advance(31 * MIN);
  assert.equal(h.visitOf(storage).at, last, "a timer is no activity");
  h.touch(page);
  await page.until(() => /None since/.test(h.headWords(page)), 6000, "the new visit's head");
  assert.equal(h.visitOf(storage).base, last, "you last looked: the end of the visit before");
});

test("part D: a page loaded after 40 quiet minutes is a new visit; the Checks page starts none", { timeout: 120000 }, async (t) => {
  const at = Date.now() - 40 * MIN;
  const { base, storage, dashboard } = await visit(t, at);
  const checks = await openPage(t, dashboard, "/checks", { storage });
  await checks.until(() => checks.requests.some((one) => one.path.startsWith("/api/state")) && !checks.pending(), 6000, "the Checks page");
  h.touch(checks);
  await checks.advance(2000);
  checks.close();
  assert.equal(h.visitOf(storage).base, base, "the Checks page");
  const page = await h.board(t, dashboard, { storage });
  assert.equal(h.visitOf(storage).base, at, "the Board");
  assert.match(h.headWords(page), /None since/);
});

test("part D: a page opened on a story's address starts a visit only once its window is closed", { timeout: 120000 }, async (t) => {
  const at = Date.now() - 40 * MIN;
  const { id, base, storage, dashboard } = await visit(t, at);
  const page = await h.board(t, dashboard, { storage, address: `/story/${id}` });
  await page.until(() => page.$("[data-dialog]"), 6000, "the story window");
  h.touch(page);
  assert.equal(h.visitOf(storage).base, base);
  press(page, need(page, "[data-dialog]"), "Escape");
  await page.until(() => !page.$("[data-dialog]"), 6000, "closed");
  h.touch(page);
  await page.until(() => h.visitOf(storage).base === at, 6000, "the new visit");
});

test("part D: a first visit, an old number, a broken value and no storage all mean the last 24 hours", { timeout: 120000 }, async (t) => {
  const w = h.world(t);
  h.merged(w, "Today's", 2 * 60);
  h.merged(w, "Older", 30 * 60);
  const dashboard = await w.server();
  const none = new (class extends Map { get() { throw new Error("no storage"); } set() { throw new Error("no storage"); } })();
  const kept = (value) => new Map([["trickster-seen:shop", value]]);
  for (const [name, storage] of [["first", new Map()], ["old number", kept(String(Date.now() - MIN))], ["broken", kept("{broken")], ["no storage", none]]) {
    const page = await h.board(t, dashboard, { storage });
    assert.match(h.headWords(page), /1 in the last 24 hours/, name);
    assert.deepEqual(h.pieces(page), [], `${name}: no bar`);
    page.close();
    if (storage !== none) assert.ok(h.visitOf(storage).at > 0, `${name}: the visit is kept`);
  }
});

test("part A: a merge written down after you last looked is new, also an older one and one nobody has written down", { timeout: 120000 }, async (t) => {
  const w = h.world(t);
  const merge = (title, at, written) => {
    const id = w.add(title);
    h.end(w, id, { kind: "done", merged: true, pr: 100 + id }, written);
    w.fact(id, "merged", { pr: 100 + id, at: ago(at) }, written);
    return id;
  };
  const late = merge("Seen late", 3 * 60, 60);
  merge("Seen before", 3 * 60, 3 * 60);
  const unwritten = w.add("Nobody wrote it down");
  w.patch(unwritten, { link: { branch: "feature/u", pr: 77 } });
  w.view({ prs: { 77: { state: "MERGED", branch: "feature/u", mergedAt: ago(4 * 60) } } });
  const body = await h.done(await w.server(), `since=${Date.now() - 2 * HOUR}`);
  assert.deepEqual(body.rows.map((row) => row.id), [late, unwritten]);
  assert.equal(body.merged, 2);
});

test("part D: a new visit while a day is open by hand reads that day again", { timeout: 120000 }, async (t) => {
  const { w, storage, dashboard } = await visit(t);
  const old = h.merged(w, "Merged two days ago", 48 * 60);
  const page = await h.board(t, dashboard, { storage });
  await h.openDone(page, "[data-day] [data-done-open]");
  page.$$(`${h.S} [data-day] [data-done-open]`).at(-1).click();
  await page.until(() => h.rowIds(page, "[data-day]").includes(old), 6000, "the opened day");
  h.touch(page);
  await page.advance(31 * MIN);
  // the new visit's state read fails, so the minute tick draws the new visit before anything is read for it. A draw from the store's
  // own read would swallow a throw; one from its clock does not: it comes out of advance()
  page.fail.add("/api/state");
  h.touch(page);
  await page.advance(2 * MIN);
  page.fail.delete("/api/state");
  assert.deepEqual(page.errors, []);
  await page.untilAdvancing(() => /None since/.test(h.headWords(page)) && h.rowIds(page, "[data-day]").includes(old), 40, "the day in the new visit");
});
