// #904 (docs/specs/builder-end-check.md, Test plan 1, 2, 3): `trickster check --no-post --story <id>`, the builder's end check, first
// lints, audits and checks the undeclared changes of the branch's files (all named, no lane started), leaves an unapproved lane out
// (approved lanes run, exit 0, one line names the rest) and writes `story`, `dirty` and `unapproved` on its runs.jsonl row.
// Choices of these tests (the spec leaves them open): story #1 is the branch feature/x and declares B/only.txt, story #2 declares
// A/input.txt on another branch; the lint is `maxLines: 5`; the audit finding is a literal delay in a test file, the new import
// cycle two files of `runtime.scanRoots`; `story` is the id as typed (`1`).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { parallel } = require("../helpers/parallel-builds");
const { seed, count, put } = require("../helpers/lanes");
const { gitIn } = require("../helpers/project");
const { NAMES } = require("../helpers/ci-clock");

const T = { timeout: 180000 };
const ARGS = ["--no-post", "--story", "1"];
const CYCLE = { "src/x.js": 'require("./y");\n', "src/y.js": 'require("./x");\n' };
const rows = (p) => fs.readFileSync(path.join(p.state, "runs.jsonl"), "utf8").trim().split("\n").map(JSON.parse).filter((row) => row.kind === "check");
const lanesRun = (p) => ["A", "B"].filter((name) => count(p, name) > 0);

/** story #1 on feature/x (declares B/only.txt) and story #2 (declares A/input.txt); the lint limit is 5 lines */
function project(t, extra = {}) {
  const p = parallel(t, { lint: { maxLines: 5 }, runtime: { scanRoots: ["src"] }, work: { profiles: { normal: { builderCheck: "touched", builderCheckOn: "pc" } } }, ...extra });
  p.story({ files: ["B/only.txt"], branch: "feature/x", tree: false });
  p.story({ files: ["A/input.txt"], branch: "feature/a-2-other", tree: false });
  p.check = (args = ARGS) => { const run = p.run("check", args); return { status: run.status, out: p.say(run) }; };
  return p;
}

test("a file over the lint limit, a new import cycle and a file another story declares: all three named, exit 1, no lane started", T, (t) => {
  const p = project(t);
  p.commit("B/big.js", "// one\n// two\n// three\n// four\n// five\n// six\n// seven\n");
  p.commit("src/x.js", CYCLE["src/x.js"]);
  p.commit("src/y.js", CYCLE["src/y.js"]);
  p.commit("A/input.txt", "changed by story 1\n");
  const run = p.check();
  assert.equal(run.status, 1, run.out);
  assert.match(run.out, /B\/big\.js: 7 lines \(limit 5\)/, "the lint problem");
  assert.match(run.out, /src\/x\.js: 1 import-cycle/, "the audit finding");
  assert.match(run.out, /Undeclared change: A\/input\.txt is declared by #2/, "the undeclared change");
  assert.deepEqual(lanesRun(p), [], "no lane started");
});

test("under planner.overlap warn the undeclared change is a warning: the other problems still stop the check", T, (t) => {
  const p = parallel(t, { lint: { maxLines: 5 }, planner: { overlap: "warn" } });
  p.story({ files: ["B/only.txt"], branch: "feature/x", tree: false });
  p.story({ files: ["A/input.txt"], branch: "feature/a-2-other", tree: false });
  p.commit("A/input.txt", "changed by story 1\n");
  const warned = p.run("check", ARGS);
  assert.equal(warned.status, 0, p.say(warned));
  assert.match(p.say(warned), /Undeclared change: A\/input\.txt is declared by #2/);
  p.commit("B/big.js", "// 1\n// 2\n// 3\n// 4\n// 5\n// 6\n");
  const stopped = p.run("check", ARGS);
  assert.equal(stopped.status, 1, p.say(stopped));
  assert.match(p.say(stopped), /B\/big\.js: 6 lines \(limit 5\)/);
  assert.match(p.say(stopped), /Undeclared change: A\/input\.txt/);
});

test("a clean branch: the lanes run and the check is green", T, (t) => {
  const p = project(t);
  p.commit("B/only.txt", "changed by story 1\n");
  const run = p.check();
  assert.equal(run.status, 0, run.out);
  assert.deepEqual(lanesRun(p), ["B"]);
});

const GITHUB = { ci: "github", requiredChecks: NAMES };
test("--all --no-post --story runs the static checks too: all three named, exit 1, no lane started", T, (t) => {
  const p = project(t);
  p.commit("B/big.js", "// 1\n// 2\n// 3\n// 4\n// 5\n// 6\n");
  p.commit("src/x.js", CYCLE["src/x.js"]);
  p.commit("src/y.js", CYCLE["src/y.js"]);
  p.commit("A/input.txt", "changed by story 1\n");
  const run = p.check(["--all", "--no-post", "--story", "1"]);
  assert.equal(run.status, 1, run.out);
  assert.match(run.out, /B\/big\.js: 6 lines \(limit 5\)/);
  assert.match(run.out, /src\/x\.js: 1 import-cycle/);
  assert.match(run.out, /Undeclared change: A\/input\.txt is declared by #2/);
  assert.deepEqual(lanesRun(p), []);
});

/** B's command is not approved in this clone; A's is; the project's CI is GitHub unless `extra` says otherwise. A/more.txt: no story declares it (A/input.txt is #2's, an undeclared change) */
function oneUnapproved(t, extra = { prGate: GITHUB }) {
  const p = project(t, extra);
  seed(p, [p.config.lanes[0].command]);
  p.commit("A/more.txt", "changed by story 1\n");
  p.commit("B/only.txt", "changed by story 1\n");
  return p;
}

test("an unapproved lane is left out and never started; the approved one runs, exit 0, one line names the other", T, (t) => {
  const p = oneUnapproved(t);
  const run = p.check();
  assert.equal(run.status, 0, run.out);
  assert.deepEqual(lanesRun(p), ["A"], "B's command is never started");
  assert.match(run.out, /not run \(unapproved in this clone\): B; CI runs them/);
});

test("no approved lane left (GitHub CI): exit 0, the line names both lanes, neither command starts", T, (t) => {
  const p = project(t, { prGate: GITHUB });
  seed(p, []);
  p.commit("A/more.txt", "changed by story 1\n");
  p.commit("B/only.txt", "changed by story 1\n");
  const run = p.check();
  assert.equal(run.status, 0, run.out);
  assert.match(run.out, /not run \(unapproved in this clone\): .*A.*B|not run \(unapproved in this clone\): .*B.*A/);
  assert.deepEqual(lanesRun(p), []);
  assert.deepEqual(rows(p).at(-1).unapproved?.slice().sort(), ["A", "B"]);
});

test("local CI (no GitHub): an unapproved lane stops the end check as today", T, (t) => {
  const p = oneUnapproved(t, {});
  const run = p.check();
  assert.equal(run.status, 1, run.out);
  assert.match(run.out, /approve/i);
  assert.deepEqual(lanesRun(p), []);
});

test("--light refuses an unapproved lane as before, and starts no lane", T, (t) => {
  const p = oneUnapproved(t);
  const run = p.check(["--light", "--story", "1"]);
  assert.equal(run.status, 1, run.out);
  assert.match(run.out, /approve/i);
  assert.deepEqual(lanesRun(p), []);
});

test("the end check's row: story and unapproved on a clean tree, dirty: true beside them on a dirty one", T, (t) => {
  const p = oneUnapproved(t);
  assert.equal(p.check().status, 0);
  const [clean] = rows(p).slice(-1);
  assert.equal(String(clean.story), "1");
  assert.deepEqual(clean.unapproved, ["B"]);
  assert.notEqual(clean.dirty, true, "a clean tree is not dirty");
  put(p.wt, "A/more.txt", "edited and not committed\n"); // tracked file, uncommitted
  assert.equal(p.check().status, 0);
  assert.equal(rows(p).at(-1).dirty, true, "an uncommitted tracked file");
  gitIn(p.wt, "checkout", "--", "A/more.txt");
  put(p.wt, "A/new-é.txt", "untracked\n");
  assert.equal(p.check().status, 0);
  assert.equal(rows(p).at(-1).dirty, true, "an untracked file");
  assert.equal(rows(p).at(-1).status, "green");
});

test("a check of one lane is no end check: its row names no story", T, (t) => {
  const p = project(t);
  p.commit("B/only.txt", "changed by story 1\n");
  const run = p.check([...ARGS, "--lane", "B"]);
  assert.equal(run.status, 0, run.out);
  assert.equal(rows(p).at(-1).story, undefined);
});
