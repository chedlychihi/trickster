// Journey new-board, part 1 of docs/specs/dashboard-base.md (#911): the server gives the Board's state as data. A real
// server on port 0 over a temp project; a page without a browser (test/helpers/new-board-client.js). Part 2 (the trial
// Boards) has no test here.
//
// THE INTERFACE (the builder follows it; the test files and helpers read these names):
//  GET /api/state (no key, same host check as every read) -> 200 application/json
//    { boot, seq, at, status: {}, stories: [row], agents: [{ role, story, since }], checks: [{ at, lanes: [{ name, status, seconds }] }] }
//    row: { id (number), title, stage, kind, needs, updatedAt, ... }: one per story, never details/doneWhen/steps/log or any text > 300 chars;
//    times are ISO strings (never "5 min ago"). `boot` = the id of this server start, `seq` = the number of the last `rows` message.
//  GET /api/state/story/<id> -> { id, details, doneWhen, steps, log } (the opened story's long texts); 404 for no such story.
//  /api/events: `hello` gets `seq` (with version, boot). A new event `rows`: { boot, seq, upsert: [row], gone: [id] }, sent only when
//    a row differs from the last sent one (content decides, not file times), seq = the last seq + 1. The old `changed` event stays.
//  createDashboard({ ..., now }): the injected clock also drives the full re-read: past 60 s on `now()` a tick reads everything again.
//  scripts/dashboard/rows.js (pure, no Node-only calls in apply/stateAge so the page can ship the same code):
//    rowsOf(state, ...) / stateData(...) build the data; diffRows(prevRows[], nextRows[]) -> { upsert, gone };
//    fromState(body) -> held { boot, seq, rows: { [id]: row } };
//    apply(held, "hello"|"rows", data) -> { held, resync }  (resync when boot differs or seq !== held.seq + 1);
//    stateAge({ lastAt, goneSince, now }) -> "" or "as of HH:MM" (local time of lastAt) once now - goneSince > 15000.
//  scripts/dashboard/routes.js: ROUTES [{ method, path ("/story/<id>"), right: "read"|"key"|"open" }], rightOf(method, pathname) -> right|null.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { fixture, withExtensions, serve, ask, json, move, lib, until, EVIL } = require("../helpers/dashboard-live");
const { follow } = require("../helpers/new-board-client");
const { board, words, openPage } = require("../helpers/new-board-sample");

const rowsOf = (held) => Object.values(held.rows).sort((a, b) => a.id - b.id);
const fresh = async (dashboard) => json(await ask(dashboard, "/api/state"));
const story = (where, id) => where.store.read().items.find((one) => one.id === id);
const movedAway = (dashboard, where, id) => move(dashboard, id, { stage: "inbox", expect: story(where, id).updatedAt });
/** A clock the test moves; `n` counts the server's reads of it (one per tick), so a test waits on ticks, never on time */
const clockAt = () => { const c = { at: Date.now(), n: 0 }; c.now = () => { c.n += 1; return c.at; }; return c; };

test("state as data: one short row per story, times as times, the long texts only when a story is opened", { timeout: 120000 }, async (t) => {
  const where = fixture(t);
  assert.equal(where.store.change((list) => lib("story", "stories.js").setStory(list, "1", { details: "long text ".repeat(600) })).status, 200);
  const dashboard = await serve(t, where.main);
  const answer = await ask(dashboard, "/api/state");
  assert.equal(answer.status, 200);
  assert.match(answer.type, /^application\/json/);
  const state = json(answer);
  assert.deepEqual(state.stories.map((row) => row.id).sort(), [1, 2, 3, 4]);
  assert.equal(typeof state.boot, "string");
  assert.equal(typeof state.seq, "number");
  assert.equal(typeof state.status, "object");
  for (const row of state.stories) {
    for (const key of ["details", "doneWhen", "steps", "log"]) assert.ok(!(key in row), `row ${row.id} has no ${key}`);
    for (const value of Object.values(row)) assert.ok(typeof value !== "string" || value.length <= 300, `row ${row.id}: no long text`);
    assert.match(row.updatedAt, /^\d{4}-\d\d-\d\dT/);
  }
  assert.equal(state.agents[0].story, 3);
  assert.match(state.agents[0].since, /^\d{4}-\d\d-\d\dT/);
  assert.deepEqual(state.checks[0].lanes.map((lane) => lane.status), ["green", "red"]);
  assert.doesNotMatch(JSON.stringify(state), /\bago\b|just now|\d+ min\b/, "times are sent as times");
  const opened = json(await ask(dashboard, "/api/state/story/1"));
  assert.ok(opened.details.length > 5000);
  assert.deepEqual(opened.doneWhen, ["x"]);
  assert.equal((await ask(dashboard, "/api/state/story/999")).status, 404);
});

test("a story moves: one row is sent, the others stay; a story leaves: its id is sent as gone", { timeout: 120000 }, async (t) => {
  const where = fixture(t);
  const dashboard = await serve(t, where.main);
  const page = await follow(t, dashboard);
  const before = structuredClone(page.held);
  assert.equal(rowsOf(before).length, 4);
  assert.equal((await movedAway(dashboard, where, 1)).status, 200);
  const message = await page.nextRows(1);
  assert.deepEqual({ ids: message.upsert.map((row) => row.id), gone: message.gone, seq: message.seq, stage: message.upsert[0].stage }, { ids: [1], gone: [], seq: before.seq + 1, stage: "inbox" });
  await page.pump();
  assert.deepEqual(rowsOf(page.held).filter((row) => row.id !== 1), rowsOf(before).filter((row) => row.id !== 1), "the other rows are the same");
  assert.equal(where.store.change((list) => ({ status: 200, list: { ...list, items: list.items.filter((one) => one.id !== 4) } })).status, 200);
  const left = await page.nextRows(2);
  assert.deepEqual(left.gone, [4]);
  await page.pump();
  assert.equal(page.held.rows[4], undefined);
  assert.deepEqual(rowsOf(page.held), (await fresh(dashboard)).stories, "the held rows are what the server answers");
  assert.equal(page.resyncs, 0, "no number was missed, nothing was asked again");
});

test("a missed number: the page asks for everything again and holds the same rows as the server", { timeout: 120000 }, async (t) => {
  const where = fixture(t);
  const dashboard = await serve(t, where.main);
  const page = await follow(t, dashboard);
  await movedAway(dashboard, where, 1);
  await page.nextRows(1);
  page.skip(); // this message never reached the page
  await movedAway(dashboard, where, 2);
  await page.nextRows(2);
  await page.pump();
  assert.equal(page.resyncs, 1);
  assert.deepEqual(rowsOf(page.held), (await fresh(dashboard)).stories);
  assert.equal(page.held.rows[1].stage, "inbox");
});

test("a restarted server: the new start id is seen, a change made meanwhile is there, the state's age goes by itself", { timeout: 120000 }, async (t) => {
  const R = lib("dashboard", "rows.js");
  const where = fixture(t);
  const first = await serve(t, where.main);
  const port = first.address().port;
  const page = await follow(t, first);
  const lastAt = Date.now();
  const bootBefore = page.held.boot;
  await first.close();
  assert.equal(where.store.change((list) => lib("story", "stories.js").setStory(list, "1", { title: "Cart total, changed while the server was gone" })).status, 200);
  assert.match(R.stateAge({ lastAt, goneSince: lastAt, now: lastAt + 16000 }), /^as of \d\d:\d\d$/);
  const second = await serve(t, where.main, { port });
  const again = await follow(t, second);
  assert.notEqual(again.held.boot, bootBefore);
  page.held = { ...page.held, boot: bootBefore }; // the old page, on the same address, meets the new start
  const hello = again.events.events.find((one) => one.event === "hello").data;
  assert.equal(R.apply(page.held, "hello", hello).resync, true, "a restarted server: everything again");
  assert.equal(again.held.rows[1].title, "Cart total, changed while the server was gone");
  assert.equal(R.stateAge({ lastAt: Date.now(), goneSince: null, now: Date.now() + 99000 }), "", "live again: nothing shown");
});

test("file times start a rebuild, the content decides; once a minute everything is read again", { timeout: 120000 }, async (t) => {
  const where = fixture(t);
  const clock = clockAt();
  const dashboard = await serve(t, where.main, { now: clock.now });
  const page = await follow(t, dashboard);
  const file = path.join(where.dir, "stories.json");
  const ticks = async (count = 6) => { const from = clock.n; await until(() => clock.n >= from + count); };
  const stat = fs.statSync(file);
  fs.utimesSync(file, new Date(stat.atimeMs), new Date((Math.floor(stat.mtimeMs / 1000) + 5) * 1000)); // new time, same content; whole seconds: a fraction can come back 1 ms lower on Linux
  await ticks();
  assert.equal(page.rowsMessages().length, 0, "a new file time alone sends nothing");
  const text = fs.readFileSync(file, "utf8");
  assert.ok(text.includes('"Cart total"'));
  const kept = fs.statSync(file);
  fs.writeFileSync(file, text.replace('"Cart total"', '"Cart T0tal"')); // same size
  fs.utimesSync(file, new Date(kept.atimeMs), new Date(kept.mtimeMs)); // same time: the signature sees no change
  await ticks();
  assert.equal(page.rowsMessages().length, 0, "size and time are the same: not read yet");
  clock.at += 61000;
  const message = await page.nextRows(1);
  assert.deepEqual(message.upsert.map((row) => [row.id, row.title]), [[1, "Cart T0tal"]], "a missed change lives a minute at most");
});

test("reading needs no key and no change goes without it; another host name is refused; markup in a title stays text", { timeout: 120000 }, async (t) => {
  const where = fixture(t);
  const dashboard = await serve(t, where.main);
  const state = await ask(dashboard, "/api/state");
  assert.equal(state.status, 200, "no key: reading works");
  assert.equal(json(state).stories.find((row) => row.id === 2).title, `${EVIL} title`, "the title is text in the data");
  assert.equal((await ask(dashboard, "/api/state", { host: "evil.example:80" })).status, 403);
  assert.equal((await ask(dashboard, "/api/state/story/1", { host: "evil.example:80" })).status, 403);
  assert.equal((await ask(dashboard, "/api/state", { origin: "http://evil.example" })).status, 403);
  const change = await ask(dashboard, "/api/stories", { method: "POST", origin: `http://127.0.0.1:${dashboard.address().port}`, body: { text: "no key" } });
  assert.deepEqual([change.status, json(change).code], [403, "key"]);
  const page = await ask(dashboard, "/");
  assert.doesNotMatch(page.body, /<img src=x/, "the page shows it as text too");
  assert.match(state.type, /json/);
});

test("the pages of today keep working: the Board, an extension page, /story/<n> opened directly", { timeout: 120000 }, async (t) => {
  const where = fixture(t, { extra: withExtensions });
  const dashboard = await serve(t, where.main);
  const page = await board(t, dashboard, { address: "/" });
  const ids = json(await ask(dashboard, "/api/state")).stories.map((row) => row.id);
  const cards = page.$$("[data-card]").map((el) => Number(el.getAttribute("data-card")));
  assert.ok(cards.length > 0 && cards.every((id) => ids.includes(id)));
  const direct = await openPage(t, dashboard, "/story/3");
  await direct.until(() => direct.$('[data-story-window="3"]'), 6000, "the story opened directly");
  assert.match(words(direct.$('[data-story-window="3"]')), /Search page/);
  const extension = await ask(dashboard, "/x/throws");
  assert.equal(extension.status, 500);
  assert.match(extension.body, /The page extension failed/);
  assert.equal(lib("dashboard", "routes.js").rightOf("GET", "/x/throws"), "read", "an extension page is in the table of addresses");
});
