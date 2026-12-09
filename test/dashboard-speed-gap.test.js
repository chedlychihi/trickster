// #659 round 3 (docs/specs/dashboard-speed.md, value 1, "At most one rebuild per 5 s"): a request inside 5 s of the last
// rebuild's start gets the kept state; the live timer does the one rebuild after; a POST still drops it. Calls are counted
// on an injected clock (`now`), nothing waits for real time.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { calls, reset, serveCounting, small, until, stream } = require("./helpers/dashboard-speed");
const { ask, move, json } = require("./helpers/dashboard-live");

const START = Date.parse("2026-12-05T10:00:00Z");
/** A dashboard on a clock the test moves; the 5 s gap is the default */
async function clocked(t) {
  const where = small(t);
  const clock = { at: START };
  const dashboard = await serveCounting(t, where.main, { now: () => clock.at, rebuildGapMs: 5000 });
  const change = () => fs.appendFileSync(where.store.factsFile, `${JSON.stringify({ ts: new Date(clock.at).toISOString(), story: `${where.store.clone()}-1`, kind: "agent-started", by: "claude", data: { role: "builder" } })}\n`);
  return { where, clock, dashboard, change };
}

test("the first request ever builds the state", async (t) => {
  const { dashboard } = await clocked(t);
  reset();
  assert.equal((await ask(dashboard, "/")).status, 200);
  assert.equal(calls.readState, 1);
});

test("a key change 1 s after the rebuild: the request is served the kept state", async (t) => {
  const { dashboard, clock, change } = await clocked(t);
  await ask(dashboard, "/");
  reset();
  clock.at += 1000;
  change();
  assert.equal((await ask(dashboard, "/")).status, 200);
  assert.equal((await ask(dashboard, "/api/part/col-inbox")).status, 200);
  assert.equal(calls.readState, 0);
});

test("ten changes and ten requests inside 5 s rebuild nothing", async (t) => {
  const { dashboard, clock, change } = await clocked(t);
  await ask(dashboard, "/");
  reset();
  for (let n = 0; n < 10; n++) { clock.at += 400; change(); await ask(dashboard, n % 2 ? "/" : "/api/part/head"); }
  assert.equal(calls.readState, 0);
});

test("at 5 s the live timer rebuilds once, a request never does", async (t) => {
  const { dashboard, clock, change } = await clocked(t);
  const events = await stream(t, dashboard);
  await events.waitFor((one) => one.events.some((e) => e.event === "hello"));
  await ask(dashboard, "/");
  reset();
  clock.at += 1000;
  change();
  const from = events.pings;
  await until(() => events.pings >= from + 2);
  assert.equal(calls.readState, 0, "inside 5 s the timer keeps the state too");
  clock.at += 4000;
  await until(() => calls.readState === 1);
  const again = events.pings;
  await until(() => events.pings >= again + 2);
  assert.equal(calls.readState, 1, "one rebuild for the change");
});

test("a POST drops the kept state: the next read, inside 5 s, rebuilds and shows the move", async (t) => {
  const { where, dashboard, clock } = await clocked(t);
  await ask(dashboard, "/");
  clock.at += 1000;
  const first = where.store.read().items.find((one) => one.id === 1);
  assert.equal(json(await move(dashboard, 1, { stage: "inbox", expect: first.updatedAt })).status, 200);
  reset();
  const inbox = await ask(dashboard, "/api/part/col-inbox");
  assert.match(inbox.body, /data-story="1"/);
  assert.equal(calls.readState, 1);
});

test("a kept state older than 60 s is rebuilt by a request (nobody's timer ran)", async (t) => {
  const { dashboard, clock } = await clocked(t);
  await ask(dashboard, "/");
  reset();
  clock.at += 61000;
  await ask(dashboard, "/");
  assert.equal(calls.readState, 1);
});
