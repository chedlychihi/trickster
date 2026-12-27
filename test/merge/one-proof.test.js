// #973 part A (docs/specs/faster-changes.md, values 1 and 2, journey one-proof): each builderCheck value runs exactly its
// files, without CI `new` and `none` act as `touched`, collect runs no extra lane, and a version-only commit on a green
// parent plans no lane. Real commands, a fake gh and a fake codex run by node. Choices of these tests (the spec leaves them
// open): the plan reads the parent's green with the reader the merge already uses (`gh run list` / `run view`, jobs named
// like prGate.requiredChecks); a skipped plan names no configured lane and not `_all` (`lanes=[]` or a placeholder).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { parallel } = require("../helpers/parallel-builds");
const { put, read } = require("../helpers/lanes");
const { gitIn, templateSet } = require("../helpers/project");
const { NAMES } = require("../helpers/ci-clock");
const { fixture: codexFixture, testCommand } = require("../helpers/codex");
const approval = require("../../scripts/lanes/approval");

const templates = templateSet();
test.after(() => { try { templates.check(); } finally { templates.dispose(); } });

// --- value 1: the builder's end check ----------------------------------------------------------------------------------

/** a test file that counts its runs */
const counted = (name) => `require('node:fs').appendFileSync('.trickster-count-${name}', 'run\\n');\n`;
const runs = (p, name) => { const file = path.join(p.wt, `.trickster-count-${name}`); return fs.existsSync(file) ? fs.readFileSync(file, "utf8").trim().split("\n").length : 0; };
const counts = (p) => Object.fromEntries(["kept", "changed", "added"].map((name) => [name, runs(p, name)]));
const UNIT = testCommand("test/kept.test.js", "test/changed.test.js");
const rows = (p) => (fs.existsSync(path.join(p.state, "runs.jsonl")) ? fs.readFileSync(path.join(p.state, "runs.jsonl"), "utf8").trim().split("\n").map(JSON.parse) : []).filter((row) => row.kind === "check");
const greenAtHead = (p) => rows(p).some((row) => row.status === "green" && String(row.story) === "1" && row.sha === gitIn(p.wt, "rev-parse", "HEAD").trim());

/** story #1 on feature/x: it changes B/only.txt and test/changed.test.js and adds test/added.test.js (in no lane command) */
function building(t, builderCheck, { ci = "github", approved = true, command = UNIT, added = counted("added") } = {}) {
  const p = parallel(t, { template: templates, prGate: { ci, requiredChecks: NAMES }, fallbackLane: "unit",
    lanes: [{ name: "unit", command, files: ["test/**", "B/**"] }], work: { profiles: { normal: { builderCheck, builderCheckOn: "pc" } } } });
  p.story({ files: ["B/only.txt", "test/changed.test.js", "test/added.test.js"], branch: "feature/x", tree: false });
  p.land({ "test/kept.test.js": counted("kept"), "test/changed.test.js": counted("changed"), "run.js": "for (const f of require('node:fs').readdirSync('test')) require('./test/' + f);\n" });
  p.git("merge", "-q", "--ff-only", "landing");
  gitIn(p.wt, "merge", "-q", "--ff-only", "landing");
  p.commit("B/only.txt", "story work é\n");
  p.commit("test/changed.test.js", `${counted("changed")}// changed\n`);
  p.commit("test/added.test.js", added);
  fs.rmSync(path.join(p.trust, "approvals.json"), { force: true });
  if (approved) approval.record(p.trust, command);
  p.env = { ...p.env, TRICKSTER_AGENT: "", CLAUDECODE: "", CLAUDE_PROJECT_DIR: p.main };
  p.check = () => { const done = p.run("check", ["--no-post", "--story", "1"]); return { status: done.status, out: p.say(done) }; };
  return p;
}

test("builderCheck new runs only the test files the branch added or changed, and writes the green row", { timeout: 180000 }, (t) => {
  const p = building(t, "new");
  const done = p.check();
  assert.equal(done.status, 0, done.out);
  assert.deepEqual(counts(p), { kept: 0, changed: 1, added: 1 });
  assert.ok(greenAtHead(p), `the built fact's proof: ${JSON.stringify(rows(p))}`);
});

test("builderCheck none runs no test and says so", { timeout: 180000 }, (t) => {
  const p = building(t, "none");
  const done = p.check();
  assert.equal(done.status, 0, done.out);
  assert.match(done.out, /none/i);
  assert.deepEqual(counts(p), { kept: 0, changed: 0, added: 0 });
});

test("without CI, new and none act as touched and the output names prGate.ci", { timeout: 360000 }, async (t) => {
  for (const value of ["new", "none"]) await t.test(value, { timeout: 180000 }, (t) => {
    const p = building(t, value, { ci: "local" });
    const done = p.check();
    assert.equal(done.status, 0, done.out);
    assert.deepEqual(counts(p), { kept: 1, changed: 1, added: 0 }, "the selected lane in full");
    assert.match(done.out, /prGate\.ci/);
    assert.ok(greenAtHead(p));
  });
});

test("builderCheck new with an unapproved runner runs nothing and is never green", { timeout: 180000 }, (t) => {
  const p = building(t, "new", { approved: false });
  const done = p.check();
  assert.match(done.out, /unapproved|not run/i);
  assert.deepEqual(counts(p), { kept: 0, changed: 0, added: 0 });
  assert.ok(!greenAtHead(p), JSON.stringify(rows(p)));
});

test("builderCheck new acts as touched and says why when the lane is no node --test runner", { timeout: 180000 }, (t) => {
  const p = building(t, "new", { command: `"${process.execPath}" run.js` });
  const done = p.check();
  assert.equal(done.status, 0, done.out);
  assert.deepEqual(counts(p), { kept: 1, changed: 1, added: 1 }, "the lane in full");
  assert.match(done.out, /acts as touched/);
  assert.ok(greenAtHead(p));
});

test("builderCheck new acts as touched when a changed test file is outside test/", { timeout: 180000 }, (t) => {
  const p = building(t, "new");
  p.commit("spec/other.test.js", "// outside test/\n");
  const done = p.check();
  assert.equal(done.status, 0, done.out);
  assert.deepEqual(counts(p), { kept: 1, changed: 1, added: 0 });
  assert.match(done.out, /acts as touched.*spec\/other\.test\.js/);
});

test("builderCheck new holds a heavy slot while its test files run", { timeout: 180000 }, (t) => {
  const locks = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "slots é "));
  t.after(() => { try { fs.rmSync(locks, { recursive: true, force: true, maxRetries: 5 }); } catch { /* cleanup never throws */ } });
  const p = building(t, "new", { added: `require('node:fs').writeFileSync('.trickster-count-slots', require('node:fs').readdirSync(${JSON.stringify(locks)}).join());\n` });
  p.env.TRICKSTER_LOCKS_DIR = locks;
  const done = p.check();
  assert.equal(done.status, 0, done.out);
  assert.match(fs.readFileSync(path.join(p.wt, ".trickster-count-slots"), "utf8"), /heavy-1\.json/);
});

// --- value 2: collect --------------------------------------------------------------------------------------------------

/** a done Codex job; lanes `unit` (test/old.test.js) and `extra` count their runs outside the job's clones, as does the job's own test */
function collecting(t, builderCheck, ci = "github", { affected = false } = {}) {
  const extra = `"${process.execPath}" extra.js`;
  const unit = affected ? testCommand("test/old.test.js", "test/uses.test.js") : testCommand("test/old.test.js");
  const p = codexFixture(t, true, "dirty", { prGate: { ci, requiredChecks: NAMES }, work: { profiles: { normal: { builderCheck } } },
    lanes: affected ? [{ name: "unit", command: unit, files: ["value.js"] }] : [{ name: "unit", command: unit, files: ["test/**"] }, { name: "extra", command: extra, files: ["extra/**"] }] });
  const log = (name) => path.join(p.dir, `ran ${name}.txt`);
  const mark = (name) => `require('node:fs').appendFileSync(${JSON.stringify(log(name))}, 'run\\n');\n`;
  p.ran = (name) => (fs.existsSync(log(name)) ? fs.readFileSync(log(name), "utf8").trim().split("\n").length : 0);
  put(p.main, "test/old.test.js", mark("old"));
  put(p.main, "extra.js", mark("extra"));
  if (affected) put(p.main, "test/uses.test.js", `${mark("uses")}require('../value');\n`);
  p.git("add", "-A"); p.git("commit", "-qm", "counted lanes");
  p.git("switch", "-q", "-c", "scratch"); put(p.main, "test/branch.test.js", mark("branch"));
  p.git("add", "-A"); p.git("commit", "-qm", "a test of the branch only"); p.git("branch", "-f", "feature/a-1-value", "HEAD"); p.git("switch", "-q", "main");
  approval.record(p.trust, unit);
  approval.record(p.trust, extra);
  const started = p.run(["run", "1"]);
  assert.equal(started.status, 0, started.stderr);
  const job = read(path.join(p.store.dir, "codex/1.json"));
  put(job.worktree, "test/value.test.js", `${mark("value")}require('node:assert/strict').equal(require('../value'), 42);\n`);
  p.collect = () => { const done = p.run(["collect", "1", "--yes"]); assert.equal(done.status, 0, `${done.stdout}${done.stderr}`); return read(path.join(p.store.dir, "codex/1.json")); };
  return p;
}
test("collect under new finds the branch's tests from the source repo's base, not the job clone's forged one", { timeout: 180000 }, (t) => {
  const p = collecting(t, "new");
  const job = read(path.join(p.store.dir, "codex/1.json"));
  gitIn(job.worktree, "update-ref", "refs/heads/main", job.base);
  p.collect();
  assert.equal(p.ran("branch"), 2); // before the job, as the baseline of codex/excused.js, and after it
});

test("collect with no lane and no test passes without running anything", { timeout: 180000 }, (t) => {
  const p = codexFixture(t, true, "dirty", { lanes: [] });
  p.store.change((list) => require("../../scripts/story/stories").setStory(list, 1, { kind: "chore" }));
  assert.equal(p.run(["run", "1"]).status, 0);
  const job = read(path.join(p.store.dir, "codex/1.json"));
  fs.rmSync(path.join(job.worktree, "test/value.test.js"));
  const done = p.run(["collect", "1", "--yes"]);
  assert.equal(done.status, 0, `${done.stdout}${done.stderr}`);
});

test("on GitHub, collect under related runs only the affected test files of a lane", { timeout: 180000 }, (t) => {
  const p = collecting(t, "related", "github", { affected: true });
  p.collect();
  assert.deepEqual({ old: p.ran("old"), uses: p.ran("uses") }, { old: 0, uses: 1 });
});

/** the lanes the collect saved as green at the job's head */
function saved(p, head) {
  const config = require("../../scripts/lib/config").loadConfig(p.main);
  return require("../../scripts/ship/status").greenLanes({ root: p.main, trust: p.trust, config }, head, config.lanes, { root: p.main }).map((lane) => lane.name);
}

test("on GitHub, collect under new runs the tests-failed-first stage and the job's tests, no other lane, and saves no lane", { timeout: 180000 }, (t) => {
  const p = collecting(t, "new");
  const job = p.collect();
  assert.equal(job.state, "collected");
  assert.deepEqual({ value: p.ran("value"), old: p.ran("old"), extra: p.ran("extra") }, { value: 2, old: 0, extra: 0 });
  assert.deepEqual(saved(p, job.head), [], "a lane that did not run in full is not saved");
});

test("on GitHub, collect under none runs the tests-failed-first stage only", { timeout: 180000 }, (t) => {
  const p = collecting(t, "none");
  const job = p.collect();
  assert.equal(job.state, "collected");
  assert.deepEqual({ value: p.ran("value"), old: p.ran("old"), extra: p.ran("extra") }, { value: 1, old: 0, extra: 0 });
});

test("without CI, collect under none still runs every lane (guard)", { timeout: 180000 }, (t) => {
  const p = collecting(t, "none", "local");
  p.collect();
  assert.ok(p.ran("old") >= 1 && p.ran("extra") >= 1, `old ${p.ran("old")}, extra ${p.ran("extra")}`);
});

test("collect reads its knob and CI guard from main and the base, never the job clone", { timeout: 180000 }, (t) => {
  const p = collecting(t, "all", "local");
  const job = read(path.join(p.store.dir, "codex/1.json"));
  const config = read(path.join(job.worktree, "trickster.config.json"));
  config.work.profiles.normal.builderCheck = "none"; config.prGate.ci = "github";
  put(job.worktree, "trickster.config.json", JSON.stringify(config));
  p.collect();
  assert.ok(p.ran("old") >= 1 && p.ran("extra") >= 1);
});
