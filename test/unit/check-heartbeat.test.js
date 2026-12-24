// #1274 part C (docs/specs/moving-project.md value 8, Test plan "Journey heartbeat"): a long group says how long it
// runs, after 2 minutes and then every 5. The clock is node's mock timers, over the record the check already keeps.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { project } = require("../helpers/project");
const { loadConfig } = require("../../scripts/lib/config");
const { checkRecord } = require("../../scripts/lanes/check-record");

/** A record of one running lane "release" under a mocked clock: { run, pass(minutes), said() } */
function running(t) {
  const p = project(t);
  const ctx = { root: p.wt, config: loadConfig(p.wt), state: path.join(p.main, ".trickster"), branch: "feature/x" };
  const lines = [];
  for (const name of ["log", "error"]) t.mock.method(console, name, (...args) => { lines.push(args.join(" ")); });
  // the clock is mocked before the record exists, so every timer it starts is a mocked one
  t.mock.timers.enable({ apis: ["setInterval", "setTimeout", "Date"], now: Date.now() });
  const run = checkRecord(ctx, { lanes: [{ name: "release" }] });
  let closed = false;
  const close = () => { if (!closed) { closed = true; run.close(); } };
  t.after(close);
  run.start(0);
  return { run, close,
    pass(minutes) { for (let half = 0; half < minutes * 2; half += 1) t.mock.timers.tick(30000); },
    said: () => lines.filter((line) => line.startsWith("release: ")) };
}

test("a line after 2 minutes, then every 5, and none after the group ends", { timeout: 60000 }, (t) => {
  const p = running(t);
  p.run.tail(0, ["seed 41 of 200"]);
  p.pass(1);
  assert.deepEqual(p.said(), []);
  p.pass(1);
  assert.deepEqual(p.said(), ['release: 2 min, last: "seed 41 of 200"'], "no green full run yet: no usual time");
  p.pass(5);
  assert.equal(p.said().length, 2);
  assert.match(p.said()[1], /^release: 7 min/);
  p.run.end(0, { name: "release", status: "green", seconds: 420 });
  p.pass(10);
  assert.equal(p.said().length, 2);
});

test("the last line is scrubbed of secrets and control characters and cut at 120", { timeout: 60000 }, (t) => {
  const key = "made-up-key-0123456789";
  process.env.SAMPLE_API_KEY = key;
  t.after(() => { delete process.env.SAMPLE_API_KEY; });
  const p = running(t);
  p.run.tail(0, [`\u001b[31mcalling with ${key}\u0007 ${"x".repeat(300)}`]);
  p.pass(2);
  assert.equal(p.said().length, 1);
  const last = /last: "(.*)"$/.exec(p.said()[0])[1];
  assert.ok(last.startsWith("calling with [redacted] xxx"), last);
  assert.equal(last.length, 120);
});

test("after a sleeping computer one line comes, not one per missed five minutes", { timeout: 60000 }, (t) => {
  const p = running(t);
  t.mock.timers.setTime(Date.now() + 8 * 3600000);
  p.pass(1);
  assert.equal(p.said().length, 1);
});
