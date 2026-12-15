// #659 dashboard speed, values 1, 2, 3, 5, 6 (docs/specs/dashboard-speed.md): one state per change, never stale after a write,
// every read through it, estimates in one pass. Counts calls through seams; no wall-clock assertion.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { calls, walked, drawn, reset, serveCounting, watchReads, small, big, until, stream } = require("./helpers/dashboard-speed");
const { ask, json, move, lib } = require("./helpers/dashboard-live");

const files = (dir) => ["stories.json", "facts.jsonl"].map((name) => path.join(dir, name));

test("two requests with no change read the state once", async (t) => {
  const where = small(t);
  const dashboard = await serveCounting(t, where.main);
  reset();
  assert.equal((await ask(dashboard, "/old")).status, 200);
  assert.equal((await ask(dashboard, "/old")).status, 200);
  assert.equal(calls.readState, 1);
});

test("a part fetch, a story page and a version read share the page's state", async (t) => {
  const where = small(t);
  const dashboard = await serveCounting(t, where.main);
  reset();
  await ask(dashboard, "/old");
  for (const route of ["/api/part/head", "/api/part/col-inbox", "/story/1", "/api/version", "/todo"]) assert.equal((await ask(dashboard, route)).status, 200, route);
  assert.equal(calls.readState, 1);
});

test("a changed facts.jsonl (size) rebuilds the state once", async (t) => {
  const where = small(t);
  const dashboard = await serveCounting(t, where.main, { rebuildGapMs: 0 }); // the 5 s gap: dashboard-speed-gap.test.js
  await ask(dashboard, "/old");
  reset();
  const fact = { ts: new Date().toISOString(), story: `${where.store.clone()}-1`, kind: "agent-started", by: "claude", data: { role: "builder" } };
  fs.appendFileSync(where.store.factsFile, `${JSON.stringify(fact)}\n`);
  await ask(dashboard, "/old");
  await ask(dashboard, "/old");
  assert.equal(calls.readState, 1);
});

test("a changed modified time alone (same size) rebuilds the state", async (t) => {
  const where = small(t);
  const dashboard = await serveCounting(t, where.main, { rebuildGapMs: 0 });
  await ask(dashboard, "/old");
  reset();
  await ask(dashboard, "/old");
  assert.equal(calls.readState, 0, "unchanged state is served from the cache");
  const later = new Date(Date.now() + 60000);
  fs.utimesSync(where.store.factsFile, later, later);
  await ask(dashboard, "/old");
  assert.equal(calls.readState, 1);
});

test("a changed checks folder listing rebuilds the state", async (t) => {
  const where = small(t);
  const dashboard = await serveCounting(t, where.main, { rebuildGapMs: 0 });
  await ask(dashboard, "/old");
  reset();
  await ask(dashboard, "/old");
  assert.equal(calls.readState, 0, "unchanged state is served from the cache");
  fs.writeFileSync(path.join(where.store.dir, "checks", "3000-more.json"), JSON.stringify({ at: new Date().toISOString(), lanes: [{ name: "unit", status: "green", seconds: 1 }] }));
  await ask(dashboard, "/old");
  assert.equal(calls.readState, 1);
});

test("a POST move drops the cache: the next read, in the same file-time tick, shows the move", async (t) => {
  const where = small(t);
  const dashboard = await serveCounting(t, where.main);
  await ask(dashboard, "/old");
  await ask(dashboard, "/old");
  reset();
  await ask(dashboard, "/api/part/col-inbox");
  assert.equal(calls.readState, 0, "unchanged state is served from the cache");
  const before = files(where.store.dir).map((file) => fs.statSync(file));
  const first = where.store.read().items.find((one) => one.id === 1);
  const moved = json(await move(dashboard, 1, { stage: "inbox", expect: first.updatedAt }));
  assert.equal(moved.status, 200);
  files(where.store.dir).forEach((file, at) => fs.utimesSync(file, before[at].atime, before[at].mtime)); // the same tick as before the move
  reset();
  const inbox = await ask(dashboard, "/api/part/col-inbox");
  assert.match(inbox.body, /data-story="1"/);
  assert.equal(calls.readState, 1, "the read after a POST rebuilt once");
});

test("/api/version on an unchanged state rebuilds nothing and draws no card", async (t) => {
  const where = small(t);
  const dashboard = await serveCounting(t, where.main);
  await ask(dashboard, "/old");
  reset();
  for (let n = 0; n < 3; n++) assert.match(json(await ask(dashboard, "/api/version")).version, /^[0-9a-f]{64}$/);
  assert.equal(calls.readState, 0);
  assert.equal(drawn(), 0);
});

test("the timer's ticks on an unchanged state rebuild nothing, draw no card and read no story file", async (t) => {
  const where = small(t);
  const dashboard = await serveCounting(t, where.main);
  const events = await stream(t, dashboard);
  await events.waitFor((one) => one.events.some((e) => e.event === "hello"));
  await ask(dashboard, "/old");
  const reads = watchReads(t);
  reset();
  const from = events.pings;
  await until(() => events.pings >= from + 3); // a ping is written at the end of a tick
  assert.deepEqual({ read: calls.readState, drawn: drawn(), files: reads.n }, { read: 0, drawn: 0, files: 0 });
  assert.equal(events.events.filter((one) => one.event === "changed").length, 0);
});

test("a change during the timer is still announced once, with the new version", async (t) => {
  const where = small(t);
  const dashboard = await serveCounting(t, where.main);
  const events = await stream(t, dashboard);
  await events.waitFor((one) => one.events.some((e) => e.event === "hello"));
  const first = where.store.read().items.find((one) => one.id === 1);
  assert.equal(json(await move(dashboard, 1, { stage: "inbox", expect: first.updatedAt })).status, 200);
  await events.waitFor((one) => one.events.some((e) => e.event === "changed"));
  const changed = events.events.find((e) => e.event === "changed").data;
  assert.ok(changed.parts.includes("col-inbox") && changed.version);
});

test("72 part fetches (12 parts, 6 rounds) of one state draw the board once", async (t) => {
  const where = small(t);
  const dashboard = await serveCounting(t, where.main);
  const names = ["head", "filters", "board-cols", "col-inbox", "done", "inflight", "after-merge", "nav-counts", "top-live", "top-needs", "first-use", "head-bare"];
  const ids = Array.from({ length: 6 }, () => names).flat();
  assert.equal(ids.length, 72);
  reset();
  for (const id of ids) assert.equal((await ask(dashboard, `/api/part/${id}`)).status, 200, id);
  assert.equal(calls.readState, 1);
  assert.equal(calls.boardParts, 1);
});

test("a second request for / on the 500-story fixture calls readState no more", async (t) => {
  const where = big(t);
  assert.equal(where.items.length, 500);
  const dashboard = await serveCounting(t, where.main);
  reset();
  await ask(dashboard, "/old");
  const once = calls.readState;
  await ask(dashboard, "/old");
  assert.equal(once, 1);
  assert.equal(calls.readState, 1);
});

test("estimates on the 500-story page walk the facts a bounded number of times, not once per card", async (t) => {
  const where = big(t);
  const dashboard = await serveCounting(t, where.main);
  reset();
  await ask(dashboard, "/old");
  assert.ok(where.building.length > 100);
  assert.ok(calls.factsWalked < 100, `the facts were walked ${calls.factsWalked} times for ${where.building.length} cards`);
});

test("storyEstimate's work on the facts does not grow with the number of stories, and its answer is unchanged", async (t) => {
  const where = big(t);
  const { storyEstimate } = lib("story", "estimates.js");
  const facts = lib("story", "facts.js").readFacts(where.store.factsFile).facts;
  const clone = where.store.clone();
  const items = where.store.read().items;
  const run = (list) => {
    const count = { n: 0 };
    const seen = walked(facts, count, "n");
    const out = list.map((item) => storyEstimate(item, { facts: seen, clone, kindOf: (id) => items.find((one) => one.id === id)?.kind || null }));
    return { count: count.n, out };
  };
  const few = run(items.slice(0, 50));
  const all = run(items);
  assert.equal(items.length, 500);
  assert.equal(all.count, few.count, "500 stories walk the facts as often as 50");
  assert.deepEqual(all.out.slice(0, 50), few.out);
  assert.ok(all.out.every((one) => one.phases.length === 7 && one.total >= 0));
});

test("a row appended to runs.jsonl rebuilds the state (the Runs and Checks pages draw it)", async (t) => {
  const where = small(t);
  const dashboard = await serveCounting(t, where.main, { rebuildGapMs: 0 });
  await ask(dashboard, "/old");
  reset();
  await ask(dashboard, "/old");
  assert.equal(calls.readState, 0);
  fs.appendFileSync(path.join(where.store.dir, "runs.jsonl"), `${JSON.stringify({ kind: "agent", at: new Date().toISOString(), role: "builder", story: 1 })}\n`);
  await ask(dashboard, "/old");
  assert.equal(calls.readState, 1);
});

test("a checks/<id>.stop request file rebuilds the state (the band shows Stopping)", async (t) => {
  const where = small(t);
  const dashboard = await serveCounting(t, where.main, { rebuildGapMs: 0 });
  await ask(dashboard, "/old");
  reset();
  await ask(dashboard, "/old");
  assert.equal(calls.readState, 0);
  fs.writeFileSync(path.join(where.store.dir, "checks", "1000-run.stop"), "");
  await ask(dashboard, "/old");
  assert.equal(calls.readState, 1);
});
