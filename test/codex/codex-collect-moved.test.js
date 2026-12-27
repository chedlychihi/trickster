// #1283 part A (docs/specs/codex-collect-fixes.md, value 2, journey moved): the story's branch gets commits after `codex run`.
// Fake codex only; every temp folder has spaces and non-ASCII letters.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("../helpers/project");
const { put, read } = require("../helpers/lanes");
const { fixture } = require("../helpers/codex");

const BRANCH = "feature/a-1-value", REF = `refs/heads/${BRANCH}`, DOOMED = "doomed é.txt";
const WAY_OUT = "Run trickster codex discard 1 --yes, then trickster codex run 1";

/** A done job; `p.advance` commits on the story's branch through its own checkout, kept only when asked */
function doneJob(t, mode = "dirty") {
  const p = fixture(t, true, mode);
  const fake = path.join(__dirname, "..", "helpers", "fake-cpu.js").split(path.sep).join("/");
  p.env = { ...p.env, NODE_OPTIONS: `${process.env.NODE_OPTIONS || ""} --require "${fake}"`.trim(), FAKE_CPUS: "20/20", FAKE_BUSY: "10", TRICKSTER_SAMPLE_MS: "0" };
  p.mine = path.join(p.dir, "story wt é");
  p.advance = (change, keep = false) => {
    p.git("worktree", "add", "-q", p.mine, BRANCH);
    change(p.mine);
    gitIn(p.mine, "add", "-A"); gitIn(p.mine, "commit", "-qm", "story moves");
    const sha = gitIn(p.mine, "rev-parse", "HEAD").trim();
    if (!keep) p.git("worktree", "remove", "--force", p.mine);
    return sha;
  };
  p.advance((dir) => put(dir, DOOMED, "goes later\n"));
  const ran = p.run(["run", "1"]); assert.equal(ran.status, 0, ran.stderr);
  p.file = path.join(p.store.dir, "codex/1.json");
  p.job = () => read(p.file);
  p.inJob = (...args) => gitIn(p.job().worktree, ...args).trim();
  p.base = p.job().base;
  p.tip = () => p.git("rev-parse", REF).trim();
  p.both = () => `the story's branch ${BRANCH} is at ${p.tip()}, the job's head is ${p.inJob("rev-parse", "HEAD")}`;
  p.collect = () => p.run(["collect", "1", "--yes"], 100000);
  return p;
}
const specCommit = (dir) => { fs.appendFileSync(path.join(dir, "docs/specs/value.md"), "\nA later line.\n"); put(dir, "moved é.txt", "the story moved on\n"); fs.rmSync(path.join(dir, DOOMED)); };
function collectedOn(p, tip) {
  const run = p.collect();
  assert.equal(run.status, 0, run.stdout + run.stderr);
  const { head, state } = p.job();
  assert.equal(state, "collected");
  assert.equal(p.tip(), head, "the branch is at the collected commit");
  assert.equal(p.git("rev-parse", `${head}^^`).trim(), tip, "the job's two commits stand on the new tip");
  assert.match(p.git("show", `${head}:value.js`), /42/);
  assert.equal(p.inJob("status", "--porcelain"), "", "the job clone shows no change");
  return head;
}
function branchFilesKept(p, head) {
  assert.match(p.git("show", `${head}:moved é.txt`), /moved on/);
  assert.match(p.git("show", `${head}:docs/specs/value.md`), /A later line/);
  assert.equal(p.git("ls-tree", "--name-only", head, "--", DOOMED).trim(), "", "a file the branch deleted stays deleted");
  assert.ok(!fs.existsSync(path.join(p.job().worktree, DOOMED)), "and leaves the job clone");
  assert.ok(fs.existsSync(path.join(p.job().worktree, "moved é.txt")), "the job clone takes the branch's new file");
}

test("collect commits on top of a moved branch that a checkout holds", { timeout: 120000 }, (t) => {
  const p = doneJob(t), tip = p.advance(specCommit, true);
  const head = collectedOn(p, tip);
  branchFilesKept(p, head);
  assert.equal(gitIn(p.mine, "rev-parse", "HEAD").trim(), head);
  assert.equal(gitIn(p.mine, "status", "--porcelain").trim(), "");
});

test("collect moves a moved branch that no checkout holds", { timeout: 120000 }, (t) => {
  const p = doneJob(t), tip = p.advance(specCommit);
  branchFilesKept(p, collectedOn(p, tip));
});

test("collect makes the branch when the main checkout lost it", { timeout: 120000 }, (t) => {
  const p = doneJob(t);
  p.git("update-ref", "-d", REF);
  const run = p.collect();
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.equal(p.git("for-each-ref", "--format=%(objectname)", REF).trim(), p.job().head);
});

test("collect takes a file the job and the branch changed to the same bytes, from patches", { timeout: 120000 }, (t) => {
  const p = doneJob(t, "patches"), tip = p.advance((dir) => put(dir, "value.js", "module.exports = 42;\n"));
  fs.rmSync(path.join(p.job().worktree, "new.bin")); // the fake's patches leave this file out
  collectedOn(p, tip);
});

test("collect runs the lanes on the moved tip: a failing test there makes the job red, the branch stays", { timeout: 120000 }, (t) => {
  const p = doneJob(t), tip = p.advance((dir) => put(dir, "test/later é.test.js", "require('node:assert/strict').equal(1, 2);\n"));
  const run = p.collect();
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.match(run.stderr, /Final tests failed/);
  assert.equal(p.job().state, "red");
  assert.equal(p.tip(), tip);
});

/** The job's test also writes `marker`, so a lane that ran shows */
function marked(p, extra = "") {
  const marker = path.join(p.dir, "lane ran é.txt");
  put(p.job().worktree, "test/value.test.js", `require('node:fs').appendFileSync(${JSON.stringify(marker)}, 'ran\\n');\n${extra}require('node:assert/strict').equal(require('../value'), 42);\n`);
  return marker;
}
function refusedEarly(p, text) {
  const marker = marked(p), tip = p.tip(), record = fs.readFileSync(p.file, "utf8"), head = p.inJob("rev-parse", "HEAD");
  const expected = text();
  const run = p.collect();
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.ok(run.stderr.includes(expected), `${expected}\n---\n${run.stderr}`);
  assert.ok(!fs.existsSync(marker), "refused before any lane");
  assert.equal(p.tip(), tip, "the branch did not move");
  assert.equal(p.inJob("rev-parse", "HEAD"), head);
  assert.equal(fs.readFileSync(p.file, "utf8"), record, "the job record is unchanged");
}

test("collect refuses before the lanes a file the job and the branch both changed", { timeout: 120000 }, (t) => {
  const p = doneJob(t);
  p.advance((dir) => put(dir, "value.js", "module.exports = 7;\n"));
  refusedEarly(p, () => `The job and the story's branch both changed: value.js; ${p.both()}. ${WAY_OUT}`);
});

test("collect refuses a shared file whose name differs only in case", { timeout: 120000 }, (t) => {
  const p = doneJob(t);
  p.advance((dir) => put(dir, "NEW.BIN", "other bytes\n"));
  const run = p.collect();
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.match(run.stderr, /The job and the story's branch both changed: new\.bin;/i);
});

test("collect refuses a dirty checkout of the moved branch before the lanes", { timeout: 120000 }, (t) => {
  const p = doneJob(t);
  p.advance(specCommit, true);
  fs.appendFileSync(path.join(p.mine, ".gitattributes"), "# dirty\n");
  refusedEarly(p, () => `The story's checkout has uncommitted changes; ${p.both()}. Commit or stash them, then collect again`);
});

test("collect refuses a rewritten branch before the lanes", { timeout: 120000 }, (t) => {
  const p = doneJob(t);
  p.git("update-ref", REF, p.git("commit-tree", `${p.base}^{tree}`, "-p", `${p.base}^`, "-m", "rewritten").trim());
  refusedEarly(p, () => `The story's branch was rewritten after the job started; ${p.both()}. ${WAY_OUT}`);
});

test("collect refuses a job with a merge of main when the branch moved", { timeout: 120000 }, (t) => {
  const p = doneJob(t);
  put(p.main, "landed é.txt", "from the base\n"); p.git("add", "-A"); p.git("commit", "-qm", "base moves");
  p.inJob("fetch", "-q", "origin"); p.inJob("merge", "-q", "--no-ff", "-m", "Merge origin/main", "origin/main");
  // git's merge files change the clone's git print; this test judges the commits
  fs.writeFileSync(p.file, JSON.stringify({ ...p.job(), gitPrint: require("../../scripts/codex/tree").gitPrint(p.job().worktree) }));
  p.advance(specCommit);
  refusedEarly(p, () => `The story's branch moved on and the job has merges of its own; ${p.both()}. ${WAY_OUT}`);
});

test("collect names the way out when the job's HEAD moved", { timeout: 120000 }, (t) => {
  const p = doneJob(t);
  put(p.job().worktree, "extra.txt", "x\n"); p.inJob("add", "extra.txt"); p.inJob("commit", "-qm", "an own commit");
  fs.writeFileSync(p.file, JSON.stringify({ ...p.job(), gitPrint: require("../../scripts/codex/tree").gitPrint(p.job().worktree) }));
  refusedEarly(p, () => `Job HEAD moved since start; review its commits before collection. ${WAY_OUT}`);
});

test("collect refuses a branch that moves while the lanes run", { timeout: 120000 }, (t) => {
  const p = doneJob(t);
  const next = p.git("commit-tree", `${p.base}^{tree}`, "-p", p.base, "-m", "moved during the lanes").trim();
  marked(p, `require('node:child_process').execFileSync('git', ['update-ref', '${REF}', '${next}'], { cwd: ${JSON.stringify(p.main)} });\n`);
  const record = fs.readFileSync(p.file, "utf8"), head = p.inJob("rev-parse", "HEAD");
  const run = p.collect();
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.ok(run.stderr.includes(`The story's branch moved while the lanes ran; ${p.both()}. Run trickster codex collect 1 again`), run.stderr);
  assert.equal(p.tip(), next, "the branch keeps the commit that arrived");
  assert.equal(p.inJob("rev-parse", "HEAD"), head);
  assert.equal(fs.readFileSync(p.file, "utf8"), record, "the job record is unchanged");
});

test("discard prints where the job clone and report are now", { timeout: 120000 }, (t) => {
  const p = doneJob(t), { worktree } = p.job();
  const run = p.run(["discard", "1", "--yes"]);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  const moved = (dir, start) => path.join(dir, fs.readdirSync(dir).find((name) => name.startsWith(start)));
  const clone = moved(path.dirname(worktree), `${path.basename(worktree)}-replaced-`);
  assert.ok(fs.existsSync(path.join(clone, "value.js")));
  assert.ok(run.stdout.includes(clone), `names the clone ${clone}: ${run.stdout}`);
  assert.ok(run.stdout.includes(moved(path.join(p.store.dir, "codex"), "1-report-replaced-")), `names the report: ${run.stdout}`);
});
