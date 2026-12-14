// #677 part 2b (docs/specs/gates-read-profile-parts.md, A6, A7; gates-read-profile.md G1, G2, the `check --light` row;
// rows "Part 2b" of gates-read-profile-tests.md): on the GitHub route `check --light` runs the affected subset, and a
// narrowed run is never a lane green. What ran is read from the lane tests' own log, never from a printed command.
// Interface chosen by these tests: `affected.profile` of a checks.json entry is the profile's name.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("../helpers/project");
const { journey, edit } = require("../helpers/affected");
const { put } = require("../helpers/lanes");
const { NAMES } = require("../helpers/ci-clock");
const Status = require("../../scripts/ship/status");

const T = { timeout: 300000 };
const GITHUB = { ci: "github", requiredChecks: NAMES };
const github = (t, options) => journey(t, { prGate: GITHUB, ...options });
const LIB = ["a", "b", "c", "d", "e"].map((name) => `${name}.test.js`);
const green = (p, args) => { const run = p.light(args); assert.equal(run.status, 0, run.out); return run.out; };

test("a change to one leaf module runs only the test files that reach it, and the block no longer says plan only", T, (t) => {
  const p = github(t);
  p.commit(edit("src/lib/one.js"));
  const out = green(p);
  assert.deepEqual(p.took(), ["a.test.js"], out);
  assert.doesNotMatch(out, /plan only/);
});

test("a narrowed testGlob lane runs only its planned files", T, (t) => {
  const p = github(t, { glob: true });
  p.commit(edit("src/web/page.js"));
  const out = green(p);
  assert.deepEqual(p.took(), ["f.test.js"], out);
});

test("a risky profile's local full runs as affected on the GitHub route", T, (t) => {
  const p = github(t);
  put(p.trust, "profile.json", JSON.stringify({ clone: "strict" }));
  p.commit(edit("src/lib/one.js"));
  const out = green(p);
  assert.match(out, /^profile: strict .*local full/m);
  assert.deepEqual(p.took(), ["a.test.js"], out);
});

test("an unapproved lane is red before a narrowed run starts any file (guard)", T, (t) => {
  const p = github(t);
  p.noApprovals();
  p.commit(edit("src/lib/one.js"));
  const run = p.light();
  assert.equal(run.status, 1, run.out);
  assert.match(run.out, /approve/i);
  assert.deepEqual(p.took(), []);
});

test("with lane.cache on, a file already green is dropped and the files left out are not marked green", T, (t) => {
  const p = github(t, { cache: true });
  p.commit(edit("src/lib/one.js"));
  green(p);
  assert.deepEqual(p.took(), ["a.test.js"]);
  green(p);
  assert.deepEqual(p.took(), [], "the second narrowed run reuses a's green");
  green(p, []);
  assert.deepEqual(p.took(), LIB.slice(1), "a plain check runs what no run has proven yet");
});

test("a narrowed green lane is not saved when it ends; a lane run in full in the same run is", T, (t) => {
  const p = github(t);
  const sha = p.commit({ ...edit("src/lib/one.js", "tool/t.js"), "src/web/notes.md": "two" });
  p.flag("red"); // the last lane is red, so the final save never happens: only each lane's own save is left
  const run = p.light();
  assert.equal(run.status, 1, run.out);
  assert.deepEqual(p.took(), ["a.test.js", "f.test.js", "g.test.js"], run.out);
  assert.deepEqual(p.entry(sha)?.lanes, ["web"]);
});

test("a narrowed green is saved as narrowed, never complete, with its files and only the lanes run in full", T, (t) => {
  const p = github(t);
  const sha = p.commit({ ...edit("src/lib/one.js"), "src/web/notes.md": "two" });
  green(p);
  const entry = p.entry(sha);
  assert.equal(entry?.narrowed, true, JSON.stringify(entry));
  assert.equal(entry.complete, false);
  assert.equal(entry.affected.profile, "standard");
  assert.deepEqual(entry.affected.lanes.lib, ["test/lib/a.test.js"]);
  assert.deepEqual(entry.lanes, ["web"]);
  assert.deepEqual(Object.keys(entry.laneKeys), ["web"]);
});

test("no status is posted after a narrowed green, by check --light or by ship", T, (t) => {
  const p = github(t);
  p.commit(edit("src/lib/one.js"));
  green(p);
  const shipped = p.run("ship", p.args);
  assert.equal(shipped.status, 0, p.say(shipped));
  assert.deepEqual(p.posted(), []);
});

test("check --light with every selected lane run in full is complete and posts the status (guard)", T, (t) => {
  const p = github(t);
  const sha = p.commit({ "src/web/notes.md": "two" });
  green(p);
  assert.equal(p.entry(sha).complete, true);
  assert.equal(p.entry(sha).narrowed, undefined);
  assert.equal(p.posted().length, 1);
});

test("a red lane at the head and uncertify each clear a narrowed green", T, (t) => {
  const p = github(t);
  const sha = p.commit(edit("src/lib/one.js"));
  const ctx = { root: p.wt, trust: p.trust, config: {} };
  green(p);
  assert.equal(p.entry(sha)?.narrowed, true);
  const saved = fs.readFileSync(p.checksFile, "utf8");
  for (const [name, clear] of [["invalidate", () => Status.invalidate(ctx, sha, [p.lanesOf("lib")])], ["uncertify", () => Status.uncertify(ctx, sha)]]) {
    fs.writeFileSync(p.checksFile, saved);
    clear();
    assert.deepEqual([p.entry(sha)?.narrowed, p.entry(sha)?.affected], [undefined, undefined], name);
  }
});

test("a narrowed save keeps the full certificate the head already has", T, (t) => {
  const p = github(t);
  const sha = p.commit(edit("src/lib/one.js"));
  green(p, []);
  Status.save({ root: p.wt, trust: p.trust, config: {} }, sha, [], { complete: false, affected: { profile: "quick", lanes: {} } });
  assert.deepEqual([p.entry(sha).complete, p.entry(sha).narrowed], [true, undefined]);
});

test("a narrowed entry is no lane green: the next plain check runs the lane in full", T, (t) => {
  const p = github(t);
  p.commit(edit("src/lib/one.js"));
  green(p);
  assert.deepEqual(p.took(), ["a.test.js"]);
  green(p, []);
  assert.deepEqual(p.took(), LIB);
});

test("a partial save at the same head keeps the narrowed run's affected files", T, (t) => {
  const p = github(t);
  const sha = p.commit(edit("src/lib/one.js"));
  green(p);
  const before = p.entry(sha)?.affected;
  assert.ok(before, "the narrowed entry holds affected");
  Status.save({ root: p.wt, trust: p.trust, config: {} }, sha, [p.lanesOf("web")], { complete: false });
  assert.deepEqual(p.entry(sha).affected, before);
});

test("check, check --lane, check --all and check --no-post run the lane in full on the GitHub route (guard)", T, (t) => {
  const p = github(t);
  p.commit(edit("src/lib/one.js"));
  for (const args of [["--no-post"], ["--lane", "lib"], ["--all"], []]) {
    fs.rmSync(p.checksFile, { force: true, maxRetries: 10, retryDelay: 200 });
    green(p, args);
    const ran = p.took();
    assert.deepEqual(ran.filter((name) => LIB.includes(name)), LIB, `check ${args.join(" ")}`);
  }
});

test("check --light --no-post runs only the affected files, saves nothing and posts nothing", T, (t) => {
  const p = github(t);
  const sha = p.commit(edit("src/lib/one.js"));
  const out = green(p, ["--light", "--no-post"]);
  assert.deepEqual(p.took(), ["a.test.js"], out);
  assert.deepEqual([p.entry(sha), p.posted()], [undefined, []]);
});

test("a checkout config that names another base branch on the GitHub route does not narrow", T, (t) => {
  const p = journey(t);
  const config = JSON.parse(fs.readFileSync(path.join(p.wt, "trickster.config.json"), "utf8"));
  Object.assign(config.prGate, GITHUB);
  config.branches = { ...config.branches, base: "other" };
  p.commit({ "trickster.config.json": JSON.stringify(config) });
  gitIn(p.wt, "push", "-q", "origin", "HEAD:refs/heads/other");
  p.commit(edit("src/lib/one.js"));
  const out = green(p);
  assert.deepEqual(p.took(), LIB, out);
});

test("on the local route check --light runs the selected lanes in full, saves them and posts (guard)", T, (t) => {
  const p = journey(t);
  const sha = p.commit(edit("src/lib/one.js"));
  green(p);
  assert.deepEqual(p.took(), LIB);
  assert.deepEqual([p.entry(sha).complete, p.entry(sha).narrowed, p.entry(sha).lanes], [true, undefined, ["lib"]]);
  assert.equal(p.posted().length, 1);
});

test("quick on the GitHub route runs no lane and saves a narrowed entry, with no status", T, (t) => {
  const p = github(t);
  put(p.trust, "profile.json", JSON.stringify({ clone: "quick" }));
  const sha = p.commit(edit("src/lib/one.js"));
  green(p);
  assert.deepEqual(p.took(), []);
  assert.equal(p.entry(sha)?.narrowed, true);
  assert.equal(p.entry(sha).complete, false);
  assert.equal(p.entry(sha).affected.profile, "quick");
  assert.deepEqual(p.posted(), []);
});

test("quick still refuses a change the cheap gates refuse (guard)", T, (t) => {
  const p = github(t);
  put(p.trust, "profile.json", JSON.stringify({ clone: "quick" }));
  const sha = p.commit({ ".env": "KEY=1\n" });
  const run = p.light();
  assert.equal(run.status, 1, run.out);
  assert.match(run.out, /env-file/);
  assert.equal(p.entry(sha), undefined);
});

test("a source changed while the narrowed lanes run stops the check and saves nothing (guard)", T, (t) => {
  const p = github(t);
  const sha = p.commit(edit("src/lib/one.js"));
  p.flag("touch");
  const run = p.light();
  assert.equal(run.status, 1, run.out);
  assert.match(run.out, /check source changed while running \(src\/lib\/data\.json\); run check again/);
  assert.equal(p.entry(sha), undefined);
});

// #663: what moved is named: HEAD when the commit changed, at most 5 files, the rest counted
test("changedText names HEAD when it moved and at most 5 files, counting the rest", () => {
  const { changedText } = require("../../scripts/lanes/changed-text");
  assert.equal(changedText({ sha: "a", dirty: "" }, { sha: "b", dirty: "" }), "HEAD");
  assert.equal(changedText({ sha: "a", dirty: " M x.js" }, { sha: "b", dirty: " M x.js\n?? y.js" }), "HEAD, y.js");
  const many = Array.from({ length: 7 }, (_, i) => `?? f${i}.js`).join("\n");
  assert.equal(changedText({ sha: "a", dirty: "" }, { sha: "a", dirty: many }), "f0.js, f1.js, f2.js, f3.js, f4.js, +2 more");
});
