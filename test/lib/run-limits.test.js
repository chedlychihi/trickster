// #1260 part B (docs/specs/pc-stays-usable.md, Test plan "Journey run-limits"): the agents' test runs on this PC share one
// memory limit. Real runs of small node scripts, at most 200 MB each, with the limit lowered by the tests' seam; every
// growing script ends by itself, so nothing outlives a failed test. The interfaces: test/helpers/pc-usable.js.
const { describe, test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { MB, READ_MS, go, holding, grow, watched, put, pidsOf, until } = require("../helpers/pc-usable");
const { gitIn, minimalConfig } = require("../helpers/project");
const { pidAlive } = require("../../scripts/lib/parent-watch");

const T = { timeout: 180000 };
const q = JSON.stringify;
const ALONE = /stopped: test\/grow\.test\.js grew to [\d.]+ GB \(limit [\d.]+ GB for all test runs\); not a failing test: fix the endless test/;
const growing = (mb, holdMs) => ({ "test/grow.test.js": (p) => holding(grow(p, mb), holdMs) });
/** a run that only sleeps: its size is node's own */
const sleeping = (holdMs) => ({ "test/grow.test.js": (p) => holding(`  fs.appendFileSync(${q(p.ran)}, "run\\n");`, holdMs) });
/** `make()`'s project, with the kill of the processes it notes registered before its folder's removal */
function killedFirst(t, make, pids) {
  let p;
  t.after(() => { if (p) require("../helpers/project").killIfOurs(pids(p), p.dir); });
  p = make();
  return p;
}
const OUTLASTS = 60000; // a run ended at its first reading; Windows may refuse its process list for a while (#1352)
const lockRows = (p) => fs.readdirSync(p.locks).filter((name) => /^test-run-.+\.json$/.test(name));

// side by side: the one-minute lane timeout is the longest wait, and each project has its own locks folder
describe("run limits", { concurrency: 3 }, () => {
  test("a run that does not end within its lane's time is said to be no failing test", T, async (t) => {
    const p = watched(t, { "test/grow.test.js": (p) => holding(`  fs.appendFileSync(${q(p.pids)}, process.pid + "\\n");`, 90000) }, { lane: { timeoutMinutes: 1 } });
    const done = await p.check();
    assert.equal(done.status, 1, done.out);
    assert.match(done.out, /stopped: test\/grow\.test\.js did not end within 1 min; not a failing test: fix the endless test/);
    assert.match(done.out, /\bgrow: red timeout\b/);
  });

  test("growth outside the heap, in a grandchild whose parent ended, stops the whole run and nothing beside it", T, async (t) => {
    // middle.js starts the grower and ends after some readings; the grower grows only then
    const files = {
      "test/grow.test.js": (p) => holding(`  fs.appendFileSync(${q(p.ran)}, "run\\n");
    spawn(process.execPath, [${q(path.join(p.dir, "middle é.js"))}], { stdio: "ignore" });`, 25000),
    };
    const p = watched(t, files, { lane: { cache: true } });
    put(path.join(p.dir, "grower é.js"), `const fs = require("node:fs");
  fs.appendFileSync(${q(p.pids)}, process.pid + "\\n");
  setTimeout(() => { global.keep = Buffer.alloc(170 * ${MB}, 1); fs.writeFileSync(${q(p.grown)}, "grown"); }, 8000);
  setTimeout(() => process.exit(0), 25000);
  `);
    put(path.join(p.dir, "middle é.js"), `const fs = require("node:fs"), { spawn } = require("node:child_process");
  spawn(process.execPath, [${q(path.join(p.dir, "grower é.js"))}], { detached: true, stdio: "ignore", windowsHide: true }).unref();
  setTimeout(() => process.exit(0), 6000);
  `);
    const beside = spawn(process.execPath, ["-e", "setTimeout(() => {}, 90000)"], { stdio: "ignore", windowsHide: true, cwd: p.dir });
    t.after(() => beside.kill());
    const done = await p.check({ limit: 150 * MB });
    assert.equal(done.status, 1, done.out);
    assert.match(done.out, ALONE);
    assert.match(done.out, /\bgrow: red memory\b/, "a stopped lane is red with the reason memory, never stopped");
    const [grower] = pidsOf(p);
    assert.ok(grower, "the grandchild started");
    await until(() => !pidAlive(grower), 10000, "the orphaned grandchild is ended");
    assert.equal(beside.exitCode ?? beside.signalCode, null, "a process beside the run lives on");
    assert.equal(p.times(), 1, "never replayed on the base");
    assert.ok(!p.rows("check").some((row) => row.status === "green"), "nothing green is saved");
    assert.deepEqual(lockRows(p), [], "the run's row is gone with it");
    const causes = path.join(p.trust, "causes");
    assert.match(fs.readdirSync(causes).filter((name) => name.endsWith(".log")).map((name) => fs.readFileSync(path.join(causes, name), "utf8")).join("\n"), ALONE, "the saved cause says why it was stopped");
  });

  test("two runs over the limit together end only the bigger one; the lowest of their limits counts", T, async (t) => {
    const big = watched(t, growing(160, 20000));
    const small = watched(t, growing(80, 20000));
    const shared = { TRICKSTER_LOCKS_DIR: big.locks };
    const second = small.check({ limit: 260 * MB, extra: shared });
    await until(() => fs.existsSync(small.grown), 40000, "the small run is up");
    const first = big.check({ limit: 1000 * MB }); // alone it would go on
    const [bigger, smaller] = await Promise.all([first, second]);
    assert.equal(bigger.status, 1, bigger.out);
    assert.match(bigger.out, /stopped: this PC was short: 2 test runs used [\d.]+ GB \(limit [\d.]+ GB\), test\/grow\.test\.js the most; not a failing test: run it again/);
    assert.equal(smaller.status, 0, smaller.out);
    assert.doesNotMatch(smaller.out, /stopped:/);
  });

  test("the user's own run goes on over the limit, with one line", T, async (t) => {
    const p = watched(t, growing(170, 8000));
    const done = await p.check({ user: true, limit: 150 * MB });
    assert.equal(done.status, 0, done.out);
    const lines = done.out.match(/this run uses [\d.]+ GB, over maxMemory \([\d.]+ GB\); it goes on/g) || [];
    assert.equal(lines.length, 1, done.out);
  });

  test("a Codex job over the limit ends as a whole and its clone stays", T, async (t) => {
    const { fixture } = require("../helpers/codex");
    const p = killedFirst(t, () => fixture(t), (p) => pidsOf({ pids: path.join(p.dir, "pids é") }));
    const pids = path.join(p.dir, "pids é");
    put(path.join(p.bin, "codex"), `#!/usr/bin/env node
  const fs = require("node:fs");
  fs.writeFileSync(${q(pids)}, String(process.pid));
  global.keep = Buffer.alloc(170 * ${MB}, 1);
  setTimeout(() => fs.writeFileSync(process.argv[process.argv.indexOf("-o") + 1], "DONE"), 15000);
  `);
    delete p.env.TRICKSTER_RUN_WATCHED;
    p.env.TRICKSTER_MAX_MEMORY_BYTES = String(150 * MB);
    await go(t, ["codex", "run", "1"], { cwd: p.main, env: { ...p.env, TRICKSTER_RUN_READ_MS: READ_MS, TRICKSTER_LOCKS_DIR: path.join(p.dir, "locks") } });
    const job = JSON.parse(fs.readFileSync(path.join(p.store.dir, "codex", "1.json"), "utf8"));
    assert.equal(job.state, "red", JSON.stringify(job));
    assert.equal(job.reason, "memory");
    assert.ok(fs.existsSync(job.worktree), "the clone stays");
  });

  test("a branch that raises maxMemory changes nothing; the clone's 100 turns the limit off", T, async (t) => {
    const p = watched(t, growing(170, 8000));
    const raised = JSON.parse(fs.readFileSync(path.join(p.wt, "trickster.config.json"), "utf8"));
    put(path.join(p.wt, "trickster.config.json"), q({ ...raised, work: { profiles: { normal: { maxMemory: 100 } } } }));
    gitIn(p.wt, "commit", "-qam", "raise my own limit");
    const stopped = await p.check({ limit: 150 * MB });
    assert.equal(stopped.status, 1, stopped.out);
    assert.match(stopped.out, ALONE);
    const set = p.run(["set", "work.profiles.normal.maxMemory", "100"], { user: true }, p.main);
    assert.equal(set.status, 0, `${set.stdout}${set.stderr}`);
    const off = await p.check({ limit: 150 * MB });
    assert.equal(off.status, 0, off.out);
    assert.doesNotMatch(off.out, /stopped:/);
  });

  test("a live run's row counts with its limit; a dead or silent one does not", T, async (t) => {
    const p = watched(t, sleeping(8000)), long = watched(t, sleeping(OUTLASTS));
    const seed = (folder, rows) => rows.forEach((row, at) => put(path.join(folder, `test-run-seed-${at}.json`), q(row)));
    const row = (extra) => ({ bytes: 1, limit: 1, biggest: "test/other.test.js", at: Date.now(), ...extra });
    const dead = require("../helpers/merge-gate").deadPid();
    seed(p.locks, [row({ pid: dead, start: "1" }), row({ pid: process.pid, at: Date.now() - 120000 })]);
    const free = await p.check();
    assert.equal(free.status, 0, free.out);
    assert.doesNotMatch(free.out, /stopped:/);
    seed(long.locks, [row({ pid: process.pid })]);
    const short = await long.check();
    assert.equal(short.status, 1, short.out);
    assert.match(short.out, /stopped: this PC was short: 2 test runs used /);
  });

  test("a lane's environment says it is watched; a run started inside one writes no row and is not stopped by itself", T, async (t) => {
    const p = watched(t, {
      "test/grow.test.js": (p) => holding(`  fs.appendFileSync(${q(p.ran)}, "watched=" + process.env.TRICKSTER_RUN_WATCHED + "\\n");`, 8000),
    });
    const outer = await p.check();
    assert.equal(outer.status, 0, outer.out);
    assert.equal(fs.readFileSync(p.ran, "utf8").trim(), "watched=1");
    const inner = await p.check({ limit: 1, extra: { TRICKSTER_RUN_WATCHED: "1" } });
    assert.equal(inner.status, 0, inner.out);
    const alone = await watched(t, sleeping(OUTLASTS)).check({ limit: 1 });
    assert.equal(alone.status, 1, `the control: the same run by itself is stopped\n${alone.out}`);
  });

  test("the merge gate stays red on a stopped run: nothing merged, nothing saved", T, async (t) => {
    const { gating } = require("../helpers/merge-gate");
    const command = "node --test --test-timeout=120000 test/grow.test.js";
    const own = (p) => ({ pids: path.join(p.dir, "pids é"), ran: path.join(p.dir, "ran é"), grown: path.join(p.dir, "grown é") });
    const p = killedFirst(t, () => gating(t, { lanes: [{ name: "grow", command, files: ["test/**"] }], fallbackLane: "grow" }), (p) => pidsOf(own(p)));
    p.commit("test/grow.test.js", holding(grow(own(p), 170), OUTLASTS));
    p.publish();
    const env = { ...p.env, CLAUDECODE: "1", TRICKSTER_MAX_MEMORY_BYTES: String(150 * MB), TRICKSTER_LOCKS_DIR: path.join(p.dir, "locks"), TRICKSTER_RUN_READ_MS: READ_MS };
    delete env.TRICKSTER_RUN_WATCHED;
    const run = await go(t, ["merge", "1"], { cwd: p.wt, env });
    assert.notEqual(run.status, 0, run.out);
    assert.match(run.out, /\bgrow: red memory\b/);
    assert.match(run.out, ALONE);
    assert.ok(!p.merged(), "nothing merged");
  });
});
