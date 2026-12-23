// Journey slow-cause (docs/specs/fast-tests.md, part 3 = story #916, Spec values 5 and 6): `trickster tests why <file>`
// runs one test file alone and names one cause with one fix; at Batch done the 3 longest new slow findings are measured
// one after the other, each in a heavy slot, one line each on the story "Punch list: tests".
// New code: scripts/lanes/why.js, which exports batchDone(ctx, { limitMs, slot }) → measures the new slow findings of
// the history (<trust>/test-history.json: a "slow <file>" entry of `reported`), slot() → { release } as acquireHeavy gives.
// Samples are short and no test compares a time: the share of time is tested with given numbers (test/unit/lanes-why.test.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const H = require("../helpers/test-health");
const { put } = require("../helpers/lanes");
const { ROOT } = require("../helpers/project");
const { until } = require("../helpers/dashboard-live");

const NODE = `"${process.execPath}" --test --test-timeout=60000`;
const lane = { name: "T", command: NODE, files: ["test/**", "src/**"], testGlob: "test/*.test.js", cache: false };
const why = () => require(path.join(ROOT, "scripts", "lanes", "why.js"));
const said = (done) => `${done.stdout}${done.stderr}`;
const cli = (p, args) => spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), ...args], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 90000 });

// 6 tests, 6 `git init` each: no single test is over half, git is most of the run
const INITS = `const { spawnSync } = require("node:child_process"); const fs = require("node:fs"); const os = require("node:os"); const path = require("node:path");
const dirs = Array.from({ length: 36 }, () => fs.mkdtempSync(path.join(os.tmpdir(), "why é-")));
require("node:test").after(() => { for (const dir of dirs) fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); });
for (let n = 0; n < 6; n += 1) require("node:test")("init " + n, { timeout: 120000 }, () => {
  for (let k = 0; k < 6; k += 1) spawnSync("git", ["init", "-q", dirs[n * 6 + k]]);
});\n`;
const LONGEST = `require("node:test")("the one long test", { timeout: 120000 }, () => { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000); });\n`;
const EVEN = `for (let n = 0; n < 12; n += 1) require("node:test")("even " + n, { timeout: 120000 }, () => { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 60); });\n`;
const QUICK = "require('node:test')('quick', { timeout: 120000 }, () => {});\n";

// The measuring run starts the lane's command, so it needs the owner's approval of that lane as a check does (testGlob form).
function sample(t, files, extra = {}, approved = true) {
  const p = H.lanesProject(t, lane, files, { tests: { slowFileSeconds: 1, onFinding: "story" }, ...extra });
  if (approved) require(path.join(ROOT, "scripts", "lanes", "approval")).record(p.trust, lane.command, [], lane.testGlob);
  return p;
}

test("a file with many git init: the cause is git, the fix is building the sample repository once and copying it", { timeout: 120000 }, (t) => {
  const p = sample(t, { "test/many-init.test.js": INITS });
  const done = cli(p, ["tests", "why", "test/many-init.test.js"]);
  assert.equal(done.status, 0, said(done));
  assert.match(said(done), /6 tests/);
  assert.match(said(done), /at least \d+ git/i);
  const gitCause =require(path.join(ROOT, "scripts", "lanes", "why-cause.js")).chooseCause({ ms: 600, testMs: 500, gitMs: 400, tests: [{ name: "a", ms: 100 }], commands: ["init", "init", "init"] });
  assert.equal(gitCause.fix, "build the sample repository once per file and copy it");
});

test("a file with a single long test: the cause is that test, named, look at it first", { timeout: 120000 }, (t) => {
  const p = sample(t, { "test/one-long.test.js": LONGEST });
  const done = cli(p, ["tests", "why", "test/one-long.test.js"]);
  assert.equal(done.status, 0, said(done));
  assert.match(said(done), /the one long test/);
  assert.match(said(done), /look at this test first/);
});

test("a file with many even tests: split the file; it changes nothing in the project", { timeout: 120000 }, (t) => {
  const p = sample(t, { "test/even.test.js": EVEN });
  const before = p.git("status", "--porcelain");
  const done = cli(p, ["tests", "why", "test/even.test.js"]);
  assert.equal(done.status, 0, said(done));
  assert.match(said(done), /12 tests/);
  assert.match(said(done), /split the file/);
  assert.equal(p.git("status", "--porcelain"), before, "nothing written to the tracked or untracked files");
});

test("a file of a lane that is not on Node's runner: it says so and names no cause", { timeout: 120000 }, (t) => {
  const other = { name: "P", command: "pytest", files: ["py/**"], cache: false };
  const p = H.lanesProject(t, other, { "py/test_x.py": "def test_x(): pass\n" }, {});
  const done = cli(p, ["tests", "why", "py/test_x.py"]);
  assert.match(said(done), /Node's runner/);
  assert.doesNotMatch(said(done), /split the file|look at this test first|ask git less often|no clear cause/);
});

// ---------- Batch done

const NAMES = ["a", "b", "c", "d"].map((name) => `test/${name}.test.js`);
/** The history of a project: each file three slow runs (the order of `ms` is the order of length), all four reported */
function slowHistory(p, ms) {
  const runs = (long) => [1, 2, 3].map(() => ({ ok: true, ms: long, fingerprint: "f", system: "s", at: new Date().toISOString() }));
  const data = { version: 1, files: {}, reported: {} };
  Object.entries(ms).forEach(([file, long]) => { data.files[file] = { runs: runs(long) }; data.reported[`slow ${file}`] = new Date().toISOString(); });
  fs.mkdirSync(p.trust, { recursive: true });
  fs.writeFileSync(path.join(p.trust, "test-history.json"), JSON.stringify(data));
}
const FOUR = { [NAMES[0]]: 400000, [NAMES[1]]: 300000, [NAMES[2]]: 200000, [NAMES[3]]: 150000 };
const quickFiles = () => Object.fromEntries(NAMES.map((name) => [name, QUICK]));
/** A slot source that counts: taken, released, the most held at once */
function slots() {
  const log = { taken: 0, released: 0, held: 0, most: 0 };
  log.slot = async () => { log.taken += 1; log.held += 1; log.most = Math.max(log.most, log.held); return { release: async () => { log.released += 1; log.held -= 1; } }; };
  return log;
}
const ctxOf = (p) => require(path.join(ROOT, "scripts", "ship", "context.js")).context(p.wt);
const lines = (p) => H.notes(H.punch(p)).map((entry) => entry.text);

test("Batch done: four new slow findings, the 3 longest are measured one by one in a slot, one line each on the punch list", { timeout: 120000 }, async (t) => {
  const p = sample(t, quickFiles());
  slowHistory(p, FOUR);
  const log = slots();
  await why().batchDone(ctxOf(p), { limitMs: 60000, slot: log.slot });
  assert.equal(log.taken, 3, "three slots taken");
  assert.equal(log.released, 3, "every slot released");
  assert.equal(log.most, 1, "one after the other");
  const texts = lines(p);
  for (const file of NAMES.slice(0, 3)) assert.equal(texts.filter((text) => text.includes(file)).length, 1, `${file}: ${texts.join(" | ")}`);
  assert.equal(texts.filter((text) => text.includes(NAMES[3])).length, 0, "the fourth is not measured");
  for (const text of texts) assert.match(text, /no clear cause/);
});

test("Batch done: a run over its limit says so on the line, and claims no cause", { timeout: 120000 }, async (t) => {
  const SLEEPY = `require("node:test")("sleeps", { timeout: 120000 }, () => { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 4000); });\n`;
  const p = sample(t, { ...quickFiles(), [NAMES[0]]: SLEEPY });
  slowHistory(p, { [NAMES[0]]: 400000 });
  const log = slots();
  await why().batchDone(ctxOf(p), { limitMs: 700, slot: log.slot });
  const mine = lines(p).filter((text) => text.includes(NAMES[0]));
  assert.equal(mine.length, 1, mine.join(" | "));
  assert.match(mine[0], /over its limit/);
  assert.doesNotMatch(mine[0], /split the file|look at this test first|ask git less often|no clear cause/);
  assert.equal(log.released, log.taken, "the slot is released");
});

test("Batch done: a measuring run that fails says so on the line, and claims no cause", { timeout: 120000 }, async (t) => {
  const RED = `require("node:test")("red", { timeout: 120000 }, () => { throw new Error("red"); });\n`;
  const p = sample(t, { ...quickFiles(), [NAMES[0]]: RED });
  slowHistory(p, { [NAMES[0]]: 400000 });
  await why().batchDone(ctxOf(p), { limitMs: 60000, slot: slots().slot });
  const mine = lines(p).filter((text) => text.includes(NAMES[0]));
  assert.equal(mine.length, 1, mine.join(" | "));
  assert.match(mine[0], /measuring run failed/);
  assert.doesNotMatch(mine[0], /split the file|look at this test first|ask git less often|no clear cause/);
});

for (const mode of ["report", "off"]) {
  test(`Batch done with tests.onFinding "${mode}": nothing is measured, no slot is taken, no line is written`, { timeout: 120000 }, async (t) => {
    const p = sample(t, quickFiles(), { tests: { slowFileSeconds: 1, onFinding: mode } });
    slowHistory(p, FOUR);
    const log = slots();
    await why().batchDone(ctxOf(p), { limitMs: 60000, slot: log.slot });
    assert.equal(log.taken, 0);
    assert.deepEqual(H.punchLists(p), []);
  });
}

test("the diagnosis extends the finding's own note and a later Batch done does not measure it again", { timeout: 120000 }, async (t) => {
  const p = sample(t, quickFiles());
  slowHistory(p, { [NAMES[0]]: FOUR[NAMES[0]] });
  const ctx = ctxOf(p), store = require(path.join(ROOT, "scripts/story/store")).openStore(p.wt);
  const S = require(path.join(ROOT, "scripts/story/stories"));
  const original = `slow: ${NAMES[0]}: over 1 s in 3 runs in a row (400 s, 400 s, 400 s)`;
  store.change((list) => {
    const added = S.addStory(list, { title: "Punch list: tests" }, { by: "claude", now: store.now(), kinds: store.kinds, config: store.config });
    return S.withItem(added.list, added.item.id, (item) => require(path.join(ROOT, "scripts/story/management")).logEntry(item, "note", original, { now: store.now() }));
  });
  const log = slots();
  await why().batchDone(ctx, { limitMs: 60000, slot: log.slot });
  assert.equal(lines(p).length, 1);
  assert.ok(lines(p)[0].startsWith(original), lines(p)[0]);
  assert.match(lines(p)[0], /no clear cause/);
  await why().batchDone(ctx, { limitMs: 60000, slot: log.slot });
  assert.equal(log.taken, 1, "an already diagnosed report is not new");
});

test("at the limit the measuring child and its descendants stop and its trace folder is removed", { timeout: 120000 }, async (t) => {
  const marker = path.join(require("node:os").tmpdir(), `why-pids-${process.pid}.json`);
  const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
  t.after(() => {
    if (!fs.existsSync(marker)) return;
    for (const pid of JSON.parse(fs.readFileSync(marker))) if (alive(pid)) try { process.kill(pid, "SIGKILL"); } catch { /* gone */ }
    fs.rmSync(marker, { force: true });
  });
  const grandchild = 'setInterval(() => {}, 1000)';
  const child = `const c = require('node:child_process').spawn(process.execPath, ['-e', ${JSON.stringify(grandchild)}], { env: {}, stdio: 'ignore' });
require('node:fs').writeFileSync(${JSON.stringify(marker)}, JSON.stringify([process.pid, c.pid])); setInterval(() => {}, 1000);`;
  const source = `require('node:test')('wait', { timeout: 120000 }, async () => {
    require('node:child_process').spawn(process.execPath, ['-e', ${JSON.stringify(child)}], { stdio: 'ignore' }); await new Promise(() => {});
  });`;
  const p = sample(t, { [NAMES[0]]: source });
  const temp = require("node:os").tmpdir(), traces = () => fs.readdirSync(temp).filter((name) => name.startsWith("trickster-why-"));
  const before = traces();
  const result = await require(path.join(ROOT, "scripts/lanes/why-run")).measure(ctxOf(p), NAMES[0], { limitMs: 2000 });
  assert.match(result.text, /over its limit/);
  assert.ok(fs.existsSync(marker), "the descendants started before the limit");
  // a killed process may still be listed for a moment: poll with a deadline, never check at once (#64)
  for (const pid of JSON.parse(fs.readFileSync(marker))) await until(() => !alive(pid), 30000).catch(() => {});
  for (const pid of JSON.parse(fs.readFileSync(marker))) assert.equal(alive(pid), false, `process ${pid} stopped`);
  assert.deepEqual(traces(), before, "no trace folder survives the limit");
});

// the slow-test call of "Batch done" moved to the daily run (#1191)
for (const ran of [true, false]) test(`the daily run starts the diagnostic in the background ${ran ? "and its failure cannot fail the run" : "in a clone that never ran cleanup"}`, { timeout: 120000 }, (t) => {
  const p = sample(t, { [NAMES[0]]: QUICK }), state = ctxOf(p).state;
  fs.mkdirSync(state, { recursive: true });
  if (ran) fs.writeFileSync(path.join(state, "cleanup-ran.json"), JSON.stringify({ at: "2026-01-01T00:00:00.000Z" }));
  const start = t.mock.method(why(), "startBatch", () => new Promise(() => {}));
  const run = () => require(path.join(ROOT, "scripts/story/daily")).daily(p.wt);
  run(); assert.equal(start.mock.callCount(), 1, "started once, not waited for");
  start.mock.mockImplementation(() => { throw new Error("diagnostic failed"); });
  fs.rmSync(path.join(state, "upkeep-day.json"), { force: true }); assert.doesNotThrow(run, "a failed launch never fails the daily run");
});

const RAN = "require('node:fs').writeFileSync('ran.txt', 'x');\nrequire('node:test')('quick', { timeout: 120000 }, () => {});\n";
const NOT_APPROVED = /test\/a\.test\.js: lane T is not approved; no measurement/;

test("tests why on a lane the owner has not approved: nothing is started, the text says so, exit code 1", { timeout: 120000 }, (t) => {
  const p = sample(t, { [NAMES[0]]: RAN }, {}, false);
  const done = cli(p, ["tests", "why", NAMES[0]]);
  assert.equal(done.status, 1, said(done));
  assert.match(said(done), NOT_APPROVED);
  assert.equal(fs.existsSync(path.join(p.wt, "ran.txt")), false, "the test file never ran");
});

test("Batch done on a lane the owner has not approved: the finding's line says so and nothing is started", { timeout: 120000 }, async (t) => {
  const p = sample(t, { [NAMES[0]]: RAN }, {}, false);
  slowHistory(p, { [NAMES[0]]: 400000 });
  await why().batchDone(ctxOf(p), { limitMs: 60000, slot: slots().slot });
  const mine = lines(p).filter((text) => text.includes(NAMES[0]));
  assert.equal(mine.length, 1, mine.join(" | "));
  assert.match(mine[0], /lane T is not approved; no measurement/);
  assert.equal(fs.existsSync(path.join(p.wt, "ran.txt")), false, "the test file never ran");
});

const NOT_LISTED = /no approved lane runs this file; no measurement/;
const refused = (p, file) => {
  const done = cli(p, ["tests", "why", file]);
  assert.equal(done.status, 1, said(done));
  assert.match(said(done), NOT_LISTED);
  assert.equal(fs.existsSync(path.join(p.wt, "ran.txt")), false, "nothing ran");
};

test("tests why on a source file the approved lane's files cover, not its testGlob: nothing is started", { timeout: 120000 }, (t) => {
  refused(sample(t, { "src/danger.js": RAN }), "src/danger.js");
});

test("tests why on a test file git does not track: nothing is started", { timeout: 120000 }, (t) => {
  const p = sample(t, { [NAMES[0]]: QUICK });
  fs.writeFileSync(path.join(p.wt, "test", "untracked.test.js"), RAN);
  refused(p, "test/untracked.test.js");
});

test("tests why on a legacy lane (no testGlob): a file its command lists is measured, one it does not list is refused", { timeout: 120000 }, (t) => {
  const legacy = { name: "L", command: `${NODE} ${NAMES[0]}`, files: ["test/**"], cache: false };
  const p = H.lanesProject(t, legacy, { [NAMES[0]]: QUICK, [NAMES[1]]: RAN }, { tests: { slowFileSeconds: 1, onFinding: "story" } });
  const done = cli(p, ["tests", "why", NAMES[0]]);
  assert.equal(done.status, 0, said(done));
  assert.match(said(done), /1 tests/);
  refused(p, NAMES[1]);
});

test("Batch done: a throw while one finding is noted does not skip the others", { timeout: 120000 }, async (t) => {
  const p = sample(t, quickFiles());
  slowHistory(p, FOUR);
  const calls = [];
  t.mock.method(require(path.join(ROOT, "scripts", "lanes", "history.js")), "explain", (ctx, one) => { calls.push(one.file); if (calls.length === 1) throw new Error("note failed"); });
  await why().batchDone(ctxOf(p), { limitMs: 60000, slot: slots().slot });
  assert.equal(calls.length, 3, calls.join(" | "));
});
