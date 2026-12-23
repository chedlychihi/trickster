// Journey light-board (docs/specs/keep-light.md, values 2 to 5, #1175): the board gets the open stories only, Done loads when it
// is seen, search finds finished stories, and a finished story's window still opens. The names the tests read: GET /api/done
// answers { rows, total }, GET /api/find answers { rows }; a failed load is `.doc-failed` with a "Try again" button.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { sample, board, words, stateOf, patch, serve, type, add, ago, ask, json, legacyMove, TOKEN } = require("../helpers/new-board-sample");
const { driftSample } = require("../helpers/plan-tiles-sample");
const { SIGN_OFF } = require("../helpers/new-api-story");
const { openPlan } = require("../helpers/new-plan-sample");
const { appendFact, stamp } = require("../../scripts/story/facts");
const { refOf } = require("../../scripts/story/clone");
const { addDone, asked, doneIds, seeDone } = require("../helpers/light");

const idsOf = (state) => state.stories.map((row) => row.id);
const results = (page) => page.$$("[data-search-results] [data-result]").map((one) => Number(one.getAttribute("data-result")));
const served = async (t, where) => serve(t, where.main);
const failed = (page, place) => page.$(`${place} .doc-failed`);
const record = (where, name, body) => { fs.mkdirSync(path.join(where.dir, "checks"), { recursive: true }); fs.writeFileSync(path.join(where.dir, "checks", `${name}.json`), JSON.stringify({ at: ago(60000), lanes: [{ name: "unit", status: "green", seconds: 4 }], ...body })); };
/** A done main story, a done part of it and an open story under that part */
function chain(where) {
  const [main, middle] = addDone(where.store, 2, { fields: (n) => ({ title: n ? "Middle part" : "Whole shop" }) });
  patch(where, main, { level: "main" });
  patch(where, middle, { parent: main });
  patch(where, 1, { parent: middle });
  return [main, middle];
}

test("the state holds open stories only: no bigger story of a drawn row, no parent and no level (#1192)", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  const family = chain(where);
  const plain = addDone(where.store, 3);
  const state = await stateOf(await served(t, where));
  assert.deepEqual(idsOf(state).filter((id) => [4, ...plain].includes(id)), [], "no other finished story is sent");
  assert.deepEqual(family.filter((id) => idsOf(state).includes(id)), [], "no bigger story of an open one either");
  assert.deepEqual(state.stories.filter((row) => "parent" in row || "level" in row), []);
  assert.equal(state.status.stages.done, 6, "the Done count still counts every one");
});

test("the state counts the stories finished since ?since=", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  addDone(where.store, 2, { age: 60000 });
  addDone(where.store, 3, { age: 5 * 86400000 });
  const dashboard = await served(t, where);
  const since = Date.now() - 3600000;
  const state = json(await ask(dashboard, `/api/state?since=${since}`));
  assert.equal(state.doneSince, state.status.stages.done - 3, "all but the three of five days ago");
});

test("a done story a project's stage after Merge still draws stays in the state; one past it does not", { timeout: 120000 }, async (t) => {
  const { where } = sample(t, { extra: { extensions: SIGN_OFF } });
  const [waiting, signed] = addDone(where.store, 2);
  appendFact(where.store.factsFile, stamp({ story: refOf(signed, where.store.clone()), kind: "signed-off", by: "hook", via: "hook", data: {} }), Date.now());
  const state = await stateOf(await served(t, where));
  assert.equal(state.views[waiting]?.stage, "ext-sign-off", "fixture: it waits in the project's stage");
  assert.deepEqual([idsOf(state).includes(waiting), idsOf(state).includes(signed)], [true, false]);
});

test("a check run names its finished story, and a finished story's drift row carries its own title and link", { timeout: 120000 }, async (t) => {
  const s = driftSample(t);
  record(s.where, "6000-byid", { story: 4 });
  patch(s.where, 3, { link: { branch: "feature/a-3-search" }, short: "Search" });
  record(s.where, "6001-bybranch", { branch: "feature/a-3-search" });
  const state = await stateOf(await served(t, s.where));
  const run = (id) => state.checks.find((one) => one.id === id);
  assert.deepEqual([run("6000-byid").title, run("6001-bybranch").title, run("6001-bybranch").short], ["Release notes", "Search page", "Search"]);
  assert.ok(!idsOf(state).includes(s.merged), "the merged story is finished");
  const gap = state.status.needsList.find((one) => one.kind === "drift" && one.id === s.merged);
  assert.deepEqual([gap.row?.id, gap.row?.title, gap.row?.link?.pr], [s.merged, "Merged story", 90]);
});

test("on the Board the names of finished stories stay: the check, the drift row; no bigger story groups them", { timeout: 120000 }, async (t) => {
  const s = driftSample(t);
  const [main] = addDone(s.where.store, 1, { fields: () => ({ title: "Whole shop" }) });
  patch(s.where, main, { level: "main" });
  patch(s.where, s.outside, { parent: main });
  record(s.where, "6000-byid", { story: 4, at: ago(120000) });
  record(s.where, "6001-newer", {}); // the strip lists the runs before the newest
  const dashboard = await served(t, s.where);
  assert.ok(!idsOf(await stateOf(dashboard)).includes(4), "story 4 is not among the rows the page gets");
  const page = await board(t, dashboard, { address: "/new?g=big" });
  assert.equal(page.$(`[data-big-group="${main}"]`), null);
  page.$('[data-strip="checks"] summary').click();
  assert.match(words(page.$('[data-strip="checks"]')), /Release notes/);
  openPlan(page);
  await page.until(() => /Merged story/.test(words(page.$('[data-list="drift"]'))), 6000, "the drift row's title");
});

test("/api/done gives 30 rows newest first with the range's total, pages without a gap or a repeat, a story without a finish time last", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  const tie = ago(40 * 60000);
  const made = addDone(where.store, 40, { age: 10 * 60000, fields: (n) => (n >= 25 && n < 35 ? { doneAt: tie, resolution: { kind: "done", by: "merge", at: tie } } : {}) });
  const [byResolution, timeless] = addDone(where.store, 2);
  patch(where, byResolution, { doneAt: null, resolution: { kind: "done", by: "you", at: ago(1000) } });
  patch(where, timeless, { doneAt: null, resolution: { kind: "done", by: "you" } });
  patch(where, 4, { doneAt: ago(20 * 86400000) });
  const dashboard = await served(t, where);
  const first = json(await ask(dashboard, "/api/done?since=0"));
  assert.equal(first.total, 43);
  assert.equal(first.rows.length, 30);
  assert.deepEqual(first.rows.slice(0, 2).map((row) => row.id), [byResolution, made[0]], "resolution.at stands in for doneAt");
  const last = first.rows.at(-1);
  const rest = json(await ask(dashboard, `/api/done?since=0&after=${encodeURIComponent(last.doneAt)},${last.id}`)).rows;
  assert.equal(rest.at(-1).id, timeless, "no finish time: last");
  assert.deepEqual([...first.rows, ...rest].map((row) => row.id).sort((a, b) => a - b), [4, ...made, byResolution, timeless].sort((a, b) => a - b), "every one once");
  const week = json(await ask(dashboard, `/api/done?since=${Date.now() - 7 * 86400000}`));
  assert.equal(week.total, 41, "the range's total leaves out the old and the timeless one");
});

test("/api/find finds finished stories by title, short title, number, kind and tag, at most 6, never an open one", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  const needles = addDone(where.store, 8, { fields: (n) => ({ title: `Needle ${n}` }) });
  const [other] = addDone(where.store, 1, { age: 3600000 * 24, fields: () => ({ title: "Plain words", short: "Zebra", kind: "chore", tag: "billing" }) });
  patch(where, 1, { title: "Needle that is open" });
  const dashboard = await served(t, where);
  const find = async (q) => json(await ask(dashboard, `/api/find?q=${encodeURIComponent(q)}`)).rows?.map((row) => row.id);
  assert.deepEqual(await find("needle"), needles.slice(0, 6), "the newest finished first");
  for (const q of ["plain words", "zebra", String(other), `#${other}`, "chore", "billing"]) assert.deepEqual(await find(q), [other], q);
});

test("a finished story's read carries its own row", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  const [id] = addDone(where.store, 1, { fields: () => ({ title: "Old one" }) });
  const body = json(await ask(await served(t, where), `/api/state/story/${id}`));
  assert.deepEqual([body.row?.id, body.row?.title, body.row?.stage], [id, "Old one", "done"]);
});

test("the first page asks for no finished rows; Done in view draws 30, Show more 60, none twice", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  addDone(where.store, 70);
  const page = await board(t, await served(t, where));
  assert.match(words(page.$("[data-done] h2")), /71 stories/, "the count is there before any row");
  assert.deepEqual([doneIds(page).length, asked(page, "/api/done").length], [0, 0], "nothing asked while Done is not seen");
  await seeDone(page);
  assert.equal(doneIds(page).length, 30);
  assert.match(words(page.$("[data-done] .more")), /Show more 41/, "from the range's total");
  page.$("[data-done] .more").click();
  await page.until(() => doneIds(page).length === 60, 6000, "30 more rows");
  assert.equal(new Set(doneIds(page)).size, 60);
});

test("a story finished while Done is open leaves its column, and the count and the list follow", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  const page = await board(t, await served(t, where));
  await seeDone(page);
  legacyMove(where.store, 1, "done");
  patch(where, 1, { doneAt: new Date().toISOString(), resolution: { kind: "done", by: "merge", at: new Date().toISOString() } });
  await page.untilAdvancing(() => doneIds(page).includes(1), 40, "the finished story in the list");
  assert.equal(page.$('[data-card="1"]'), null);
  assert.match(words(page.$("[data-done] h2")), /2 stories/);
  assert.ok(asked(page, "/api/done").length > 1, "the list was asked again for the new count");
});

test("Done that cannot load says so in one line, and Try again loads it; a failed Show more keeps the rows", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  addDone(where.store, 40);
  const page = await board(t, await served(t, where));
  page.fail.add("/api/done");
  await page.until(() => { if (!asked(page, "/api/done").length) page.see(page.$("[data-done]")); return failed(page, "[data-done]"); }, 6000, "the failed line");
  assert.match(words(failed(page, "[data-done]")), /Could not load finished stories · Try again/);
  page.fail.delete("/api/done");
  failed(page, "[data-done]").querySelector("button").click();
  await page.until(() => doneIds(page).length === 30, 6000, "the rows after Try again");
  page.fail.add("/api/done");
  page.$("[data-done] .more").click();
  await page.until(() => failed(page, "[data-done]"), 6000, "the failed line under the rows");
  assert.match(words(failed(page, "[data-done]")), /Could not load more stories · Try again/);
  assert.equal(doneIds(page).length, 30);
});

test("search shows open matches at once and finished ones under them after 200 ms; a failed search says so and Try again finds them", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  const [old] = addDone(where.store, 1, { fields: () => ({ title: "Search of long ago" }) });
  const page = await board(t, await served(t, where));
  const box = page.$("input[data-search]");
  page.fail.add("/api/find");
  type(page, box, "search");
  assert.deepEqual(results(page), [3], "the open one at once");
  assert.equal(asked(page, "/api/find").length, 0, "nothing asked before 200 ms");
  await page.advance(250);
  await page.until(() => failed(page, "[data-search-results]"), 6000, "the failed line");
  assert.match(words(failed(page, "[data-search-results]")), /Could not search finished stories · Try again/);
  assert.deepEqual(results(page), [3], "the open one stays");
  page.fail.delete("/api/find");
  failed(page, "[data-search-results]").querySelector("button").click();
  await page.until(() => results(page).includes(old), 6000, "the finished one");
  assert.deepEqual(results(page), [3, old]);
});

test("search finds a title only a finished story has: no 'no match' before the answer, and Enter opens it", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  const [old] = addDone(where.store, 1, { fields: () => ({ title: "Invoice export" }) });
  const page = await board(t, await served(t, where));
  const box = page.$("input[data-search]");
  type(page, box, "invoice");
  assert.doesNotMatch(words(page.$("[data-search-results]")), /No story matches/, "not said before the finished ones answered");
  await page.advance(250);
  await page.until(() => results(page).includes(old), 6000, "the finished one");
  assert.equal(asked(page, "/api/find").length, 1, "the finished ones come from the search address");
  const event = new (page.doc.defaultView.KeyboardEvent)("keydown", { bubbles: true, cancelable: true });
  event.key = "Enter";
  box.dispatchEvent(event);
  assert.match(page.doc.defaultView.location.href, new RegExp(`/story/${old}$`));
});

test("a finished story's address opens its window, which follows a note added elsewhere", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  const [id] = addDone(where.store, 1, { fields: () => ({ title: "Old one" }) });
  const dashboard = await served(t, where);
  assert.ok(!idsOf(await stateOf(dashboard)).includes(id), "the page has no row of it");
  const page = await board(t, dashboard, { address: `/story/${id}` });
  const win = () => page.$(`[data-story-window="${id}"]`);
  await page.until(() => /Old one/.test(words(win()?.querySelector("[data-win-title]"))), 6000, "the window of the finished story");
  const answer = await ask(dashboard, `/api/stories/${id}/note`, { method: "POST", origin: `http://127.0.0.1:${dashboard.address().port}`, token: TOKEN, body: { text: "Added from elsewhere", expect: where.store.read().items.find((one) => one.id === id).updatedAt } });
  assert.equal(answer.status, 200, answer.body);
  await page.untilAdvancing(() => /Added from elsewhere/.test(words(win())), 40, "the note in the open window");
});
