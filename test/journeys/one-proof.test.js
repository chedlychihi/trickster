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

const T = { timeout: 180000 };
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
function building(t, builderCheck, { ci = "github", approved = true } = {}) {
  const p = parallel(t, { template: templates, prGate: { ci, requiredChecks: NAMES }, fallbackLane: "unit",
    lanes: [{ name: "unit", command: UNIT, files: ["test/**", "B/**"] }], work: { profiles: { normal: { builderCheck } } } });
  p.story({ files: ["B/only.txt", "test/changed.test.js", "test/added.test.js"], branch: "feature/x", tree: false });
  p.land({ "test/kept.test.js": counted("kept"), "test/changed.test.js": counted("changed") });
  p.git("merge", "-q", "--ff-only", "landing");
  gitIn(p.wt, "merge", "-q", "--ff-only", "landing");
  p.commit("B/only.txt", "story work é\n");
  p.commit("test/changed.test.js", `${counted("changed")}// changed\n`);
  p.commit("test/added.test.js", counted("added"));
  fs.rmSync(path.join(p.trust, "approvals.json"), { force: true });
  if (approved) approval.record(p.trust, UNIT);
  p.env = { ...p.env, TRICKSTER_AGENT: "", CLAUDECODE: "", CLAUDE_PROJECT_DIR: p.main };
  p.check = () => { const done = p.run("check", ["--no-post", "--story", "1"]); return { status: done.status, out: p.say(done) }; };
  return p;
}

test("builderCheck new runs only the test files the branch added or changed, and writes the green row", T, (t) => {
  const p = building(t, "new");
  const done = p.check();
  assert.equal(done.status, 0, done.out);
  assert.deepEqual(counts(p), { kept: 0, changed: 1, added: 1 });
  assert.ok(greenAtHead(p), `the built fact's proof: ${JSON.stringify(rows(p))}`);
});

test("builderCheck none runs no test and says so", T, (t) => {
  const p = building(t, "none");
  const done = p.check();
  assert.equal(done.status, 0, done.out);
  assert.match(done.out, /none/i);
  assert.deepEqual(counts(p), { kept: 0, changed: 0, added: 0 });
});

test("without CI, new and none act as touched and the output names prGate.ci", { timeout: 360000 }, async (t) => {
  for (const value of ["new", "none"]) await t.test(value, T, (t) => {
    const p = building(t, value, { ci: "local" });
    const done = p.check();
    assert.equal(done.status, 0, done.out);
    assert.deepEqual(counts(p), { kept: 1, changed: 1, added: 0 }, "the selected lane in full");
    assert.match(done.out, /prGate\.ci/);
    assert.ok(greenAtHead(p));
  });
});

test("builderCheck new with an unapproved runner runs nothing and is never green", T, (t) => {
  const p = building(t, "new", { approved: false });
  const done = p.check();
  assert.match(done.out, /unapproved|not run/i);
  assert.deepEqual(counts(p), { kept: 0, changed: 0, added: 0 });
  assert.ok(!greenAtHead(p), JSON.stringify(rows(p)));
});

// --- value 2: collect --------------------------------------------------------------------------------------------------

/** a done Codex job; lanes `unit` (test/old.test.js) and `extra` count their runs outside the job's clones, as does the job's own test */
function collecting(t, builderCheck, ci = "github") {
  const extra = `"${process.execPath}" extra.js`;
  const unit = testCommand("test/old.test.js");
  const p = codexFixture(t, true, "dirty", { prGate: { ci, requiredChecks: NAMES }, work: { profiles: { normal: { builderCheck } } },
    lanes: [{ name: "unit", command: unit, files: ["test/**"] }, { name: "extra", command: extra, files: ["extra/**"] }] });
  const log = (name) => path.join(p.dir, `ran ${name}.txt`);
  const mark = (name) => `require('node:fs').appendFileSync(${JSON.stringify(log(name))}, 'run\\n');\n`;
  p.ran = (name) => (fs.existsSync(log(name)) ? fs.readFileSync(log(name), "utf8").trim().split("\n").length : 0);
  put(p.main, "test/old.test.js", mark("old"));
  put(p.main, "extra.js", mark("extra"));
  p.git("add", "-A"); p.git("commit", "-qm", "counted lanes"); p.git("branch", "-f", "feature/a-1-value", "HEAD");
  approval.record(p.trust, unit);
  approval.record(p.trust, extra);
  const started = p.run(["run", "1"]);
  assert.equal(started.status, 0, started.stderr);
  const job = read(path.join(p.store.dir, "codex/1.json"));
  put(job.worktree, "test/value.test.js", `${mark("value")}require('node:assert/strict').equal(require('../value'), 42);\n`);
  p.collect = () => { const done = p.run(["collect", "1", "--yes"]); assert.equal(done.status, 0, `${done.stdout}${done.stderr}`); return read(path.join(p.store.dir, "codex/1.json")); };
  return p;
}
/** the lanes the collect saved as green at the job's head */
function saved(p, head) {
  const config = require("../../scripts/lib/config").loadConfig(p.main);
  return require("../../scripts/ship/status").greenLanes({ root: p.main, trust: p.trust, config }, head, config.lanes, { root: p.main }).map((lane) => lane.name);
}

test("on GitHub, collect under new runs the tests-failed-first stage and the job's tests, no other lane, and saves no lane", T, (t) => {
  const p = collecting(t, "new");
  const job = p.collect();
  assert.equal(job.state, "collected");
  assert.deepEqual({ value: p.ran("value"), old: p.ran("old"), extra: p.ran("extra") }, { value: 2, old: 0, extra: 0 });
  assert.deepEqual(saved(p, job.head), [], "a lane that did not run in full is not saved");
});

test("on GitHub, collect under none runs the tests-failed-first stage only", T, (t) => {
  const p = collecting(t, "none");
  const job = p.collect();
  assert.equal(job.state, "collected");
  assert.deepEqual({ value: p.ran("value"), old: p.ran("old"), extra: p.ran("extra") }, { value: 1, old: 0, extra: 0 });
});

test("without CI, collect under none still runs every lane (guard)", T, (t) => {
  const p = collecting(t, "none", "local");
  p.collect();
  assert.ok(p.ran("old") >= 1 && p.ran("extra") >= 1, `old ${p.ran("old")}, extra ${p.ran("extra")}`);
});

// --- value 2: the version commit ---------------------------------------------------------------------------------------

/** an open PR: a commit on A (green parent) and on it `files` as the head, subject "Version 1.0.1"; `jobs`: the parent's run */
function versioned(t, { files = { "package.json": { name: "shop", version: "1.0.1" }, ".claude-plugin/plugin.json": { name: "shop", version: "1.0.1" } }, jobs = NAMES.map((name) => [name, "success"]), parentText = "story work é\n" } = {}) {
  const p = parallel(t, { template: templates, prGate: { ci: "github", requiredChecks: NAMES } });
  const json = (value) => `${JSON.stringify(value, null, 2)}\n`;
  p.land({ "package.json": json({ name: "shop", version: "1.0.0" }), ".claude-plugin/plugin.json": json({ name: "shop", version: "1.0.0" }) });
  p.git("merge", "-q", "--ff-only", "landing");
  gitIn(p.wt, "merge", "-q", "--ff-only", "landing");
  const parent = p.commit("A/input.txt", parentText);
  for (const [file, value] of Object.entries(files)) put(p.wt, file, typeof value === "string" ? value : json(value));
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "Version 1.0.1");
  if (jobs) put(p.dir, "github.json.runs", JSON.stringify([{ databaseId: 1, headSha: parent, status: "completed", conclusion: jobs.every(([, result]) => result === "success") ? "success" : "failure",
    event: "pull_request", workflowName: "trickster-ci", url: "https://github.com/acme/shop/actions/runs/1", updatedAt: "2026-12-16T10:00:00Z",
    path: ".github/workflows/trickster-ci.yml", pull_requests: [{ number: 1, head: { sha: parent }, base: { ref: "main", sha: p.git("rev-parse", "origin/main").trim() } }],
    jobs: jobs.map(([name, conclusion], at) => ({ databaseId: at + 1, name, status: "completed", conclusion })) }]));
  put(p.dir, "event.json", JSON.stringify({ pull_request: { number: 1, draft: false, head: { sha: gitIn(p.wt, "rev-parse", "HEAD").trim() }, base: { ref: "main", sha: p.git("rev-parse", "origin/main").trim() } } }));
  p.env = { ...p.env, GITHUB_EVENT_NAME: "pull_request", GITHUB_REPOSITORY: "acme/shop", GITHUB_EVENT_PATH: path.join(p.dir, "event.json"), GITHUB_WORKFLOW_REF: "acme/shop/.github/workflows/trickster-ci.yml@refs/pull/1/merge", TRICKSTER_PR_DRAFT: "false", TRICKSTER_SERIAL: "", TRICKSTER_CI_SYSTEMS: "" };
  p.lanes = () => {
    const done = p.run("check", ["--plan"]);
    assert.equal(done.status, 0, p.say(done));
    return /^lanes=(.*)$/m.exec(done.stdout)[1];
  };
  return p;
}

for (const [why, edit] of [
  ["another base commit", (run) => { run.pull_requests[0].base.sha = "b".repeat(40); }],
  ["another base branch", (run) => { run.pull_requests[0].base.ref = "other"; }],
  ["another workflow with the same check names", (run) => { run.path = ".github/workflows/other.yml"; }],
  ["a push run", (run) => { run.event = "push"; }],
  ["missing base metadata", (run) => { delete run.pull_requests; }],
]) test(`the parent's green from ${why} runs the lanes`, T, (t) => {
  const p = versioned(t), file = path.join(p.dir, "github.json.runs"), runs = read(file);
  edit(runs[0]); put(p.dir, "github.json.runs", JSON.stringify(runs));
  assert.match(p.lanes(), RUNS_LANES);
});

test("a Version commit still runs cheap gates over its branch", T, (t) => {
  const p = versioned(t, { parentText: `token = "${"ghp_" + "a".repeat(30)}"\n` });
  const done = p.run("check", ["--plan"]);
  assert.equal(done.status, 1, p.say(done));
  assert.doesNotMatch(done.stdout, /^lanes=/m);
  assert.match(p.say(done), /secret|token/i);
});

test("collect reads its knob and CI guard from main and the base, never the job clone", T, (t) => {
  const p = collecting(t, "all", "local");
  const job = read(path.join(p.store.dir, "codex/1.json"));
  const config = read(path.join(job.worktree, "trickster.config.json"));
  config.work.profiles.normal.builderCheck = "none"; config.prGate.ci = "github";
  put(job.worktree, "trickster.config.json", JSON.stringify(config));
  p.collect();
  assert.ok(p.ran("old") >= 1 && p.ran("extra") >= 1);
});
const RUNS_LANES = /"A"|_all/;

test("a version-only commit on a green parent plans no lane", T, (t) => {
  assert.doesNotMatch(versioned(t).lanes(), /"A"|"B"|_all/);
});

for (const [why, options, env] of [
  ["a code change beside the version under the subject Version", { files: { "package.json": { name: "shop", version: "1.0.1" }, "A/extra.txt": "new code\n" } }],
  ["another field of a version file changed", { files: { "package.json": { name: "shop", version: "1.0.1", scripts: { test: "x" } } } }],
  ["the parent's check red on one required system", { jobs: [[NAMES[0], "success"], [NAMES[1], "failure"]] }],
  ["the parent's check missing one required system", { jobs: [[NAMES[0], "success"]] }],
  ["no run of the parent at all", { jobs: null }],
  ["GitHub's answer unreadable", {}, { FAKE_GH_RUNS_DOWN: "1" }],
  ["a draft PR", {}, { TRICKSTER_PR_DRAFT: "true" }],
]) {
  test(`the lanes run with ${why} (guard)`, T, (t) => {
    const p = versioned(t, options);
    Object.assign(p.env, env);
    assert.match(p.lanes(), RUNS_LANES);
  });
}
