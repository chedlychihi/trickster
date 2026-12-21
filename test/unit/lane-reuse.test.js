// #651 (docs/specs/ci-route-reuse.md values 10 and 11, local greens only): a green lane stays reused, after a red check
// too, until its own entry or content changes. Every refusal below also shows an untouched lane being reused, so it
// pins what must never be reused. Lanes are cache: false: only the clone's saved greens (checks.json) can skip them.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { seed, count, put, read, hashOf } = require("../helpers/lanes");
const { redOnB, fixB, setConfig, red, green, counts, laneOf } = require("../helpers/lane-reuse");
const { keys } = require("../../scripts/lanes/approval");

const T = { timeout: 240000 };

test("after a red check only the failed lane runs again; the red run keeps its green lanes", T, (t) => {
  const p = redOnB(t);
  const again = red(p);
  assert.deepEqual(counts(p), [1, 2, 1], "same commit: only the red lane runs, and it stays red");
  assert.doesNotMatch(again, /Reused green check/, "a red run certifies no commit");
  fixB(p);
  const out = green(p);
  assert.deepEqual(counts(p), [1, 3, 1]);
  assert.match(out, /reused green A, C of [0-9a-f]{7,}; running B/);
  const rows = fs.readdirSync(path.join(p.state, "checks")).filter((file) => file.endsWith(".json")).sort()
    .map((file) => read(path.join(p.state, "checks", file)).lanes).at(-1);
  const a = rows.find((row) => row.name === "A");
  assert.equal(a.status, "skipped");
  assert.match(a.reason, /^reused green of [0-9a-f]{7,}/);
  assert.match(green(p), /Reused green check of/, "the new commit is saved with every lane, reused and run");
});

test("never reuses a lane whose files changed", T, (t) => {
  const p = redOnB(t);
  fixB(p, { "A/input.txt": "changed again" });
  green(p);
  assert.deepEqual(counts(p), [2, 2, 1], "A changed, C did not");
});

test("never reuses a lane whose command or entry changed; a changed command needs approval; env.pass reruns all", T, (t) => {
  const p = redOnB(t);
  fixB(p);
  setConfig(p, (config) => { config.lanes[0].command += " again"; });
  assert.match(red(p), /unapproved/i);
  assert.deepEqual(counts(p), [1, 1, 1], "nothing runs or borrows a green before approval");
  p.config = read(path.join(p.wt, "trickster.config.json"));
  seed(p);
  green(p);
  assert.deepEqual(counts(p), [2, 2, 2], "new command of A runs; a config edit is in every lane key (#737), so B and C run too");
  setConfig(p, (config) => { config.lanes[0].timeoutMinutes = 7; });
  green(p);
  assert.deepEqual(counts(p), [3, 3, 3], "a timeoutMinutes-only change of A reruns every lane: the config is in every key");
  setConfig(p, (config) => { config.env = { pass: ["LANE_REUSE_X"] }; });
  put(p.trust, "approvals.json", JSON.stringify(Object.fromEntries(
    p.config.lanes.flatMap((lane) => [[hashOf(lane.command), true], [keys(lane.command, ["LANE_REUSE_X"])[0], true]]))));
  green(p);
  assert.deepEqual(counts(p), [4, 4, 4], "another env.pass reuses nothing");
});

test("a new lane in the config runs; the config edit is in every lane key (#737), so the green lanes run again", T, (t) => {
  const p = redOnB(t);
  fixB(p, { "D/input.txt": "new" });
  setConfig(p, (config) => { config.lanes.push(laneOf("D")); });
  p.config = read(path.join(p.wt, "trickster.config.json"));
  seed(p);
  green(p);
  assert.deepEqual([...counts(p), count(p, "D")], [2, 2, 2, 1]);
});

