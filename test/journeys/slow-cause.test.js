// Journey slow-cause (docs/specs/fast-tests.md, part 3 = story #916, Spec values 5 and 6): `trickster tests why <file>`
// runs one test file alone and names one cause with one fix; at Batch done the 3 longest new slow findings are measured
// one after the other, each in a heavy slot, one line each on the story "Punch list: tests".
// New code: scripts/lanes/why.js, which exports batchDone(ctx, { limitMs, slot }) → measures the new slow findings of
// the history (<trust>/test-history.json: a "slow <file>" entry of `reported`), slot() → { release } as acquireHeavy gives.
// Samples are short and no test compares a time: the share of time is tested with given numbers (test/lanes-why.test.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const H = require("../helpers/test-health");
const { put } = require("../helpers/lanes");
const { ROOT } = require("../helpers/project");

const LONG = { timeout: 120000 };
const NODE = `"${process.execPath}" --test`;
const lane = { name: "T", command: NODE, files: ["test/**"], testGlob: "test/*.test.js", cache: false };
const why = () => require(path.join(ROOT, "scripts", "lanes", "why.js"));
const said = (done) => `${done.stdout}${done.stderr}`;
const cli = (p, args) => spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), ...args], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 90000 });

// 6 tests, 6 `git init` each: no single test is over half, git is most of the run
const INITS = `const { spawnSync } = require("node:child_process"); const fs = require("node:fs"); const os = require("node:os"); const path = require("node:path");
for (let n = 0; n < 6; n += 1) require("node:test")("init " + n, () => {
  for (let k = 0; k < 6; k += 1) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "why é-"));
    try { spawnSync("git", ["init", "-q", dir]); } finally { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); }
  }
});\n`;
const LONGEST = `require("node:test")("the one long test", () => { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000); });\n`;
const EVEN = `for (let n = 0; n < 12; n += 1) require("node:test")("even " + n, () => { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 60); });\n`;
const QUICK = "require('node:test')('quick', () => {});\n";

function sample(t, files, extra = {}) {
  const p = H.lanesProject(t, lane, files, { tests: { slowFileSeconds: 1, onFinding: "story" }, ...extra });
  return p;
}

test("a file with many git init: the cause is git, the fix is building the sample repository once and copying it", LONG, (t) => {
  const p = sample(t, { "test/many-init.test.js": INITS });
  const done = cli(p, ["tests", "why", "test/many-init.test.js"]);
  assert.equal(done.status, 0, said(done));
  assert.match(said(done), /6 tests/);
  assert.match(said(done), /at least \d+ git/i);
  assert.match(said(done), /build the sample repository once per file and copy it/);
});

test("a file with a single long test: the cause is that test, named, look at it first", LONG, (t) => {
  const p = sample(t, { "test/one-long.test.js": LONGEST });
  const done = cli(p, ["tests", "why", "test/one-long.test.js"]);
  assert.equal(done.status, 0, said(done));
  assert.match(said(done), /the one long test/);
  assert.match(said(done), /look at this test first/);
});

test("a file with many even tests: split the file; it changes nothing in the project", LONG, (t) => {
  const p = sample(t, { "test/even.test.js": EVEN });
  const before = p.git("status", "--porcelain");
  const done = cli(p, ["tests", "why", "test/even.test.js"]);
  assert.equal(done.status, 0, said(done));
  assert.match(said(done), /12 tests/);
  assert.match(said(done), /split the file/);
  assert.equal(p.git("status", "--porcelain"), before, "nothing written to the tracked or untracked files");
});

test("a file of a lane that is not on Node's runner: it says so and names no cause", LONG, (t) => {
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

test("Batch done: four new slow findings, the 3 longest are measured one by one in a slot, one line each on the punch list", LONG, async (t) => {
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

test("Batch done: a run over its limit says so on the line, and claims no cause", LONG, async (t) => {
  const SLEEPY = `require("node:test")("sleeps", () => { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 4000); });\n`;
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

test("Batch done: a measuring run that fails says so on the line, and claims no cause", LONG, async (t) => {
  const RED = `require("node:test")("red", () => { throw new Error("red"); });\n`;
  const p = sample(t, { ...quickFiles(), [NAMES[0]]: RED });
  slowHistory(p, { [NAMES[0]]: 400000 });
  await why().batchDone(ctxOf(p), { limitMs: 60000, slot: slots().slot });
  const mine = lines(p).filter((text) => text.includes(NAMES[0]));
  assert.equal(mine.length, 1, mine.join(" | "));
  assert.match(mine[0], /measuring run failed/);
  assert.doesNotMatch(mine[0], /split the file|look at this test first|ask git less often|no clear cause/);
});

for (const mode of ["report", "off"]) {
  test(`Batch done with tests.onFinding "${mode}": nothing is measured, no slot is taken, no line is written`, LONG, async (t) => {
    const p = sample(t, quickFiles(), { tests: { slowFileSeconds: 1, onFinding: mode } });
    slowHistory(p, FOUR);
    const log = slots();
    await why().batchDone(ctxOf(p), { limitMs: 60000, slot: log.slot });
    assert.equal(log.taken, 0);
    assert.deepEqual(H.punchLists(p), []);
  });
}
