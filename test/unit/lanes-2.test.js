// Part 2 of lanes.test.js (#708): the per-file cache of a node --test lane.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn, minimalConfig } = require("../helpers/project");
const { fixture, seed, check, count, put } = require("../helpers/lanes");

// #375 (docs/specs/switch-part-a.md, Spec value 3): a `node --test` lane (the testParts shape) skips each test file that
// is unchanged since a green run, with what it requires and the lane's non-test files. test/a.test.js requires
// lib/help.js (outside the lane's files), which requires lib/deep.js; each test file counts its runs.
const counted = (name, extra = "") => `${extra}require('node:fs').appendFileSync('.trickster-count-${name}', 'run\\n');\nrequire('node:test')('${name}', () => {});\n`;
const RED = "require('node:test')('b', () => { throw new Error('red'); });\n";
function fileLane(t, b = counted("b")) {
  const lane = (timeout = 60000) => ({ name: "T", command: `"${process.execPath}" --test --test-timeout=${timeout} test/a.test.js test/b.test.js`, files: ["test/*.test.js", "conf/**"], cache: true });
  const p = fixture(t, { lanes: [lane()], fallbackLane: "T" });
  put(p.wt, "test/a.test.js", counted("a", "require('../lib/help.js');\n")); put(p.wt, "test/b.test.js", b);
  put(p.wt, "lib/help.js", "require('../journeys/deep.js');\n"); put(p.wt, "lib/deep.js", "module.exports = 1;\n"); put(p.wt, "conf/setting.txt", "one");
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "test files");
  seed(p);
  p.lane = lane;
  p.runT = (code = 0) => { const run = check(p, ["--lane", "T"]); assert.equal(run.status, code, run.stdout + run.stderr); return run; };
  p.counts = () => [count(p, "a"), count(p, "b")];
  return p;
}

test("per file: a changed test file re-runs alone; all unchanged since green, the lane is green from the cache", { timeout: 120000 }, (t) => {
  const p = fileLane(t); p.runT();
  put(p.wt, "test/b.test.js", `${counted("b")}// changed\n`); p.runT();
  assert.deepEqual(p.counts(), [1, 2], "a is skipped, b re-runs");
  const cached = p.runT();
  assert.deepEqual(p.counts(), [1, 2], "nothing runs");
  assert.match(cached.stdout, /cached: 2 files/);
});

test("per file (guard): a change to a lane file that is no test file re-runs every test file", { timeout: 120000 }, (t) => {
  const p = fileLane(t); p.runT();
  put(p.wt, "conf/setting.txt", "two"); p.runT();
  assert.deepEqual(p.counts(), [2, 2]);
});

test("per file (guard): a red run saves no file green: with the red one fixed, the green one runs again too", { timeout: 120000 }, (t) => {
  const p = fileLane(t, RED); p.runT(1);
  put(p.wt, "test/b.test.js", counted("b")); p.runT(); // #700: an unchanged rerun would take b alone
  assert.deepEqual(p.counts(), [2, 1]);
});

test("per file: a red file re-runs each time; the files green before stay skipped; fixed, it is saved green", { timeout: 120000 }, (t) => {
  const p = fileLane(t); p.runT();
  put(p.wt, "test/b.test.js", RED); p.runT(1); p.runT(1);
  assert.equal(p.counts()[0], 1, "a stays skipped while b is red");
  put(p.wt, "test/b.test.js", counted("b")); p.runT(); p.runT();
  assert.deepEqual(p.counts(), [1, 2], "b ran once fixed, then was skipped");
});

test("per file: a change to a file a test requires (transitively) re-runs only that test file", { timeout: 120000 }, (t) => {
  const p = fileLane(t); p.runT();
  put(p.wt, "lib/deep.js", "module.exports = 2;\n"); p.runT();
  assert.deepEqual(p.counts(), [2, 1]);
});

test("per file: package.json, test/helpers/** or the lane command changed empties the lane's file entries", { timeout: 120000 }, (t) => {
  const p = fileLane(t); p.runT();
  put(p.wt, "package.json", "{}\n"); p.runT();
  assert.deepEqual(p.counts(), [2, 2], "package.json");
  put(p.wt, "test/helpers/util.js", "module.exports = 1;\n"); p.runT();
  assert.deepEqual(p.counts(), [3, 3], "test/helpers/**");
  const longer = p.lane(90000);
  put(p.wt, "trickster.config.json", minimalConfig({ ...p.config, lanes: [longer] })); seed(p, [longer.command]); p.runT();
  assert.deepEqual(p.counts(), [4, 4], "the lane command");
});

test("per file: the green files are kept in the trust folder's lane cache, nowhere a branch can commit", { timeout: 120000 }, (t) => {
  const p = fileLane(t); p.runT();
  const saved = fs.readFileSync(path.join(p.trust, "lane-cache.json"), "utf8");
  for (const file of ["test/a.test.js", "test/b.test.js"]) assert.ok(saved.includes(file), `${file} in ${saved}`);
  assert.equal(fs.existsSync(path.join(p.wt, ".trickster", "lane-cache.json")), false);
  assert.equal(fs.existsSync(path.join(p.state, "lane-cache.json")), false);
});

// #375 fix round 1 (security 9): a dependency bump that only moves a lock file empties the lane's file entries too
for (const lock of ["package-lock.json", "pnpm-lock.yaml", "yarn.lock"]) {
  test(`per file: a changed ${lock} empties the lane's file entries`, { timeout: 120000 }, (t) => {
    const p = fileLane(t); p.runT();
    put(p.wt, lock, "lock 2\n"); p.runT();
    assert.deepEqual(p.counts(), [2, 2]);
  });
}
