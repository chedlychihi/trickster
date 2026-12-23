// #1260 part B (docs/specs/pc-stays-usable.md, Test plan "Rules"): whose run it is, which run ends, which processes are a
// run's and may be ended, and the setting. The interfaces: test/helpers/pc-usable.js. The place for each setting (part A)
// is in test/unit/check-github.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const { minimalConfig } = require("../helpers/project");

const T = { timeout: 120000 };
const watch = () => require("../../scripts/lanes/run-watch");
const TTY = { stdin: true, stdout: true };

test("an agent's run: TRICKSTER_AGENT, or CLAUDECODE without a terminal on stdin or stdout; everything else is the user's", T, () => {
  const { isAgentRun } = watch();
  assert.equal(isAgentRun({ TRICKSTER_AGENT: "codex" }, TTY), true);
  assert.equal(isAgentRun({ CLAUDECODE: "1" }, { stdin: false, stdout: true }), true);
  assert.equal(isAgentRun({ CLAUDECODE: "1" }, { stdin: true, stdout: false }), true);
  assert.equal(isAgentRun({ CLAUDECODE: "1" }, TTY), false);
  assert.equal(isAgentRun({}, { stdin: false, stdout: false }), false);
});

test("over the lowest limit of the live runs the biggest ends, one at a time", T, () => {
  const { toEnd } = watch();
  const rows = (...sizes) => sizes.map(([id, bytes, limit, marked]) => ({ id, bytes, limit, ...(marked ? { marked } : {}) }));
  assert.equal(toEnd(rows(["a", 30, 100], ["b", 60, 100])), null, "together under the limit");
  assert.equal(toEnd(rows(["a", 30, 100], ["b", 60, 80], ["c", 10, 100])).id, "b", "over 80, the lowest: the biggest");
  assert.equal(toEnd(rows(["a", 30, 40], ["b", 20, 60])).id, "a", "limits 40 and 60: 40 counts");
  assert.equal(toEnd(rows(["a", 90, 100], ["b", 60, 100, true])), null, "no second run while a marked one lives");
});

test("a process is the run's by its parent; it stays on the list when the parent is gone", T, () => {
  const { track } = watch();
  const root = { pid: 10, parent: 1, start: "100" };
  const first = track([{ pid: 10, start: "100" }], [root, { pid: 11, parent: 10, start: "110" }, { pid: 99, parent: 1, start: "90" }]);
  assert.deepEqual(first.map((one) => one.pid).sort(), [10, 11]);
  const later = track(first, [root, { pid: 12, parent: 11, start: "120" }]); // 11 is gone, its child lives
  assert.deepEqual(later.map((one) => one.pid).sort(), [10, 11, 12]);
  const reused = track(later, [root, { pid: 11, parent: 1, start: "500" }, { pid: 13, parent: 11, start: "510" }]);
  assert.ok(!reused.some((one) => one.pid === 13), "the child of a reused id is not the run's");
});

test("a reused id is never ended", T, () => {
  const { stillOurs } = watch();
  const list = [{ pid: 10, start: "100" }, { pid: 11, start: "110" }, { pid: 12, start: "120" }];
  assert.deepEqual(stillOurs(list, [{ pid: 10, parent: 1, start: "100" }, { pid: 11, parent: 1, start: "900000000000" }]), [10]);
});

test("maxMemory is a percent per profile, 40 as shipped", T, () => {
  const { validateConfig, withDefaults, FORMAT } = require("../../scripts/lib/config");
  const { PIN } = require("../helpers/project");
  const raw = (maxMemory) => ({ ...JSON.parse(minimalConfig()), version: FORMAT, trickster: PIN, work: { profiles: { normal: { maxMemory } } } });
  assert.equal(withDefaults({ version: FORMAT, trickster: PIN }).work.profiles.normal.maxMemory, 40);
  for (const good of [1, 40, 100]) assert.deepEqual(validateConfig(raw(good)), [], String(good));
  for (const bad of [0, 101, "40"]) assert.ok(validateConfig(raw(bad)).some((line) => line.startsWith("work.profiles.normal.maxMemory: ")), String(bad));
});
