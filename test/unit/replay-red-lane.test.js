// Replay a red lane on the merge base (docs/specs/replay-red-lane.md, #837): a lane red on the PR is run again, failed files
// only, on the merge base in a temp folder outside the repository; the same failing files there pass the lane with the
// note `<lane>: already red on main (base <sha9>)`, recorded in runs.jsonl as `redOnBase`. Any other outcome blocks.
// Choices of this test (the spec leaves them open): the replay folder's name holds `trickster-replay-`; the inconclusive
// line is `<lane>: replay on main inconclusive (<why>)`; the run row's field is `redOnBase: [{ lane, sha, files }]`.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { replayFixture, checkAll, runsRows, nodeTest, FAILS, CRASHES_ON_BASE, testFile } = require("../helpers/replay-red");
const { check } = require("../helpers/lanes");
const { ROOT } = require("../helpers/project");
const { spawnSync } = require("node:child_process");

const out = (run) => run.stdout + run.stderr;
const real = (file) => fs.realpathSync.native(file);
const NOTE = /^unit: already red on main \(base ([0-9a-f]{9,40})\b.*\)$/m;
const inside = (dir, parent) => !path.relative(real(parent), dir).startsWith("..") && !path.isAbsolute(path.relative(real(parent), dir));
const replayed = (p, name) => p.ran().filter((one) => one.name === name && !inside(one.cwd, p.wt));

test("a lane red on the PR with the same failing file red on the base passes with the note naming lane and base sha", { timeout: 120000 }, (t) => {
  const p = replayFixture(t);
  p.editB();
  const run = checkAll(p);
  assert.equal(run.status, 0, out(run));
  const note = NOTE.exec(run.stdout);
  assert.ok(note, `the note: ${out(run)}`);
  assert.ok(p.baseSha.startsWith(note[1]), `${note[1]} is the merge base ${p.baseSha}`);
});

test("the passed run is recorded in runs.jsonl with lane, full base sha and failing files", { timeout: 120000 }, (t) => {
  const p = replayFixture(t);
  p.editB();
  checkAll(p);
  const row = runsRows(p).pop();
  assert.equal(row.status, "green");
  assert.deepEqual(row.redOnBase, [{ lane: "unit", sha: p.baseSha, files: ["T/a.test.js"] }]);
});

test("a new failing file on the PR still blocks and no note is printed", { timeout: 120000 }, (t) => {
  const p = replayFixture(t);
  p.commit("T/b.test.js", testFile(p.log, FAILS)); // fails on the PR only: b passes on the base
  const run = checkAll(p);
  assert.equal(run.status, 1, out(run));
  assert.match(run.stdout, /^unit: red/m);
  assert.equal(replayed(p, "b.test.js").length, 1, "the replay ran the new failing file on the base");
  assert.doesNotMatch(out(run), /already red on main/);
});

test("a lane red on the PR and green on the base blocks and no note is printed", { timeout: 120000 }, (t) => {
  const p = replayFixture(t, { aBody: 'require("node:test")("passes", { timeout: 20000 }, () => {});' });
  p.commit("T/b.test.js", testFile(p.log, FAILS));
  const run = checkAll(p);
  assert.equal(run.status, 1, out(run));
  assert.match(run.stdout, /^unit: red/m);
  assert.equal(replayed(p, "b.test.js").length, 1, "the replay ran the failed file on the base");
  assert.doesNotMatch(out(run), /already red on main/);
});

test("a replay whose test runner crashes never counts as red on main: the lane blocks and says the replay was inconclusive", { timeout: 120000 }, (t) => {
  const p = replayFixture(t, { aBody: CRASHES_ON_BASE });
  p.editB();
  const run = checkAll(p);
  assert.equal(run.status, 1, out(run));
  assert.match(run.stdout, /^unit: replay on main inconclusive \(no complete list of failing files\)$/m);
  assert.doesNotMatch(out(run), /already red on main/);
});

test("a red lane that names no failing file (not a node --test lane) blocks: the replay has nothing to compare", { timeout: 120000 }, (t) => {
  const p = replayFixture(t, { lane: { name: "plain", command: `"${process.execPath}" red.js`, files: ["T/**"] } });
  p.editB();
  const run = checkAll(p);
  assert.equal(run.status, 1, out(run));
  assert.match(run.stdout, /^plain: replay on main inconclusive \(no complete list of failing files\)$/m);
});

test("the replay runs once, only the failed file, in a folder outside the repository", { timeout: 120000 }, (t) => {
  const p = replayFixture(t);
  p.editB();
  const run = checkAll(p);
  assert.equal(run.status, 0, out(run));
  const ran = p.ran();
  assert.equal(ran.filter((one) => one.name === "b.test.js").length, 1, "b is not replayed");
  const replays = ran.filter((one) => one.name === "a.test.js" && !inside(one.cwd, p.wt));
  assert.equal(replays.length, 1, JSON.stringify(ran));
  const cwd = replays[0].cwd; // the replay folder went with the run's own temp folder (#920): resolve the nearest parent left
  let left = cwd;
  while (!fs.existsSync(left)) left = path.dirname(left);
  const dir = path.join(real(left), path.relative(left, cwd));
  assert.ok(!inside(dir, p.main) && !inside(dir, p.wt), `${dir} is outside the repository`);
  assert.ok(inside(dir, os.tmpdir()), `${dir} is under the temp folder`);
  assert.match(path.basename(path.dirname(dir)), /^trickster-replay-\d+-/);
});

test("the replay folder and its worktree are gone after the run", { timeout: 120000 }, (t) => {
  const p = replayFixture(t);
  p.editB();
  checkAll(p);
  const replay = p.ran().find((one) => one.name === "a.test.js" && !inside(one.cwd, p.wt));
  assert.ok(replay, "the replay ran");
  assert.equal(fs.existsSync(replay.cwd), false, `${replay.cwd} removed`);
  assert.doesNotMatch(p.git("worktree", "list"), /trickster-replay-/);
});

test("check.replayRedOnBase false: the red lane blocks, no replay runs", { timeout: 120000 }, (t) => {
  const p = replayFixture(t, { config: { check: { replayRedOnBase: false } } });
  p.editB();
  const run = checkAll(p);
  assert.equal(run.status, 1, out(run));
  assert.match(run.stdout, /^unit: red/m, "the config is accepted and the lane ran");
  assert.doesNotMatch(out(run), /already red on main/);
  assert.equal(p.ran().filter((one) => one.name === "a.test.js").length, 1, "only the PR run");
});

test("check.replayRedOnBase refuses a value that is not true or false", { timeout: 60000 }, (t) => {
  const p = replayFixture(t, { config: { check: { replayRedOnBase: "yes" } } });
  const run = check(p, ["--all", "--no-post"]);
  assert.notEqual(run.status, 0, out(run));
  assert.match(out(run), /check\.replayRedOnBase.*(boolean|true or false)/);
});

// #863 (docs/specs/builder-check-profile.md, Test plan 3, 5, 6): the builder's command is CI's own form, `check --no-post --story <id>`.
function builderCheck(p) {
  const added = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "story", "add", "Builder check"], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 60000 });
  assert.equal(added.status, 0, added.stdout + added.stderr);
  return check(p, ["--no-post", "--story", "1"], { timeout: 90000 }); // story #1 is the one just added
}

test("the builder's command passes a lane also red on main with the note and exits 0 (lasting)", { timeout: 120000 }, (t) => {
  const p = replayFixture(t);
  p.editB();
  const run = builderCheck(p);
  assert.equal(run.status, 0, out(run));
  assert.match(run.stdout, NOTE);
});

test("the builder's command on a docs-only branch runs the docs lane, not the blanked fallback lane (lasting)", { timeout: 120000 }, (t) => {
  const docs = { name: "docs", command: nodeTest("T/b.test.js"), files: ["docs/**"] };
  const p = replayFixture(t, { config: { lanes: [docs, { name: "unit", command: nodeTest("T/a.test.js", "T/b.test.js"), files: ["T/**"] }] } });
  p.commit("docs/guide.md", "words");
  const run = builderCheck(p);
  assert.equal(run.status, 0, out(run));
  assert.match(run.stdout, /^docs: /m, "the docs lane ran, the plan is not none");
  assert.deepEqual(p.ran().map((one) => one.name), ["b.test.js"], "only the docs lane's file ran, a.test.js (red) did not");
});

// transitional: removed if the replay later compares test names (docs/specs/replay-red-lane.md compares file names only)
test("replay limit: a new failing test inside a file already red on main still passes as already red on main", { timeout: 120000 }, (t) => {
  const p = replayFixture(t);
  p.commit("T/a.test.js", testFile(p.log, `${FAILS}\nrequire("node:test")("new failure", { timeout: 20000 }, () => { require("node:assert").fail("new"); });`));
  const run = builderCheck(p);
  assert.equal(run.status, 0, out(run));
  assert.match(run.stdout, NOTE);
});
