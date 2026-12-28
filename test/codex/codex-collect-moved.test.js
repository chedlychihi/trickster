// #1283 part A (docs/features/reviews-and-building.md, value 2, journey moved): the story's branch gets commits after `codex run`.
// Fake codex only; every temp folder has spaces and non-ASCII letters.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("../helpers/project");
const { put } = require("../helpers/lanes");
const { testCommand } = require("../helpers/codex");
const approvals = require("../../scripts/lanes/approval");
const { BRANCH, REF, DOOMED, WAY_OUT, doneJob, specCommit, collectedOn } = require("../helpers/codex-moved");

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

// both deleted it, so the saved patch no longer applies on the tip; value.js stays unchanged there, or the tests-first stage would pass
test("collect takes a file the job and the branch both deleted, from patches", { timeout: 120000 }, (t) => {
  const p = doneJob(t, "patches"), tip = p.advance((dir) => fs.rmSync(path.join(dir, "obsolete.txt")));
  fs.rmSync(path.join(p.job().worktree, "new.bin")); // the fake's patches leave this file out
  const head = collectedOn(p, tip);
  assert.equal(p.git("ls-tree", "--name-only", head, "--", "obsolete.txt").trim(), "");
});

// the paths together are longer than a Windows command line (32767 characters), and the picture is not UTF-8
test("collect takes a branch that merged hundreds of files from main, bytes kept", { timeout: 120000 }, (t) => {
  const p = doneJob(t), png = "landed é/picture.png";
  for (let n = 0; n < 600; n++) put(p.main, `landed é/${n}-${"x".repeat(50)}.txt`, `${n}\n`);
  put(p.main, png, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0xff, 0xfe, 0x80]));
  p.git("add", "-A"); p.git("commit", "-qm", "base moves");
  const tip = p.advance((dir) => gitIn(dir, "merge", "-q", "--no-ff", "--no-commit", "main"));
  const head = collectedOn(p, tip);
  assert.equal(p.git("diff", "--name-only", "main", head, "--", "landed é").trim(), "", "the merged files are main's, byte for byte");
  assert.deepEqual(fs.readFileSync(path.join(p.job().worktree, png)), fs.readFileSync(path.join(p.main, png)), "the job clone holds the picture's bytes");
});

test("collect counts a checkout whose folder was deleted as no checkout", { timeout: 120000 }, (t) => {
  const p = doneJob(t), tip = p.advance(specCommit, true);
  fs.rmSync(p.mine, { recursive: true, force: true }); // git worktree list still names it
  branchFilesKept(p, collectedOn(p, tip));
});

test("collect runs the lanes on the moved tip: a failing test there makes the job red, the branch stays", { timeout: 120000 }, (t) => {
  const p = doneJob(t), tip = p.advance((dir) => put(dir, "test/later-é.test.js", "require('node:assert/strict').equal(1, 2);\n"));
  approvals.record(p.trust, testCommand("test/value.test.js")); // the lane's head too, so the branch's new test file runs
  const run = p.collect();
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.match(run.stderr, /Final tests failed/);
  assert.equal(p.job().state, "red");
  assert.equal(p.tip(), tip);
});

test("collect of a moved branch keeps LF in a file that was LF-only", { timeout: 120000 }, (t) => {
  const p = doneJob(t);
  p.advance(specCommit);
  put(p.job().worktree, "obsolete.txt", "rewritten\r\n"); // no eol attribute: only collect turns it back
  const run = p.collect();
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.equal(p.git("show", `${p.job().head}:obsolete.txt`), "rewritten\n");
});

test("collect of a moved branch without any test names the new tip as the tests commit", { timeout: 120000 }, (t) => {
  // a story of a kind that needs no tests; the lane's test is on the branch already, the job changes the code only
  const p = doneJob(t, "dirty", (p) => {
    p.advance((dir) => put(dir, "test/value.test.js", "require('node:assert/strict').equal(require('../value'), 42);\n"));
    p.store.change((list) => { list.items[0].kind = "chore"; return { list }; });
    put(p.bin, "codex", `#!/usr/bin/env node\nconst fs = require('node:fs');\nconst args = process.argv.slice(2);\nprocess.stdin.resume();\nprocess.stdin.on('end', () => {\n fs.writeFileSync('value.js', 'module.exports = 42;\\n');\n fs.writeFileSync(args[args.indexOf('-o') + 1], 'DONE 1/1');\n});\n`);
  });
  const tip = p.advance(specCommit);
  const run = p.collect();
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.deepEqual([p.job().testsCommit, p.git("rev-parse", `${p.job().head}^`).trim()], [tip, tip]);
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
  return run;
}

test("collect refuses before the lanes a file the job and the branch both changed", { timeout: 120000 }, (t) => {
  const p = doneJob(t);
  p.advance((dir) => put(dir, "value.js", "module.exports = 7;\n"));
  refusedEarly(p, () => `The job and the story's branch both changed: value.js; ${p.both()}. ${WAY_OUT}`);
});

// the job deletes obsolete.txt and changes value.js
for (const [name, file, change] of [["the branch changed and the job deleted", "obsolete.txt", (dir) => put(dir, "obsolete.txt", "kept on\n")],
  ["the branch deleted and the job changed", "value.js", (dir) => fs.rmSync(path.join(dir, "value.js"))]]) {
  test(`collect refuses a file ${name}`, { timeout: 120000 }, (t) => {
    const p = doneJob(t);
    p.advance(change);
    refusedEarly(p, () => `The job and the story's branch both changed: ${file}; ${p.both()}. ${WAY_OUT}`);
  });
}

test("collect of a red job that is refused shows only the refusal's own way out", { timeout: 120000 }, (t) => {
  const p = doneJob(t);
  fs.writeFileSync(p.file, JSON.stringify({ ...p.job(), state: "red", reason: "Final tests failed: unit" }));
  p.advance((dir) => put(dir, "value.js", "module.exports = 7;\n"));
  const run = refusedEarly(p, () => `The job and the story's branch both changed: value.js; ${p.both()}. ${WAY_OUT}`);
  assert.doesNotMatch(run.stderr, /the job is red/);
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

// what happens in the repository while the lanes run, and the refusal it earns
const AGAIN = (p) => `The story's branch moved while the lanes ran; ${p.both()}. Run trickster codex collect 1 again`;
const DIRTY = (p) => `The story's checkout has uncommitted changes; ${p.both()}. Commit or stash them, then collect again`;
/** a line of the job's test that runs git in `cwd` */
const inLane = (args, cwd) => `require('node:child_process').execFileSync('git', ${JSON.stringify(args)}, { cwd: ${JSON.stringify(cwd)} });\n`;
const LATE = "moved during the lanes";
const OWN = () => `Job HEAD moved since start; review its commits before collection. ${WAY_OUT}`;
for (const [name, held, during, text] of [
  ["a branch that moves", false, (p) => inLane(["update-ref", REF, p.git("commit-tree", `${p.base}^{tree}`, "-p", p.base, "-m", LATE).trim()], p.main), AGAIN],
  ["a checkout that commits", true, (p) => inLane(["commit", "-q", "--allow-empty", "-m", LATE], p.mine), AGAIN],
  ["a checkout that gets dirty", true, (p) => `require('node:fs').appendFileSync(${JSON.stringify(path.join(p.mine, ".gitattributes"))}, '# dirty\\n');\n`, DIRTY],
  ["a job clone that commits", false, (p) => inLane(["commit", "-q", "--allow-empty", "-m", LATE], p.job().worktree), OWN],
]) {
  test(`collect refuses ${name} while the lanes run`, { timeout: 120000 }, (t) => {
    const p = doneJob(t);
    if (held) p.git("worktree", "add", "-q", p.mine, BRANCH);
    const before = p.tip();
    marked(p, during(p));
    const record = fs.readFileSync(p.file, "utf8"), head = p.inJob("rev-parse", "HEAD");
    const run = p.collect();
    assert.equal(run.status, 1, run.stdout + run.stderr);
    assert.ok(run.stderr.includes(text(p)), run.stderr);
    assert.doesNotMatch(run.stderr, /Merge or rebase/);
    if (text === DIRTY || text === OWN) assert.equal(p.tip(), before, "the branch did not move");
    else assert.equal(p.git("log", "-1", "--format=%s", REF).trim(), LATE, "the branch keeps the commit that arrived");
    if (text !== OWN) assert.equal(p.inJob("rev-parse", "HEAD"), head);
    assert.equal(fs.readFileSync(p.file, "utf8"), record, "the job record is unchanged");
  });
}

/** A collect stopped right after the branch moved: a ref lock in the job clone fails its update-ref */
function interrupted(t) {
  const p = doneJob(t), marker = marked(p), lock = `.git/${REF}.lock`;
  put(p.job().worktree, lock, "");
  const first = p.collect();
  assert.equal(first.status, 1, first.stdout + first.stderr);
  assert.match(first.stderr, /\.lock/);
  assert.notEqual(p.tip(), p.base, "the branch had moved");
  fs.rmSync(path.join(p.job().worktree, lock)); fs.rmSync(marker);
  return { p, marker };
}
const FINISHED = "Finished the interrupted collect of #1; no lane ran again";
for (const [name, cloneToo] of [["the branch", false], ["the branch and the job clone's ref", true]]) {
  test(`collect only finishes the clone and record when ${name} already moved to its own commit`, { timeout: 120000 }, (t) => {
    const { p, marker } = interrupted(t), head = p.tip();
    if (cloneToo) { p.inJob("fetch", "-q", p.main, BRANCH); p.inJob("update-ref", REF, head); }
    const run = p.collect();
    assert.equal(run.status, 0, run.stdout + run.stderr);
    assert.ok(run.stdout.includes(FINISHED), run.stdout);
    assert.ok(!fs.existsSync(marker), "no lane ran again");
    assert.deepEqual([p.job().state, p.job().head, p.job().testsCommit], ["collected", head, p.git("rev-parse", `${head}^`).trim()]);
    assert.deepEqual([p.tip(), p.inJob("rev-parse", "HEAD"), p.inJob("status", "--porcelain")], [head, head, ""]);
    assert.equal(require("../../scripts/story/facts").readFacts(p.store.factsFile).facts.find((one) => one.kind === "built")?.data.commit, head, "the story gets its built fact");
  });
}

test("collect refuses to finish an interrupted collect when the job clone's git setup changed", { timeout: 120000 }, (t) => {
  const { p } = interrupted(t);
  p.inJob("config", "core.pager", "other");
  const ref = p.inJob("rev-parse", REF), record = fs.readFileSync(p.file, "utf8");
  const run = p.collect();
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.match(run.stderr, /changed its own git config/);
  assert.deepEqual([p.inJob("rev-parse", REF), fs.readFileSync(p.file, "utf8")], [ref, record]);
});

test("collect never takes a foreign commit of the same subject and tree for its own", { timeout: 120000 }, (t) => {
  const { p } = interrupted(t), own = p.tip();
  const foreign = p.git("commit-tree", `${own}^{tree}`, "-p", `${own}^`, "-m", p.git("log", "-1", "--format=%s", own).trim()).trim();
  assert.notEqual(foreign, own); p.git("update-ref", REF, foreign);
  const run = p.collect();
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.ok(!run.stdout.includes(FINISHED), run.stdout);
  assert.notEqual(p.job().state, "collected");
  assert.equal(p.tip(), foreign);
});
