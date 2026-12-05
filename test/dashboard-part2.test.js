// Dashboard part 2 (docs/specs/dashboard.md, "Spec values", Part 2, story #70), server side: the event stream and
// the parts. Undo and the client script: dashboard-part2-undo.test.js, dashboard-part2-client.test.js. Every server
// starts on port 0 in a temp project and is stopped by its test.
const test = require("node:test");
const assert = require("node:assert/strict");
const { legacyMove } = require("./helpers/stage-moves");
const { fixture, withExtensions, serve, ask, stream, partOf, lib, sleep, until, clock } = require("./helpers/dashboard-live");

const { byAttr, text } = require("./helpers/board3");

const changes = (reader) => reader.events.filter((one) => one.event === "changed");
const edit = (where, id, fields, by = "you") => assert.equal(where.store.change((list) => lib("story", "stories.js").setStory(list, String(id), fields, { by })).status, 200);

// ---------- Events

test("events: hello first with version and boot, matching the page's body; a ping comes", async (t) => {
  const where = fixture(t);
  const dashboard = await serve(t, where.main);
  const reader = await stream(t, dashboard);
  assert.equal(reader.status, 200);
  assert.match(reader.type, /^text\/event-stream/);
  await reader.waitFor((one) => one.events.length >= 1);
  assert.equal(reader.events[0].event, "hello");
  const { version, boot } = reader.events[0].data;
  assert.ok(version && boot, "hello carries version and boot");
  const page = (await ask(dashboard, "/")).body;
  assert.match(page, new RegExp(`<body[^>]*data-version="${version.replace(/[|.]/g, "\\$&")}"`));
  assert.match(page, new RegExp(`<body[^>]*data-boot="${boot}"`));
  assert.match(page, /<script src="\/assets\/live\.js"><\/script>/);
  assert.equal((await ask(dashboard, "/assets/live.js")).status, 200);
  await reader.waitFor((one) => one.pings >= 1);
});

test("events: a move names both columns and the head in one changed; a title edit names its card only", async (t) => {
  const where = fixture(t);
  const dashboard = await serve(t, where.main);
  const reader = await stream(t, dashboard);
  await reader.waitFor((one) => one.events.length >= 1);
  legacyMove(where.store, 1, "building", { branch: "feature/a-1-cart" });
  await reader.waitFor((one) => changes(one).length >= 1);
  const seen = dashboard.ticks.n;
  await until(() => dashboard.ticks.n >= seen + 5); // five more ticks and still one changed
  assert.equal(changes(reader).length, 1, "one changed for one move");
  assert.ok(changes(reader)[0].data.version);
  for (const part of ["col-todo", "col-building", "head"]) assert.ok(changes(reader)[0].data.parts.includes(part), part);
  edit(where, 1, { title: "Cart total, renamed" });
  await reader.waitFor((one) => changes(one).length >= 2);
  assert.deepEqual(changes(reader)[1].data.parts, ["card-1"]);
});

test("events: an add and a removal name their columns", async (t) => {
  const where = fixture(t);
  const { addStory, removeStory } = lib("story", "stories.js");
  const dashboard = await serve(t, where.main);
  const reader = await stream(t, dashboard);
  await reader.waitFor((one) => one.events.length >= 1);
  where.store.change((list) => addStory(list, { text: "A new idea", stage: "inbox" }, { by: "you" }));
  await reader.waitFor((one) => changes(one).length >= 1);
  assert.ok(changes(reader)[0].data.parts.includes("col-inbox"));
  where.store.change((list) => removeStory(list, "1"));
  await reader.waitFor((one) => changes(one).length >= 2);
  assert.ok(changes(reader)[1].data.parts.includes("col-todo"));
});

test("events: closing the client leaves no stream and no timer; HEAD does not subscribe; a foreign Host or Origin is 403", async (t) => {
  const where = fixture(t);
  const dashboard = await serve(t, where.main);
  const reader = await stream(t, dashboard);
  await reader.waitFor((one) => one.events.length >= 1);
  assert.equal(dashboard.streams(), 1);
  const during = dashboard.ticks.n;
  await until(() => dashboard.ticks.n > during);
  assert.ok(dashboard.ticks.n > during, "the timer draws while a stream is open");
  const head = await ask(dashboard, "/api/events", { method: "HEAD" });
  assert.equal(head.status, 200);
  assert.equal(dashboard.streams(), 1, "HEAD did not subscribe");
  const later = await clock(t, where.main);
  reader.close();
  for (let waited = 0; dashboard.streams() !== 0 && waited < 2000; waited += 10) await sleep(10);
  assert.equal(dashboard.streams(), 0);
  const stopped = dashboard.ticks.n;
  await later(); // a second dashboard's ticks stand for the time passing
  assert.equal(dashboard.ticks.n, stopped, "no timer once the last stream closed");
  const port = dashboard.address().port;
  assert.equal((await stream(t, dashboard, { host: "evil.example" })).status, 403);
  assert.equal((await stream(t, dashboard, { origin: "http://evil.example" })).status, 403);
  assert.equal((await stream(t, dashboard, { origin: `http://127.0.0.1:${port}` })).status, 200);
});

test("events: the 21st stream is 503", async (t) => {
  const where = fixture(t);
  const dashboard = await serve(t, where.main);
  const open = [];
  for (let one = 0; one < 20; one += 1) open.push(await stream(t, dashboard));
  assert.ok(open.every((reader) => reader.status === 200), "20 streams open");
  assert.equal(dashboard.streams(), 20);
  assert.equal((await stream(t, dashboard)).status, 503);
});

// ---------- Parts

// Rewritten for part 3 (dashboard-part3.md, "Layout"): the By-main-story Board draws the part `lanes`; the part 2 columns
// `col-<stage>` are the Flat view's (`?group=off`), and a part answers with the page's query
// rewritten for #342 (docs/specs/board-redesign.md): the Needs you strip is the header's needs-you popover (top-needs),
// Running now is the In flight band (inflight); Flat is the default, By main story (colheads, lanes) is ?group=main
const IDS = ["head", "inflight", "inbox", "board-cols", "first-use", "done", "after-merge", "nav-counts", "top-live", "top-needs"];
const GROUPED = ["colheads", "lanes"];
const FLAT = ["card-1", "card-3", "col-todo", "col-building"];

test("parts: each id answers the same outerHTML as that element of the full page", async (t) => {
  const where = fixture(t, { extra: withExtensions });
  const dashboard = await serve(t, where.main);
  const board = (await ask(dashboard, "/")).body;
  for (const id of IDS) {
    const answer = await ask(dashboard, `/api/part/${id}`);
    assert.equal(answer.status, 200, id);
    assert.ok(partOf(board, id), `the Board has data-part="${id}"`);
    if (id === "inbox" || id === "done") assert.match(partOf(board, id), /^<div data-part="[a-z]+" data-lazy=/, `${id}: the page holds the counts, the part the rows (#659)`);
    else assert.equal(answer.body, partOf(board, id), id);
  }
  const grouped = (await ask(dashboard, "/?group=main")).body;
  for (const id of GROUPED) {
    const answer = await ask(dashboard, `/api/part/${id}?group=main`);
    assert.equal(answer.status, 200, id);
    assert.ok(partOf(grouped, id), `By main story has data-part="${id}"`);
    assert.equal(answer.body, partOf(grouped, id), id);
  }
  const flat = (await ask(dashboard, "/?group=off")).body;
  for (const id of FLAT) {
    const answer = await ask(dashboard, `/api/part/${id}?group=off`);
    assert.equal(answer.status, 200, id);
    assert.ok(partOf(flat, id), `the Flat Board has data-part="${id}"`);
    assert.equal(answer.body, partOf(flat, id), id);
  }
  const checks = await ask(dashboard, "/api/part/main?path=/checks");
  assert.equal(checks.status, 200);
  assert.equal(checks.body, partOf((await ask(dashboard, "/checks")).body, "main"));
  assert.match(checks.body, /docs/, "it is the Checks main area");
  const story = (await ask(dashboard, "/story/2")).body;
  assert.equal((await ask(dashboard, "/api/part/panel-2")).body, partOf(story, "panel-2"));
  assert.ok(partOf(story, "panel-2"));
});

test("parts: the needs-you popover (top-needs, #342) exists when empty; a hostile title stays escaped", async (t) => {
  const where = fixture(t);
  const dashboard = await serve(t, where.main);
  const full = await ask(dashboard, "/api/part/card-2");
  assert.equal(full.status, 200);
  assert.doesNotMatch(full.body, /<img src=x/);
  assert.match(full.body, /&lt;img src=x/);
  edit(where, 2, { needs: null });
  const empty = await ask(dashboard, "/api/part/top-needs");
  assert.equal(empty.status, 200);
  assert.match(empty.body, /^<div\b[^>]*\sdata-part="top-needs"/);
  assert.equal(partOf((await ask(dashboard, "/")).body, "top-needs"), empty.body);
});

test("parts: a removed story, card-0, card-1e3 and __proto__ are 404; a drawer that throws is 500 and the stream lives", async (t) => {
  const where = fixture(t, { extra: withExtensions });
  const dashboard = await serve(t, where.main);
  const reader = await stream(t, dashboard);
  await reader.waitFor((one) => one.events.length >= 1);
  assert.equal((await ask(dashboard, "/api/part/card-1")).status, 200);
  where.store.change((list) => lib("story", "stories.js").removeStory(list, "1"));
  for (const id of ["card-1", "card-0", "card-1e3", "card-", "__proto__", "constructor", "hasOwnProperty", "col-__proto__", "panel-0"]) assert.equal((await ask(dashboard, `/api/part/${id}`)).status, 404, id);
  const thrown = await ask(dashboard, "/api/part/main?path=/x/throws");
  assert.equal(thrown.status, 500);
  assert.equal((await ask(dashboard, "/api/part/head")).status, 200, "the server still answers");
  assert.equal(dashboard.streams(), 1, "the stream stays");
  edit(where, 2, { title: "Another title" });
  await reader.waitFor((one) => changes(one).some((change) => change.data.parts.includes("card-2")));
});

test("parts: the sidebar counts show Needs you, a red Checks and Codex jobs, and hide at 0", async (t) => {
  const where = fixture(t, { extra: withExtensions });
  const dashboard = await serve(t, where.main);
  const counts = (await ask(dashboard, "/api/part/nav-counts")).body;
  // #406 part 5: each nav count is a ui pill inside its data-count hook
  const pillText = (kind) => byAttr(byAttr(counts, "data-count", kind)[0] || "", "data-ui", "pill").map(text)[0];
  assert.equal(pillText("board"), "2", "two Needs-you rows (a question and a merge)");
  assert.ok(byAttr(counts, "data-count", "checks").length, "the last check has a red lane");
  assert.ok(byAttr(byAttr(counts, "data-count", "checks")[0], "data-ui", "pill").length, "the Checks count is a pill");
  assert.equal(pillText("codex"), "1", "one Codex job running");
  const bare = fixture(t, { bare: true });
  const quiet = await serve(t, bare.main);
  const none = await ask(quiet, "/api/part/nav-counts");
  assert.equal(none.status, 200);
  assert.doesNotMatch(none.body, /data-count=/, "nothing shown at 0");
});
