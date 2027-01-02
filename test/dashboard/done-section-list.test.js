// Journey done-section, second file (docs/features/board.md, #1194): groups, live updates, 45 rows, links,
// the Plan's button and Drift. The name says the part. Hooks: test/helpers/done-sample.js.
const h = require("../helpers/done-sample");
const test = require("node:test");
const assert = require("node:assert/strict");

const { HOUR, S, ago, words, need, press, ask, json, EVIL } = h;
const { rightClick } = require("../helpers/board-sections-sample");
const { openPage } = require("../helpers/new-page");

test("part A: lines of every kind stand in New, Better, small fixes, Not described yet and the closed line, in this order", { timeout: 120000 }, async (t) => {
  const w = h.world(t);
  const fresh = h.merged(w, "Title of new", 30, ["new", "A new thing", "you can do it"]);
  const better = h.merged(w, "Title of better", 40, ["better", "A better thing", "it is faster"]);
  const fixes = Array.from({ length: 7 }, (_, i) => h.merged(w, `Title of fix ${i}`, 20 - i, ["fixed", `repair number ${i}`]));
  const none = h.merged(w, "Title without a line", 25);
  const host = w.add("Host story");
  w.patch(host, { short: "Host" });
  h.end(w, w.add("Put away"), { kind: "put into", to: host }, 5);
  h.end(w, w.add("Dropped one"), { kind: "dropped", reason: "it went stale" }, 6);
  h.end(w, w.add("Silent one"), { kind: "answered" }, 7);
  const page = await h.board(t, await w.server(), { storage: h.seen(Date.now() - HOUR) });
  await h.openDone(page, `[data-line="${fresh}"]`);
  assert.deepEqual(h.groups(page).filter((name) => name !== "earlier"), ["new", "better", "fixed", "none", "closed"]);
  assert.match(h.textOf(page, '[data-done-group="new"]'), /New.*A new thing.*you can do it/);
  assert.match(h.textOf(page, '[data-done-group="better"]'), /Better.*A better thing.*it is faster/);
  assert.deepEqual([h.rowIds(page, '[data-done-group="new"]'), h.rowIds(page, '[data-done-group="better"]'), h.rowIds(page, '[data-done-group="none"]')], [[fresh], [better], [none]]);
  assert.match(h.textOf(page, `[data-line="${fresh}"]`), new RegExp(String(100 + fresh)), "its pull request");
  assert.match(h.textOf(page, '[data-done-group="none"]'), /Not described yet.*Title without a line/);
  const small = () => h.textOf(page, '[data-done-group="fixed"]');
  assert.match(small(), /repair number 6.*repair number 5.*and 5 more/);
  assert.doesNotMatch(small(), /repair number 4/);
  assert.doesNotMatch(h.textOf(page, '[data-done-group="closed"]'), /Put away|went stale/, "a number only");
  assert.match(h.textOf(page, '[data-done-group="closed"]'), /3/);
  need(page, `${S} [data-done-group="fixed"] [data-done-open]`).click();
  await page.until(() => h.rowIds(page, '[data-done-group="fixed"]').length === 7, 6000, "the seven fixes");
  assert.ok(h.rowIds(page, '[data-done-group="fixed"]').every((id) => fixes.includes(id)));
  need(page, `${S} [data-done-group="closed"] [data-done-open]`).click();
  await page.until(() => /No reason given/.test(h.textOf(page, '[data-done-group="closed"]')), 6000, "the closed ones");
  const closed = h.textOf(page, '[data-done-group="closed"]');
  assert.match(closed, new RegExp(`Put into #${host}, Host`));
  assert.match(closed, /it went stale/);
});

test("part A: without one recap line there is no group name, only one line a story", { timeout: 120000 }, async (t) => {
  const w = h.world(t);
  const id = h.merged(w, "Only its title", 5);
  const page = await h.board(t, await w.server(), { storage: h.seen(Date.now() - HOUR) });
  await h.openDone(page, `[data-line="${id}"]`);
  assert.match(h.textOf(page, `[data-line="${id}"]`), new RegExp(`Only its title.*${100 + id}`));
  assert.doesNotMatch(h.textOf(page), /Not described yet/);
});

test("part A: a line written while the section is open moves the story; while it is scrolled only the counts change", { timeout: 120000 }, async (t) => {
  const w = h.world(t);
  const id = h.merged(w, "Waits for its line", 20);
  h.merged(w, "Has one", 30, ["new", "A new thing"]);
  const page = await h.board(t, await w.server(), { storage: h.seen(Date.now() - HOUR) });
  await h.openDone(page, `[data-done-group="none"] [data-line="${id}"]`);
  h.describe(w, id, "better", "Now described");
  await page.untilAdvancing(() => h.rowIds(page, '[data-done-group="better"]').includes(id), 90, "the story under Better");
  assert.ok(!page.$(`${S} [data-done-group="none"]`), "nothing left without a line");
  const scroll = need(page, `${S} [data-done-scroll]`);
  scroll.scrollTop = 200;
  scroll.dispatchEvent(new page.doc.defaultView.Event("scroll"));
  const before = h.rowIds(page);
  const later = h.merged(w, "Arrives later", 1, ["new", "Later thing"]);
  await page.untilAdvancing(() => /3 since/.test(h.headWords(page)), 90, "the new count");
  await page.advance(2000);
  await page.until(() => !page.pending(), 6000, "the reads");
  assert.deepEqual(h.rowIds(page), before, `what is read does not move (#${later} waits)`);
});

test("part A: of 45 stories 20 are read, then the rest at once (#1346), none twice; a failed read keeps the rows and offers Try again", { timeout: 120000 }, async (t) => {
  const w = h.world(t);
  const all = Array.from({ length: 45 }, (_, i) => h.merged(w, `Result ${i}`, 5 + i));
  const dashboard = await w.server();
  const first = await h.done(dashboard);
  assert.equal(first.rows.length, 20);
  const second = (await h.done(dashboard, `list=results&since=1&after=${first.rows.at(-1).id}`));
  assert.equal(second.total, 45);
  assert.deepEqual(second.rows.map((row) => row.id), all.slice(20, 40));
  const page = await h.board(t, dashboard, { storage: h.seen(Date.now() - 2 * HOUR) });
  let down = true; // openDone brings every row into view, so the rest is asked for at once: only that read fails
  page.fail.has = (address) => down && address === "/api/done" && /[?&]after=/.test(page.requests.at(-1).path);
  await h.openDone(page, "[data-line]");
  await h.readOn(page, () => /Try again/.test(h.textOf(page)));
  assert.equal(h.rowIds(page).length, 20, "the rows stay");
  down = false;
  need(page, `${S} [data-retry]`).click();
  await h.readOn(page, () => h.rowIds(page).length === 45);
  assert.equal(new Set(h.rowIds(page)).size, 45);
});

test("part A: a list that cannot be read is one line with Try again, and the board stands", { timeout: 120000 }, async (t) => {
  const w = h.world(t);
  const id = h.merged(w, "Result", 5);
  const page = await h.board(t, await w.server(), { storage: h.seen(Date.now() - HOUR) });
  page.fail.add("/api/done");
  await h.openDone(page, "[data-retry]");
  assert.match(h.textOf(page), /Try again/);
  assert.ok(need(page, "[data-columns]"));
  page.fail.delete("/api/done");
  need(page, `${S} [data-retry]`).click();
  await h.openDone(page, `[data-line="${id}"]`);
});

test("part A: markup in a title, a recap line and a reason stays text", { timeout: 120000 }, async (t) => {
  const w = h.world(t);
  const titled = h.merged(w, `${EVIL} title`, 5);
  const described = h.merged(w, "Described", 6, ["new", `${EVIL} what`, `${EVIL} gives`]);
  h.end(w, w.add("Dropped"), { kind: "dropped", reason: `${EVIL} reason` }, 7);
  const page = await h.board(t, await w.server(), { storage: h.seen(Date.now() - HOUR) });
  await h.openDone(page, `[data-line="${titled}"]`);
  need(page, `${S} [data-done-group="closed"] [data-done-open]`).click();
  await page.until(() => h.textOf(page).includes(`${EVIL} reason`), 6000, "the reason as written");
  assert.ok(h.textOf(page, `[data-line="${titled}"]`).includes(`${EVIL} title`));
  assert.ok(h.textOf(page, `[data-line="${described}"]`).includes(`${EVIL} what`));
  assert.ok(!page.$(`${S} img`));
});

test("part A: every row has one link to its story, and a right click or the word opens Quick look on its After pictures, newest first", { timeout: 120000 }, async (t) => {
  const w = h.world(t);
  const id = h.merged(w, "Cart total", 5, ["new", "The total"]);
  const other = h.merged(w, "No pictures", 6);
  w.patch(id, { pictures: [{ path: "a.png", label: "After, first shot", at: ago(60) }, { path: "b.png", label: "After, last shot", at: ago(5) }, { path: "c.png", label: "Before", at: ago(1) }] });
  for (const name of ["a", "b", "c"]) w.write(`pictures/${name}.png`, "x");
  const page = await h.board(t, await w.server(), { storage: h.seen(Date.now() - HOUR) });
  await h.openDone(page, `[data-line="${id}"]`);
  for (const one of [id, other]) {
    const links = need(page, `${S} [data-line="${one}"]`).querySelectorAll("a");
    assert.deepEqual(links.map((a) => a.getAttribute("href")), [`/story/${one}`]);
  }
  assert.ok(!page.$(`${S} [data-line="${other}"] [data-done-pictures]`), "no word without pictures");
  const look = () => words(page.$("[data-look]"));
  const link = need(page, `${S} [data-line="${id}"] a`);
  rightClick(page, link);
  await page.until(() => /last shot/.test(look()), 6000, "Quick look on the newest After picture");
  assert.match(look(), /1 of 2/);
  press(page, need(page, "[data-look]"), "Escape");
  await page.until(() => !page.$("[data-look]"), 6000, "closed");
  need(page, `${S} [data-line="${id}"] [data-done-pictures]`).click();
  await page.until(() => /last shot/.test(look()), 6000, "Quick look from the word");
});

test("part E: the Plan's stories done button opens Done, scrolls to it and leaves the Plan as it was", { timeout: 120000 }, async (t) => {
  const w = h.world(t);
  const one = w.add("Done in the line"), two = w.add("Still to do");
  h.drawLine(w.store, [one, two], { name: "Night", goal: "Ship it", at: ago(120) });
  w.finish(one, 5);
  const page = await h.board(t, await w.server(), { storage: h.seen(Date.now() - HOUR) });
  const button = page.$$('[data-section="plan"] summary button').find((el) => /1 of 2 stories done/.test(words(el)));
  assert.ok(button, "'1 of 2 stories done' is a button");
  const plan = () => need(page, '[data-section="plan"]').hasAttribute("open");
  const was = plan();
  button.click();
  await page.until(() => h.box(page).hasAttribute("open"), 6000, "Done opened");
  assert.ok(page.doc.scrolledTo && h.box(page).contains(page.doc.scrolledTo), "scrolled to Done");
  assert.equal(plan(), was);
});

test("part E: Drift no longer lists a merged story that is not done, and still shows another gap; numbers and doneSince are gone", { timeout: 120000 }, async (t) => {
  const w = h.world(t);
  const merged = w.add("Merged, not written down"), bare = w.add("No description");
  w.patch(bare, { details: "" });
  w.track("Shop", merged, bare);
  w.fact(merged, "merged", { pr: 9 }, 5);
  const dashboard = await w.server();
  const state = json(await ask(dashboard, `/api/state?since=${Date.now() - HOUR}`));
  assert.ok(state.doneHead, "the section's own head");
  assert.ok(!("numbers" in state), "numbers");
  assert.ok(!("doneSince" in state), "doneSince");
  const gaps = state.status.needsList.filter((one) => one.kind === "drift");
  assert.ok(gaps.some((one) => one.id === bare), "another gap");
  assert.ok(!gaps.some((one) => one.gap === "merged-not-done"), "merged, not done");
  assert.ok((await h.done(dashboard)).rows.some((row) => row.id === merged), "it stands in Done");
});

test("part A: the joined names of the small fixes drop one closing full stop, so no full stop stands before a comma", { timeout: 120000 }, async (t) => {
  const w = h.world(t);
  for (let i = 0; i < 4; i++) h.merged(w, `Title of fix ${i}`, 20 - i, ["fixed", `repair number ${i}.`]);
  const page = await h.board(t, await w.server(), { storage: h.seen(Date.now() - HOUR) });
  await h.openDone(page, '[data-done-group="fixed"]');
  assert.match(h.textOf(page, '[data-done-group="fixed"]'), /repair number 3 · repair number 2, and 2 more/);
});

test("#1346 B: a Done list asked with all=1 sends the whole rest at once", { timeout: 120000 }, async (t) => {
  const w = h.world(t);
  for (let i = 0; i < 25; i += 1) h.end(w, w.add(`Closed ${i}`), { kind: "dropped", reason: "stale" }, 5 + i);
  const body = await h.done(await w.server(), "list=closed&since=1&all=1");
  assert.deepEqual([body.rows.length, body.total], [25, 25]);
});

test("one new story and a line open, then another merges: the foot's click shows it (#1340)", { timeout: 120000 }, async (t) => {
  const w = h.world(t);
  for (const i of [1, 2, 3]) h.end(w, w.add(`Old ${i}`), { kind: "done", merged: true, pr: 900 + i }, new Date(Date.now() - i * h.DAY).toISOString());
  h.merged(w, "First new", 5, ["new", "First thing"]);
  const page = await h.board(t, await w.server(), { storage: h.seen(Date.now() - h.HOUR) });
  await h.openDone(page, '[data-half="right"] [data-day]');
  h.need(page, `${h.S} [data-half="right"] [data-day] [data-done-open]`).click();
  await page.until(() => page.$(`${h.S} [data-half="right"] [data-day][data-open] [data-line]`), 6000, "the day open");
  const id = h.merged(w, "Arrives later", 1, ["new", "Later thing"]);
  await page.untilAdvancing(() => /1 more new/.test(h.textOf(page, '[data-half="left"] [data-list-foot]')), 90, "the foot says one more");
  assert.ok(!h.rowIds(page, '[data-half="left"]').includes(id), "held back while the day is open");
  h.need(page, `${h.S} [data-half="left"] [data-list-foot] button`).click();
  await page.untilAdvancing(() => h.rowIds(page, '[data-half="left"]').includes(id), 90, "the new story at the left");
  assert.ok(page.$(`${h.S} [data-half="right"] [data-day][data-open]`), "the day stays open");
});

test("B (#1413): a late Done read takes the room of the rows the list will show, not of one", { timeout: 120000 }, async (t) => {
  const w = h.world(t), hold = {};
  for (let i = 0; i < 9; i += 1) h.merged(w, `Result ${i}`, 5 + i);
  let release;
  hold["/api/done"] = new Promise((resolve) => { release = resolve; });
  t.after(() => release()); // a failed assert leaves no fetch waiting
  const page = await openPage(t, await w.server(), "/new", { hold });
  await page.until(() => page.$(S), 6000, "the Done section");
  await h.openDone(page, "[data-waiting]");
  assert.equal(page.$$(`${S} [data-waiting] .sk`).length, 7);
});

// #1514 (docs/specs/dashboard-clicks-and-lists.md, Spec value 3): every open list that was not read is read after Try again
test("#1514: Small fixes and Closed opened while reads fail both show their rows after one Try again", { timeout: 120000 }, async (t) => {
  const { page, open, failing, retry } = await h.failedLists(t);
  await failing();
  open(h.CLOSED);
  retry({ works: true });
  await page.until(() => h.rowIds(page, h.FIXED).length === 2 && /not needed/.test(h.textOf(page, h.CLOSED)), 6000, "the rows of both lists");
  assert.equal(page.$$(`${S} .sk`).length, 0, "no grey row");
});

test("#1514: while reads keep failing, each Try again reads every open unread list once and then nothing", { timeout: 120000 }, async (t) => {
  const { page, open, failing, retry } = await h.failedLists(t);
  await failing();
  for (const line of [h.CLOSED, h.DAY_LINE, h.DAY_LINE]) { open(line); await page.advance(100); } // the day is shut again: not open, not read
  for (let press = 0; press < 2; press += 1) {
    const before = page.requests.length;
    retry();
    await page.advance(2000);
    await page.until(() => !page.pending() && page.$(`${S} [data-retry]`), 6000, "the Try again line");
    const read = page.requests.slice(before).map((one) => /^\/api\/done\?list=(\w+)/.exec(one.path)?.[1]).filter(Boolean);
    assert.deepEqual(read.sort(), ["closed", "fixed"]);
  }
});

for (const [what, first, line, shows] of [
  ["an earlier day", null, h.DAY_LINE, /Old one/],
  ["a day's Closed line", h.DAY_LINE, `${h.DAY_LINE} .done-closed`, /too old/],
]) {
  test(`#1514: ${what} opened after a failed read shows its rows after Try again`, { timeout: 120000 }, async (t) => {
    const { page, open, failing, retry } = await h.failedLists(t);
    if (first) { open(first); await page.until(() => /Old one/.test(h.textOf(page, `${first} .op-body`)), 6000, "the day's stories"); }
    await failing();
    open(line);
    retry({ works: true });
    await page.until(() => shows.test(h.textOf(page, `${line} .op-body`)), 6000, `the rows of ${what}`);
  });
}
