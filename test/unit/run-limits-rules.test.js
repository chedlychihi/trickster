// #1260 part B (docs/specs/pc-stays-usable.md, Test plan "Rules"): whose run it is, which run ends, which processes are a
// run's and may be ended, and the setting. The interfaces: test/helpers/pc-usable.js. The place for each setting (part A)
// is in test/unit/check-github.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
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

test("the first reading comes after 10 s, then every 5 s; the seam only shortens, never under 200 ms", T, () => {
  const { timesOf } = watch();
  const at = (TRICKSTER_RUN_READ_MS) => timesOf({ TRICKSTER_RUN_READ_MS });
  assert.deepEqual(timesOf({}), { first: 10000, every: 5000 });
  assert.deepEqual(at("500"), { first: 500, every: 500 });
  assert.deepEqual(at("7000"), { first: 7000, every: 5000 });
  assert.deepEqual(at("60000"), { first: 10000, every: 5000 });
  assert.deepEqual(at("1"), { first: 200, every: 200 });
});

test("a reading that fails is said once, ends nothing, and the watch goes on", T, async (t) => {
  const { startWatch } = watch();
  const table = [{ pid: 10, parent: 1, start: "100" }];
  const said = [], seen = [];
  let reads = 0;
  const running = startWatch({ times: { first: 10, every: 10 }, warn: (line) => said.push(line), onTable: (rows) => seen.push(rows),
    read: async () => { reads += 1; if (reads <= 3) throw new Error("no reading é"); return table; } });
  t.after(() => running.stop());
  const end = Date.now() + 30000;
  while (!seen.length && Date.now() < end) await new Promise((resolve) => setTimeout(resolve, 10));
  running.stop();
  assert.ok(reads >= 4, `the watch goes on after a failed reading: ${reads} readings`);
  assert.deepEqual(seen[0], table, "only a reading that worked is judged");
  assert.equal(said.length, 1, said.join("\n"));
});

test("a listed id that was missing at a reading brings no new child later: another program had it", T, () => {
  const { track } = watch();
  const root = { pid: 10, parent: 1, start: "100" };
  const first = track([{ pid: 10, start: "100" }], [root, { pid: 11, parent: 10, start: "110" }]);
  const gone = track(first, [root]); // 11 ended
  const later = track(gone, [root, { pid: 50, parent: 11, start: "900" }]); // 11 was reused, that program ended, its child lives
  assert.deepEqual(later.map((one) => one.pid).sort(), [10, 11]);
});

/** A watch over a made-up table: a real sleeping process stands under a made-up lane child of this process */
function watching(t, { plan = {}, read }) {
  const other = require("node:child_process").spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"], { stdio: "ignore", windowsHide: true, cwd: require("node:os").tmpdir() });
  t.after(() => other.kill());
  const table = [{ pid: 999999999, parent: process.pid, start: "100", bytes: 50, test: null }, { pid: other.pid, parent: 999999999, start: "110", bytes: 50, test: null }];
  const seen = { said: [], ended: 0, reads: 0 };
  const run = watch().watchRun({ name: "test/a.test.js", limit: 1e15, agent: false, times: { first: 10, every: 50 }, ...plan },
    { pid: 999999999, root: process.cwd(), minutes: 1, onMemory: () => { seen.ended += 1; }, say: (line) => seen.said.push(line),
      source: { read: () => { seen.reads += 1; return read(table, seen.reads); }, close() {} } });
  t.after(() => run.close());
  return { run, seen, other };
}
const poll = async (done) => {
  const end = Date.now() + 30000;
  while (!done() && Date.now() < end) await new Promise((resolve) => setTimeout(resolve, 20));
  assert.ok(done(), "not in time");
};
const folderOf = (t) => {
  const folder = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "run watch é "));
  t.after(() => { try { fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5 }); } catch { /* a scanner holds it: the system's temp */ } });
  return folder;
};

test("without a fresh reading only the tree is ended, and it says so", T, async (t) => {
  const { run, seen, other } = watching(t, { read: (table, n) => (n === 1 ? Promise.resolve(table) : new Promise(() => {})) });
  await poll(() => seen.reads >= 2);
  let tree = 0;
  assert.deepEqual(await run.end(() => { tree += 1; return []; }), []);
  assert.equal(tree, 1, "the tree is ended");
  assert.equal(other.exitCode ?? other.signalCode, null, "what an old reading listed lives");
  assert.match(seen.said.join("\n"), /no fresh reading/);
});

test("a busy lock at a later reading keeps the mark: the stop line still stands", T, async (t) => {
  const folder = folderOf(t);
  const { run, seen } = watching(t, { plan: { agent: true, limit: 1, folder }, read: (table) => Promise.resolve(table) });
  await poll(() => seen.ended >= 1);
  const release = require("../../scripts/lib/coordinator").acquireCoordinator(path.join(folder, "test-runs.lock"));
  t.after(release);
  const at = seen.reads;
  await poll(() => seen.reads >= at + 3);
  assert.match(run.stopped("memory"), /stopped: test\/a\.test\.js grew to/);
});

test("the mark of a dead worker that had this process id is not this run's", T, async (t) => {
  const folder = folderOf(t);
  fs.writeFileSync(path.join(folder, `test-run-${process.pid}.json`), JSON.stringify({ pid: process.pid, start: "1", bytes: 1, limit: 1, at: Date.now(), marked: { runs: 1, bytes: 1, limit: 1 } }));
  const { seen } = watching(t, { plan: { agent: true, folder }, read: (table) => Promise.resolve(table) });
  await poll(() => seen.reads >= 3);
  assert.equal(seen.ended, 0);
});

test("Windows refused its process list once: the reason is said, the next reading asks a new reader (#1352)", T, async (t) => {
  let starts = 0;
  const answers = ["FAIL Quota violation", "7 1 4096 100 \\nEND"]; // the first reader refuses for good, the second lists
  const fake = () => {
    const child = require("node:child_process").spawn(process.execPath, ["-e", `process.stdin.on("data", () => console.log("${answers[Math.min(starts++, 1)]}"))`], { stdio: ["pipe", "pipe", "ignore"], windowsHide: true, cwd: require("node:os").tmpdir() });
    t.after(() => child.kill());
    return child;
  };
  const reader = require("../../scripts/lanes/run-read").windowsReader(fake);
  t.after(() => reader.close());
  await assert.rejects(reader.read(), /Windows did not list its processes: Quota violation/);
  assert.deepEqual((await reader.read()).map((one) => [one.pid, one.bytes]), [[7, 4096]]);
  await reader.read();
  assert.equal(starts, 2, "a reader that answers is kept");
});
