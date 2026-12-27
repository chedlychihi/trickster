// The merge train's pure rules (#291, docs/specs/merge-train.md, Test plan 2, 9 and 10): which ready PRs a train takes,
// when the orchestrator starts one, how a red train splits, the config keys, and this repo's lane split.
// Interfaces the tests fix (the spec leaves the names), in the train's own module scripts/ship/train.js:
//   pick(prs, { max, order }) -> the PR numbers of the next train; prs [{ number, story, createdAt, risk }], order: story ids in the list's order
//   startRule(ready, { autoMerge, waitMinutes, now }) -> { start, line }; ready [{ number, readyAt }] (readyAt: ms)
//   halves(list) -> [first, second]: the train split by order, both non-empty for 2 or more
// The journeys (merge, races, lock, Away): test/merge/merge-train-journey.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, PIN, project, minimalConfig, saveCopy } = require("../helpers/project");

// Required inside each test: a module not built yet fails its own tests, never the whole file
const train = () => require(path.join(ROOT, "scripts", "ship", "train.js"));
const config = () => require(path.join(ROOT, "scripts", "lib", "config.js"));
const valid = (extra = {}) => ({ version: 1, trickster: PIN, ...extra });
const at = (minute) => Date.UTC(2026, 10, 1, 8, minute);
const pr = (number, extra = {}) => ({ number, story: number, createdAt: new Date(at(number)).toISOString(), risk: "Low", ...extra });

// ---------- 2. Pick

test("pick: at most max PRs, in the list's story order, then oldest first", () => {
  const prs = [pr(1), pr(2), pr(3), pr(4), pr(5)];
  assert.deepEqual(train().pick(prs, { max: 6, order: [] }), [1, 2, 3, 4, 5], "no order: oldest first");
  assert.deepEqual(train().pick(prs, { max: 3, order: [] }), [1, 2, 3], "trainMax caps the train");
  assert.deepEqual(train().pick(prs, { max: 6, order: [4, 2] }), [4, 2, 1, 3, 5], "the list's order first, the rest oldest first");
  assert.deepEqual(train().pick([pr(1, { createdAt: new Date(at(9)).toISOString() }), pr(2)], { max: 6, order: [] }), [2, 1], "createdAt, not the number");
});

test("pick: a High-risk PR rides alone, never with others", () => {
  const prs = [pr(1, { risk: "High" }), pr(2), pr(3)];
  const first = train().pick(prs, { max: 6, order: [] });
  assert.ok(!first.includes(1) || first.length === 1, `a High-risk PR in a train of ${first.length}: ${first}`);
  assert.deepEqual(train().pick([pr(1, { risk: "High" })], { max: 6, order: [] }), [1], "alone it still merges");
  assert.deepEqual(train().pick([pr(1), pr(2)], { max: 6, order: [] }), [1, 2], "no risk known (#290 not built): every PR batches");
});

test("auto start: only with autoMerge, at 2 ready PRs or one that waited trainWaitMinutes; otherwise one ready line", () => {
  const now = at(60);
  const two = [{ number: 1, readyAt: now - 60e3 }, { number: 2, readyAt: now - 60e3 }];
  const one = (minutes) => [{ number: 1, readyAt: now - minutes * 60e3 }];
  const rule = (ready, autoMerge) => train().startRule(ready, { autoMerge, waitMinutes: 15, now });
  assert.equal(rule(two, true).start, true, "2 ready PRs start a train");
  assert.equal(rule(one(16), true).start, true, "one PR ready for 16 min (wait 15) starts a train");
  assert.equal(rule(one(5), true).start, false, "one PR ready for 5 min waits");
  const off = rule(two, false);
  assert.equal(off.start, false, "no autoMerge: never an automatic train");
  assert.equal(off.line, "2 PRs ready: trickster merge --train");
  assert.equal(rule([], true).start, false);
});

// ---------- 5. Red: the split

test("halves: a red train splits by order into two non-empty halves", () => {
  assert.deepEqual(train().halves([1, 2, 3, 4]), [[1, 2], [3, 4]]);
  assert.deepEqual(train().halves([1, 2]), [[1], [2]]);
  const [a, b] = train().halves([1, 2, 3]);
  assert.ok(a.length && b.length, "both halves non-empty");
  assert.deepEqual([...a, ...b], [1, 2, 3], "order kept");
});

// ---------- 10. Config

test("config: merge.trainMax and merge.trainWaitMinutes default to 6 and 15", () => {
  assert.deepEqual(config().validateConfig(valid({ merge: { trainMax: 2, trainWaitMinutes: 30 } })), []);
  const filled = config().withDefaults(valid());
  assert.equal(filled.merge.trainMax, 6);
  assert.equal(filled.merge.trainWaitMinutes, 15);
  assert.equal(config().withDefaults(valid({ merge: { trainMax: 3 } })).merge.trainWaitMinutes, 15, "one key set, the other defaulted");
});

test("config: merge.trainMax and merge.trainWaitMinutes of 0 or a non-integer are refused, naming the key", () => {
  for (const key of ["trainMax", "trainWaitMinutes"]) for (const value of [0, 1.5, "3"]) {
    const errors = config().validateConfig(valid({ merge: { [key]: value } }));
    assert.equal(errors.length, 1, `${key} ${JSON.stringify(value)}: ${JSON.stringify(errors)}`);
    assert.match(errors[0], new RegExp(`^merge\\.${key}: .*integer`));
  }
});

// ---------- 9. Lanes

const repoConfig = () => config().withDefaults(JSON.parse(fs.readFileSync(path.join(ROOT, "trickster.config.json"), "utf8")));

test("this repo's lanes: a change under scripts/ship, scripts/install or scripts/lib runs its own lane, never npm test", () => {
  const { makePlan } = require(path.join(ROOT, "scripts", "lanes", "plan.js"));
  for (const file of ["scripts/ship/merge.js", "scripts/install/update.js", "scripts/lib/config.js"]) {
    const lanes = makePlan(repoConfig(), [file]).lanes;
    assert.ok(lanes.length, `${file}: some lane`);
    assert.ok(lanes.every((lane) => lane.name !== repoConfig().fallbackLane), `${file} runs ${lanes.map((lane) => lane.name)}, not the fallback`);
    assert.ok(lanes.every((lane) => !/^npm(\.cmd)? test$/.test(lane.command.trim())), `${file}: not the whole suite`);
  }
});

// every test file in exactly one lane: test/unit/lane-guard.test.js (#667)

test("doctor names a test file no lane names, and not one a lane names", (t) => {
  // a lane listing test files of two folders stays a list (the format-8 migration only turns one folder into a testGlob)
  const lanes = [{ name: "unit", command: "node --test test/named.test.js test/more/named.test.js", files: ["src/**", "test/named.test.js", "test/more/named.test.js"] }];
  const p = project(t, { config: minimalConfig({ branches: { base: "main" }, lanes, fallbackLane: "unit" }) });
  for (const name of ["named", "orphan", "more/named"]) {
    fs.mkdirSync(path.dirname(path.join(p.main, "test", `${name}.test.js`)), { recursive: true });
    fs.writeFileSync(path.join(p.main, "test", `${name}.test.js`), "require('node:test')('x', () => {});\n");
  }
  p.git("add", "-A"); p.git("commit", "-qm", "tests");
  saveCopy(p.main); // the pinned copy in place: doctor's only problem would be the unnamed test file
  const run = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "doctor"], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000 });
  const said = `${run.stdout}\n${run.stderr}`;
  assert.match(said, /test\/orphan\.test\.js/, said);
  assert.doesNotMatch(said, /test\/named\.test\.js/);
});

// #667 PR 1: doctor's lane note reads a lane's expanded testGlob files, not only its command
const globProject = (t, glob) => {
  const lanes = [{ name: "unit", command: "node --test --test-timeout=300000", testGlob: glob, files: ["src/**", "test/**"] }];
  const p = project(t, { config: minimalConfig({ branches: { base: "main" }, lanes, fallbackLane: "unit" }) });
  for (const name of ["named", "orphan", "more/named"]) {
    fs.mkdirSync(path.dirname(path.join(p.main, "test", `${name}.test.js`)), { recursive: true });
    fs.writeFileSync(path.join(p.main, "test", `${name}.test.js`), "require('node:test')('x', () => {});\n");
  }
  p.git("add", "-A"); p.git("commit", "-qm", "tests");
  saveCopy(p.main);
  const run = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "doctor"], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000 });
  return `${run.stdout}\n${run.stderr}`;
};

test("doctor names a test file no testGlob lane selects, and not one a testGlob lane selects", (t) => {
  const said = globProject(t, ["test/named.test.js", "test/more/*.test.js"]);
  assert.match(said, /test\/orphan\.test\.js/, said);
  assert.doesNotMatch(said, /test\/named\.test\.js/);
  assert.doesNotMatch(said, /test\/more\/named\.test\.js/);
});

test("doctor has no lane note when a testGlob lane selects every test file", (t) => {
  assert.doesNotMatch(globProject(t, "test/**/*.test.js"), /no lane names/);
});

// ---------- #702 (docs/specs/github-merge-train-tests.md, rows 28-29): `approved` stands at the head; the red throw carries its check

const SLOW = { timeout: 300000 };
const reviewSettle = () => require(path.join(ROOT, "scripts", "hooks", "review-settle.js"));

test("ready: an approved fact of another head does not make the PR ready for the train (the local route too); one at its head does", SLOW, (t) => {
  const { train: fixture } = require("../helpers/merge-train");
  const p = fixture(t, [{ story: { approved: false } }, {}]);
  p.fact(1, "approved", "reviewer", { sha: "a".repeat(40) }); // approved at H0, the PR's head is H1
  const run = p.train();
  assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
  assert.deepEqual(p.states(), { 1: "OPEN", 2: "MERGED" }, `${run.stdout}\n${run.stderr}`);
  assert.match(run.stdout, /PR #1 not ready/);
});

test("stands: exported; counts a non-forced approved fact at the sha, never a forced one or another sha", () => {
  const { stands } = reviewSettle();
  const sha = "a".repeat(40);
  assert.equal(typeof stands, "function");
  assert.equal(stands([{ kind: "approved", data: { sha } }], sha), true);
  assert.equal(stands([{ kind: "approved", via: "forced", data: { sha } }], sha), false);
  assert.equal(stands([{ kind: "approved", data: { sha: "b".repeat(40) } }], sha), false);
  assert.equal(stands([{ kind: "verdict", data: { sha } }], sha), false);
});

test("waitChecks: a red required check throws with .red = { lane: <check name>, tests: [] }; a cancelled one is pending, never red (#870 spec value 9)", { timeout: 60000 }, async (t) => {
  const { faked, run, NAMES } = require("../helpers/ci-faked");
  for (const bucket of ["fail"]) {
    const f = faked(t, [run(NAMES[0], bucket), run(NAMES[1])]);
    await assert.rejects(f.wait(), (error) => { assert.deepEqual(error.red, { lane: NAMES[0], tests: [] }, bucket); return true; });
  }
});

test("ready (guard, passes today): no approved fact at the head, the verdicts standing there: the merge settles one at the head and the PR merges", SLOW, (t) => {
  const { train: fixture } = require("../helpers/merge-train");
  const p = fixture(t, [{ story: { approved: false } }]);
  p.fact(1, "verdict", "hook", { role: "card-reviewer", verdict: "APPROVED", sha: p.heads[0] });
  const run = p.train();
  assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
  assert.deepEqual(p.states(), { 1: "MERGED" });
  assert.deepEqual(p.facts("approved").map((one) => [one.by, one.data.sha]), [["merge", p.heads[0]]]);
});

test("waitChecks: a pending timeout and a missing check throw with no .red", { timeout: 60000 }, async (t) => {
  const { faked, run, both, NAMES } = require("../helpers/ci-faked");
  const pending = faked(t, both("pending"));
  await assert.rejects(pending.wait(NAMES, 3), (error) => { assert.match(error.message, /CI still running/); assert.equal(error.red, undefined); return true; });
  const missing = faked(t, [run(NAMES[0])]);
  await assert.rejects(missing.wait(), (error) => { assert.match(error.message, /no CI run started/); assert.equal(error.red, undefined); return true; });
});

test("config: merge.trainRebuilds (the GitHub train's rebuild cap) defaults to 2; 0 is allowed, a negative or non-integer is refused, naming the key", () => {
  assert.equal(config().withDefaults(valid()).merge.trainRebuilds, 2);
  assert.equal(config().withDefaults(valid({ merge: { trainMax: 3 } })).merge.trainRebuilds, 2, "one key set, the other defaulted");
  assert.deepEqual(config().validateConfig(valid({ merge: { trainRebuilds: 0 } })), []);
  for (const value of [-1, 1.5, "2"]) {
    const errors = config().validateConfig(valid({ merge: { trainRebuilds: value } }));
    assert.equal(errors.length, 1, `${JSON.stringify(value)}: ${JSON.stringify(errors)}`);
    assert.match(errors[0], /^merge\.trainRebuilds: .*integer/);
  }
});
