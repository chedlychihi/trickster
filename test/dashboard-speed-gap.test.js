// #659 round 3 (docs/specs/dashboard-speed.md, value 1), the pause cut to 1 s by #843 (docs/specs/dashboard-base.md, value 1): a request inside 1 s of the last
// rebuild's start gets the kept state; the live timer does the one rebuild after; a POST still drops it. Calls are counted
// on an injected clock (`now`), nothing waits for real time.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { calls, reset, serveCounting, small, until, stream } = require("./helpers/dashboard-speed");
const { ask, move, json } = require("./helpers/dashboard-live");

const START = Date.parse("2026-12-05T10:00:00Z");
/** A dashboard on a clock the test moves; the default gap (1 s) is used: serve() passes 0 unless the option is undefined */
async function clocked(t) {
  const where = small(t);
  const clock = { at: START };
  const dashboard = await serveCounting(t, where.main, { now: () => clock.at, rebuildGapMs: undefined });
  const change = () => fs.appendFileSync(where.store.factsFile, `${JSON.stringify({ ts: new Date(clock.at).toISOString(), story: `${where.store.clone()}-1`, kind: "agent-started", by: "claude", data: { role: "builder" } })}\n`);
  return { where, clock, dashboard, change };
}

test("the first request ever builds the state", async (t) => {
  const { dashboard } = await clocked(t);
  reset();
  assert.equal((await ask(dashboard, "/old")).status, 200);
  assert.equal(calls.readState, 1);
});

test("a key change 0.5 s after the rebuild: the request is served the kept state", async (t) => {
  const { dashboard, clock, change } = await clocked(t);
  await ask(dashboard, "/old");
  reset();
  clock.at += 500;
  change();
  assert.equal((await ask(dashboard, "/old")).status, 200);
  assert.equal((await ask(dashboard, "/api/part/col-inbox")).status, 200);
  assert.equal(calls.readState, 0);
});

test("ten changes and ten requests inside 1 s rebuild nothing", async (t) => {
  const { dashboard, clock, change } = await clocked(t);
  await ask(dashboard, "/old");
  reset();
  for (let n = 0; n < 10; n++) { clock.at += 90; change(); await ask(dashboard, n % 2 ? "/old" : "/api/part/head"); }
  assert.equal(calls.readState, 0);
});

test("at 1 s the live timer rebuilds once, a request never does", async (t) => {
  const { dashboard, clock, change } = await clocked(t);
  const events = await stream(t, dashboard);
  await events.waitFor((one) => one.events.some((e) => e.event === "hello"));
  await ask(dashboard, "/old");
  reset();
  clock.at += 500;
  change();
  const from = events.pings;
  await until(() => events.pings >= from + 2);
  assert.equal(calls.readState, 0, "inside 1 s the timer keeps the state too");
  clock.at += 500;
  await until(() => calls.readState === 1);
  const again = events.pings;
  await until(() => events.pings >= again + 2);
  assert.equal(calls.readState, 1, "one rebuild for the change");
});

test("a POST drops the kept state: the next read, inside 1 s, rebuilds and shows the move", async (t) => {
  const { where, dashboard, clock } = await clocked(t);
  await ask(dashboard, "/old");
  clock.at += 500;
  const first = where.store.read().items.find((one) => one.id === 1);
  assert.equal(json(await move(dashboard, 1, { stage: "inbox", expect: first.updatedAt })).status, 200);
  reset();
  const inbox = await ask(dashboard, "/api/part/col-inbox");
  assert.match(inbox.body, /data-story="1"/);
  assert.equal(calls.readState, 1);
});

test("a kept state older than 60 s is rebuilt by a request (nobody's timer ran)", async (t) => {
  const { dashboard, clock } = await clocked(t);
  await ask(dashboard, "/old");
  reset();
  clock.at += 61000;
  await ask(dashboard, "/old");
  assert.equal(calls.readState, 1);
});
