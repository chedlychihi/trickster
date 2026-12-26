// #888 (docs/specs/collect-overlap-gaps.md, rows 1-6): collect takes a job branch whose only new commits are clean merges of the
// base, and a red job whose final tests now pass. Fake codex only; the job clone and every temp folder have spaces and non-ASCII letters.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("../helpers/project");
const { put, read } = require("../helpers/lanes");
const { fixture } = require("../helpers/codex");
const { commitHook, flat, WHY } = require("../helpers/commit-hook");

const T = { timeout: 240000 };
const HOLD = /Job HEAD moved since start; review its commits before collection/;

/** A done job (value.js = 42 in its clone) and the helpers: the record, a commit landed on the base, git in the job clone */
function doneJob(t, before) {
  const p = fixture(t, true, "dirty");
  before?.(p);
  // a faked idle 20-CPU machine: the heavy-slot check must not refuse on the real machine's load
  const fake = path.join(__dirname, "..", "helpers", "fake-cpu.js").split(path.sep).join("/");
  p.env = { ...p.env, NODE_OPTIONS: `${process.env.NODE_OPTIONS || ""} --require "${fake}"`.trim(), FAKE_CPUS: "20/20", FAKE_BUSY: "10", TRICKSTER_SAMPLE_MS: "0" };
  const ran = p.run(["run", "1"]); assert.equal(ran.status, 0, ran.stderr);
  p.file = path.join(p.store.dir, "codex/1.json");
  p.job = () => read(p.file);
  p.inJob = (...args) => gitIn(p.job().worktree, ...args);
  p.land = (name = "landed é.txt") => { put(p.main, name, "from the base\n"); p.git("add", "-A"); p.git("commit", "-qm", `base moves: ${name}`); return p.git("rev-parse", "HEAD").trim(); };
  // git's own bookkeeping files (COMMIT_EDITMSG, MERGE_*) change the clone's git print; these tests judge the commits, so the record takes the new print
  p.rehash = () => fs.writeFileSync(p.file, JSON.stringify({ ...p.job(), gitPrint: require("../../scripts/codex/tree").gitPrint(p.job().worktree) }));
  p.collect = () => p.run(["collect", "1", "--yes"], 240000);
  return p;
}
const held = (p, run) => { assert.equal(run.status, 1, run.stdout + run.stderr); assert.match(run.stderr, HOLD); assert.equal(p.job().state, "done", "the record stays done"); };

test("row 1: a job whose only new commit merges origin's base is collected, the merge kept in the branch", { timeout: 120000 }, (t) => {
  const p = doneJob(t), landed = p.land();
  p.inJob("fetch", "-q", "origin"); p.inJob("merge", "-q", "--no-ff", "-m", "Merge origin/main", "origin/main");
  const run = p.collect();
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.equal(p.job().state, "collected");
  const branch = p.job().branch;
  assert.doesNotThrow(() => p.inJob("merge-base", "--is-ancestor", landed, branch), "the base commit is in the collected branch");
  assert.match(p.inJob("show", `${branch}:value.js`), /42/, "the job's work is collected");
  assert.equal(p.inJob("show", `${branch}:landed é.txt`).trim(), "from the base");
});

test("row 1: a merge of the base after a second base commit is collected as well", { timeout: 120000 }, (t) => {
  const p = doneJob(t); p.land("one.txt");
  p.inJob("fetch", "-q", "origin"); p.inJob("merge", "-q", "--no-ff", "-m", "Merge origin/main", "origin/main");
  p.land("two.txt");
  p.inJob("fetch", "-q", "origin"); p.inJob("merge", "-q", "--no-ff", "-m", "Merge origin/main again", "origin/main");
  const run = p.collect();
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.equal(p.job().state, "collected");
});

test("row 1: a merge of the base that adds an edit of its own keeps the refusal", { timeout: 120000 }, (t) => {
  const p = doneJob(t); p.land();
  p.inJob("fetch", "-q", "origin"); p.inJob("merge", "-q", "--no-commit", "--no-ff", "origin/main");
  put(p.job().worktree, "sneaky.txt", "not from the base\n"); p.inJob("add", "sneaky.txt"); p.inJob("commit", "-qm", "Merge origin/main (with an edit)");
  p.rehash(); held(p, p.collect());
});

test("row 1: a plain commit keeps the refusal, even beside a clean merge of the base", { timeout: 120000 }, (t) => {
  const p = doneJob(t);
  put(p.job().worktree, "extra.txt", "x\n"); p.inJob("add", "extra.txt"); p.inJob("commit", "-qm", "an own commit");
  p.rehash(); held(p, p.collect());
  const q = doneJob(t); q.land();
  q.inJob("fetch", "-q", "origin"); q.inJob("merge", "-q", "--no-ff", "-m", "Merge origin/main", "origin/main");
  put(q.job().worktree, "extra.txt", "x\n"); q.inJob("add", "extra.txt"); q.inJob("commit", "-qm", "an own commit after the merge");
  q.rehash(); held(q, q.collect());
});

test("row 1: a merge of another branch than the base keeps the refusal", { timeout: 120000 }, (t) => {
  const p = doneJob(t);
  p.git("switch", "-q", "-c", "side"); p.land("side.txt"); p.git("switch", "-q", "main");
  p.inJob("fetch", "-q", "origin"); p.inJob("merge", "-q", "--no-ff", "-m", "Merge origin/side", "origin/side");
  p.rehash(); held(p, p.collect());
});

/** The red record a failed run leaves, over the job's finished tree */
const redJob = (t) => {
  const p = doneJob(t);
  fs.writeFileSync(p.file, JSON.stringify({ ...p.job(), state: "red", reason: "codex exited 7" }));
  return p;
};

test("row 2: a red job whose final tests now pass is collected, the earlier red stays recorded", { timeout: 120000 }, (t) => {
  const p = redJob(t);
  const run = p.collect();
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.equal(p.job().state, "collected");
  assert.equal(p.job().reason, "codex exited 7", "the earlier red stays on the record");
  assert.match(p.inJob("show", `${p.job().branch}:value.js`), /42/);
});

test("row 2: a red job whose final tests fail is refused and stays red", { timeout: 120000 }, (t) => {
  const p = redJob(t);
  put(p.job().worktree, "test/value.test.js", "require('node:assert/strict').equal(require('../value'), 7);\n");
  const run = p.collect();
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.match(run.stderr, /Final tests failed/);
  assert.equal(p.job().state, "red");
});

// ---------- #1307 part A: a project with a commit rule; the job's clone has no hooks

const messageOf = (p, ref) => p.inJob("log", "-1", "--format=%B", ref).replace(/\r/g, "").trimEnd();
const qualifying = (p) => {
  const { branchCommits, testsFirst } = require("../../scripts/checks/feature-tests");
  return testsFirst(branchCommits(p.job().worktree, p.store, p.job().branch), p.store.config).tests.map((one) => one.hash);
};

test("collect in a strict project: the main checkout's hook is asked, both commits are chore: and the tests one still counts", T, (t) => {
  const p = doneJob(t), hook = commitHook(p.main);
  const run = p.collect();
  assert.equal(run.status, 0, run.stdout + run.stderr);
  const { testsCommit, head } = p.job();
  assert.match(messageOf(p, testsCommit), /^chore: tests first: #1 Value/);
  assert.match(messageOf(p, testsCommit), /^Tests first: #1 Value/m);
  assert.match(messageOf(p, head), /^chore: codex: #1 Value/);
  for (const ref of [testsCommit, head]) assert.equal(messageOf(p, ref).split("\n\n").at(-1), "Co-Authored-By: Codex <noreply@openai.com>");
  assert.ok(qualifying(p).includes(testsCommit));
  assert.ok(hook.asked().length > 0, "asked");
  for (const one of hook.asked()) assert.equal(fs.realpathSync.native(one.cwd), fs.realpathSync.native(p.main));
});

test("collect under a rule that refuses both forms keeps the job: chore: commits and the hook's line printed", T, (t) => {
  const p = doneJob(t);
  commitHook(p.main, "^JIRA-\\d+ ");
  const run = p.collect();
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.equal(p.job().state, "collected");
  assert.match(messageOf(p, p.job().head), /^chore: codex: /);
  assert.ok(flat(run.stdout + run.stderr).includes(WHY), run.stdout + run.stderr);
});

test("collect takes an existing test commit whose Tests first: line stands in the body", T, (t) => {
  let existing;
  const p = doneJob(t, (one) => {
    put(one.main, "test/value.test.js", "require('node:assert/strict').equal(require('../value'), 42);\n"); // what the fake job writes
    one.git("add", "-A"); one.git("commit", "-qm", "test: value\n\nTests first: value is 42");
    existing = one.git("rev-parse", "HEAD").trim();
    one.git("branch", "-f", "feature/a-1-value", "HEAD");
    one.store.record({ story: 1, kind: "tests-written", data: { branch: "feature/a-1-value", commit: existing, failing: 1 } });
  });
  const run = p.collect();
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.equal(p.job().testsCommit, existing);
});

// ---------- #1293: the report's text is read at collect, not its path

test("collect reads the job's report file: an open problem, or a report that cannot be read, holds the ship", T, (t) => {
  for (const change of [(file) => fs.writeFileSync(file, "DONE: built\nopen: a step is not done\n"), (file) => fs.rmSync(file)]) {
    const p = doneJob(t);
    change(p.job().report);
    const run = p.collect();
    assert.equal(run.status, 0, run.stdout + run.stderr);
    const built = require("../../scripts/story/facts").readFacts(p.store.factsFile).facts.find((one) => one.kind === "built");
    assert.equal(built.data.concerns, true);
  }
});
