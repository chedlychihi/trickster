// #651 (docs/specs/ci-route-reuse.md values 10 and 11, local greens only), part 3 (#708): see lane-reuse.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { seed, count, put, read, command } = require("../helpers/lanes");
const { three, commit, green, counts, laneOf } = require("../helpers/lane-reuse");
const { gating } = require("../helpers/merge-gate");
const { secured } = require("../helpers/secured"); // #677: a risky path is strict, it needs a security APPROVED


test("a version-only commit reuses every lane and still runs local-check; a scripts edit or a lock file reruns them", { timeout: 240000 }, (t) => {
  const localCheck = `${command("lane.js")} L`;
  const pkg = (version, scripts) => JSON.stringify({ version, ...(scripts && { scripts }) });
  const p = three(t, { extra: { prGate: { localCheck } }, base: { "package.json": pkg("1.0.0"), "L/input.txt": "one" } });
  seed(p, [...p.config.lanes.map((lane) => lane.command), localCheck]);
  commit(p, { "package.json": pkg("1.0.1") });
  green(p);
  assert.deepEqual(counts(p), [1, 1, 1]);
  commit(p, { "package.json": pkg("1.0.2") });
  green(p);
  assert.deepEqual(counts(p), [1, 1, 1], "only the version changed");
  assert.equal(count(p, "L"), 2, "local-check has no files: it runs on the new tree");
  commit(p, { "package.json": pkg("1.0.3", { x: "y" }) });
  green(p);
  assert.deepEqual(counts(p), [2, 2, 2], "a scripts edit");
  commit(p, { "package-lock.json": "{}" });
  green(p);
  assert.deepEqual(counts(p), [3, 3, 3], "a lock file");
});

test("laneKey changes with every part of the lane entry, env.pass, its files and a non-string version only", { timeout: 240000 }, (t) => {
  const p = three(t, { base: { "package.json": '{"version":"1.0.0"}', "A/.env.test": "KEY=1" } });
  const { laneKey } = require("../../scripts/ship/status");
  const lane = laneOf("A");
  const key = (entry = lane, pass = []) => laneKey(entry, p.wt, { pass });
  const first = key();
  for (const part of [{ command: "node other.js" }, { files: ["A/**", "B/**"] }, { testGlob: "A/*.test.js" }, { failCount: "x" },
    { timeoutMinutes: 3 }, { cache: true }, { lock: false }, { args: ["x"] }, { input: "x" }, { unknownKey: 1 }])
    assert.notEqual(key({ ...lane, ...part }), first, Object.keys(part)[0]);
  assert.notEqual(key(lane, ["X"]), first, "env.pass");
  put(p.wt, "outside.txt", "x");
  put(p.wt, "package.json", '{"version":"1.0.1"}');
  assert.equal(key(), first, "a file of no lane and the version string do not count");
  put(p.wt, "package.json", '{"version":2}');
  assert.notEqual(key(), first, "a non-string version is hashed as it is");
  put(p.wt, "package.json", '{"version":"1.0.0"}');
  put(p.wt, "A/input.txt", "other");
  assert.notEqual(key(), first, "the lane's file content");
  const before = key();
  commit(p, { "A/.env.test": "KEY=2" });
  assert.notEqual(key(), before, "a changed tracked .env file");
});

test("merge gate: after a red lane the next gate runs only that lane", { timeout: 240000 }, (t) => {
  const p = gating(t);
  p.commit("A/input.txt", "two");
  p.commit("B/input.txt", "BROKEN");
  p.publish();
  assert.equal(p.merge().status, 1);
  assert.deepEqual(p.ran(), ["A", "B"]);
  p.commit("B/input.txt", "fixed");
  p.publish();
  const run = p.merge();
  assert.equal(run.status, 0, p.say(run));
  assert.deepEqual(p.ran(), ["A", "B", "B"]);
});

test("merge gate: a changed lane entry in the head's config selects that lane, run with the base's command", { timeout: 240000 }, (t) => {
  const p = gating(t);
  const config = read(path.join(p.wt, "trickster.config.json"));
  config.lanes.find((lane) => lane.name === "A").command += " head-only";
  p.commit("trickster.config.json", `${JSON.stringify(config, null, 2)}\n`);
  secured(p, { sha: p.publish() });
  const run = p.merge();
  assert.equal(run.status, 0, p.say(run));
  assert.deepEqual(p.ran(), ["A"], "not the fallback lane B");
  assert.doesNotMatch(run.stdout, /head-only/);
});
