// #706 (docs/specs/parallel-lanes.md): the setting, the number rule, and what a side-by-side lane is started with.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { PIN } = require("../helpers/project");
const { check, put, read, command } = require("../helpers/lanes");
const { lane, project, marks, records, machine } = require("../helpers/parallel-lanes");

// Required inside each test: a module not built yet fails its own tests, never the whole file
const config = () => require("../../scripts/lib/config");
const errorsOf = (extra) => config().validateConfig({ version: 1, trickster: PIN, ...extra });
const LIMIT = { timeout: 180000 };
const out = (run) => `${run.stdout}${run.stderr}`;

test("runtime.parallelLanes takes false, true or 1 to 8, and is off by default", { timeout: 5000 }, () => {
  for (const value of [false, true, 1, 8]) assert.deepEqual(errorsOf({ runtime: { parallelLanes: value } }), [], String(value));
  assert.equal(config().withDefaults({ version: 1, trickster: PIN }).runtime.parallelLanes, false);
});

test("runtime.parallelLanes refuses anything else, naming the key", { timeout: 5000 }, () => {
  for (const value of [0, 9, 2.5, "3", null]) {
    const errors = errorsOf({ runtime: { parallelLanes: value } });
    assert.equal(errors.length, 1, `${value}: ${errors}`);
    assert.match(errors[0], /^runtime\.parallelLanes: (?!unknown key)/, String(value));
  }
});

test("a lane and a lane extension take alone: true or false, nothing else", { timeout: 5000 }, () => {
  const one = (alone) => ({ name: "unit", command: "npm test", files: ["src/**"], alone });
  assert.deepEqual(errorsOf({ lanes: [one(true)] }), []);
  assert.deepEqual(errorsOf({ extensions: [{ kind: "lane", ...one(false) }] }), []);
  assert.match(errorsOf({ lanes: [one("yes")] })[0], /^lanes\[0\]\.alone: .*true or false/);
});

test("the number of lanes at once: off 1, a number as given, true one per 4 processors from 2 to 4", { timeout: 5000 }, () => {
  const { atOnce } = require("../../scripts/lanes/schedule");
  assert.equal(atOnce(false, 32), 1);
  assert.equal(atOnce(7, 4), 7);
  assert.deepEqual([1, 8, 12, 16, 64].map((usable) => atOnce(true, usable)), [2, 2, 3, 4, 4]);
});

test("a record with a null lane is skipped, and args without --test stay as given", { timeout: 5000 }, (t) => {
  const { batches, started } = require("../../scripts/lanes/schedule");
  const state = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "lanes ä "));
  t.after(() => fs.rmSync(state, { recursive: true, force: true, maxRetries: 3 }));
  put(path.join(state, "checks"), "1.json", JSON.stringify({ lanes: [null, { name: "B", status: "green", seconds: 4 }] }));
  const lanes = [{ name: "A" }, { name: "B" }];
  const [{ items }] = batches(lanes, { setting: 2, usable: 8, handlers: {}, reused: new Set(), state });
  assert.deepEqual(items.map(({ lane }) => lane.name), ["B", "A"]);
  const args = ["x.js"];
  assert.equal(started({ command: "node --test", args }, 8, 2).args, args);
});

for (const [cpus, most] of [["8/8", 2], ["12/32", 3]]) {
  test(`true on a machine with ${cpus} processors usable runs ${most} lanes at once`, LIMIT, (t) => {
    const names = ["A", "B", "C", "D"];
    const p = project(t, true, names.map((name, index) => lane(name, index < most ? most : 0)));
    const run = check(p, ["--all"], { env: machine(p, cpus) });
    assert.equal(run.status, 0, out(run));
    assert.ok(!marks(p).some((line) => line.startsWith("late")), `${most} overlapped: ${marks(p)}`);
    assert.ok(run.stdout.indexOf(`${names[most]}: running `) > run.stdout.search(/^[A-D]: green/m), run.stdout);
  });
}

test("a new config format adds the keys and leaves the setting off", { timeout: 5000 }, () => {
  const { MIGRATIONS } = require("../../scripts/lib/migrations");
  const { FORMAT } = config();
  assert.ok(FORMAT > 12, "an older pinned copy refuses the keys: they need a new format");
  assert.equal(MIGRATIONS.filter((one) => one.to === FORMAT).length, 1);
  const raw = MIGRATIONS.filter((one) => one.to > 12 && one.config).reduce((next, one) => one.config(next), { version: 12, trickster: PIN });
  assert.ok(!raw.runtime?.parallelLanes);
});

test("the scheduler is a risky path, as the check is", { timeout: 5000 }, () => {
  const { matches } = require("../../scripts/lanes/plan");
  assert.ok(matches("scripts/lanes/schedule.js", require("../../scripts/lib/config-router").DEFAULTS.riskyPaths));
});

// --- what a side-by-side lane is started with ---------------------------------------------------------------------

const ENV = `require("node:fs").writeFileSync(".trickster-count-env-" + process.argv[2], JSON.stringify({ factor: process.env.TRICKSTER_LOAD_FACTOR ?? null }));`;
const envLanes = () => ["A", "B"].map((name) => ({ name, command: `${command("env.js")} ${name}`, files: [`${name}/**`] }));
const factors = (p) => ["A", "B"].map((name) => read(path.join(p.wt, `.trickster-count-env-${name}`)).factor);

for (const [title, parallel, cpus, passed, want] of [
  ["is the lanes at once", 2, "8/8", undefined, "2"],
  ["stays 3 on a capped machine", 2, "2/20", undefined, "3"],
  ["raises a smaller value passed through env.pass", 2, "8/8", "1", "2"],
  ["keeps a larger value passed through env.pass", 2, "8/8", "5", "5"],
  ["is not set with the setting off", false, "8/8", undefined, null],
]) {
  test(`TRICKSTER_LOAD_FACTOR ${title}`, LIMIT, (t) => {
    const pass = passed ? ["TRICKSTER_LOAD_FACTOR"] : [];
    const p = project(t, parallel, envLanes(), { files: { "env.js": ENV }, config: pass.length ? { env: { pass } } : {} });
    const { keys } = require("../../scripts/lanes/approval");
    put(p.trust, "approvals.json", JSON.stringify(Object.fromEntries(p.config.lanes.flatMap((one) => keys(one.command, pass)).map((hash) => [hash, true]))));
    const run = check(p, ["--all"], { env: machine(p, cpus, passed ? { TRICKSTER_LOAD_FACTOR: passed } : {}) });
    assert.equal(run.status, 0, out(run));
    assert.deepEqual(factors(p), [want, want]);
  });
}

// preloaded by the lane's command: the test runner's own flags, as started (its children carry NODE_TEST_CONTEXT)
const ARGV = `if (!process.env.NODE_TEST_CONTEXT) require("node:fs").writeFileSync(".trickster-count-argv-" + require("node:path").basename(process.argv.at(-1)).split(".")[0],
  JSON.stringify({ flags: process.execArgv.filter((word) => word.startsWith("--test-concurrency")), options: process.env.NODE_OPTIONS || "" }));`;
const PASSES = "require('node:test')('x', () => {});\n";
const NODE = `"${process.execPath}" --require ./argv.js`;
const plain = { name: "A", command: `${NODE} --test test/a.test.js`, files: ["A/**"] };
const globbed = { name: "B", command: `${NODE} --test --test-timeout=60000`, testGlob: "test/b*.test.js", files: ["B/**"] };
const own = { name: "C", command: `${NODE} --test --test-concurrency=1 test/c.test.js`, files: ["C/**"] };

function testLanes(t, parallel, lanes, cpus) {
  const files = { "argv.js": ARGV, "test/a.test.js": PASSES, "test/b.test.js": PASSES, "test/c.test.js": PASSES };
  const p = project(t, parallel, lanes, { files });
  const { keys } = require("../../scripts/lanes/approval");
  put(p.trust, "approvals.json", JSON.stringify(Object.fromEntries(lanes.flatMap((one) => keys(one.command, [], one.testGlob)).map((hash) => [hash, true]))));
  const run = check(p, ["--all"], { env: machine(p, cpus) });
  assert.equal(run.status, 0, out(run));
  p.started = (name) => read(path.join(p.wt, `.trickster-count-argv-${name}`));
  return p;
}

test("side by side, a node --test lane starts with the processors divided by the lanes at once", LIMIT, (t) => {
  const p = testLanes(t, 3, [plain, globbed, own], "12/12");
  for (const name of ["a", "b"]) assert.deepEqual(p.started(name).flags, ["--test-concurrency=4"], name);
  assert.deepEqual(p.started("c").flags, ["--test-concurrency=1"], "the command's own value stays");
});

test("the added concurrency reaches neither the lane's command nor NODE_OPTIONS", LIMIT, (t) => {
  const p = testLanes(t, 2, [plain, own], "8/8");
  assert.deepEqual(p.started("a").flags, ["--test-concurrency=4"]);
  assert.doesNotMatch(p.started("a").options, /test-concurrency/);
  assert.equal(records(p).A.command, plain.command);
});

test("a capped lane on Windows divides the processors it may use, not its parent's", LIMIT, (t) => {
  const p = testLanes(t, 2, [plain, own], "2/20");
  assert.deepEqual(p.started("a").flags, [`--test-concurrency=${process.platform === "win32" ? 9 : 1}`]);
});

test("with the setting off, a node --test lane starts as written", LIMIT, (t) => {
  const p = testLanes(t, false, [plain, own], "8/8");
  assert.deepEqual(p.started("a").flags, []);
  assert.ok(fs.existsSync(path.join(p.wt, ".trickster-count-argv-c")));
});
