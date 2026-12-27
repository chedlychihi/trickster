// #700 (docs/specs/rerun-failed-tests.md): a red `node --test` lane reruns its failed files first, and alone when
// nothing changed. Lane T has three tiny test files; their run log and red switches live in a folder outside the
// repository, so flipping a switch changes no content and the merge gate's temp worktree sees them too.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { fixture, seed, check, count, put } = require("../helpers/lanes");
const { gitIn } = require("../helpers/project");
const { gating } = require("../helpers/merge-gate");
const { record } = require("../../scripts/lanes/approval");

const T = { timeout: 240000 };
const GLOB = "test/*.test.js";
const HEAD = `"${process.execPath}" --test --test-timeout=60000`;
const FIRST = /^T: 1 failed file first, then 2\r?$/m;
const said = (done) => `${done.stdout}${done.stderr}`;

/** test/<name>.test.js: logs its run; red while the switch fail-<name> is on or src/<name>.txt says BROKEN */
const testFile = (ctl, name, extra = "") => `const fs = require("node:fs");
const path = require("node:path");
const on = (flag) => fs.existsSync(path.join(${JSON.stringify(ctl)}, flag));
${extra}
require("node:test")("${name}", async () => {
  fs.appendFileSync(path.join(${JSON.stringify(ctl)}, "ran.log"), "${name}\\n");
  if (on("big-${name}")) process.stdout.write(("x".repeat(1023) + "\\n").repeat(5 * 1024)); // past the report's 4 MB read
  if (on("hang-${name}")) await new Promise((resolve) => setTimeout(resolve, 50000));
  if (on("edit-${name}")) fs.appendFileSync("src/${name}.txt", " edited by the run");
  if (on("fail-${name}") || fs.readFileSync("src/${name}.txt", "utf8").includes("BROKEN")) throw new Error("${name} is red");
});
`;
const commit = (root, files, title = "change") => {
  for (const [file, text] of Object.entries(files)) put(root, file, text);
  gitIn(root, "add", "-A"); gitIn(root, "commit", "-qm", title);
};

/** a project whose one lane T runs test/{a,b,c}.test.js; main holds them and feature/x is one commit past main */
function setup(t, { make = fixture, lane = {} } = {}) {
  const p = make(t, { lanes: [{ name: "T", command: HEAD, testGlob: GLOB, files: ["src/**", "test/**"], ...lane }], fallbackLane: "T" });
  p.ctl = path.join(p.dir, "switches é");
  fs.mkdirSync(p.ctl);
  record(p.trust, HEAD, [], GLOB);
  const files = {
    "src/shared.js": `if (require("node:fs").existsSync(${JSON.stringify(path.join(p.ctl, "fail-shared"))})) require("node:test")("shared", () => { throw new Error("shared is red"); });\n`,
  };
  for (const name of ["a", "b", "c"]) {
    files[`src/${name}.txt`] = "one";
    files[`test/${name}.test.js`] = testFile(p.ctl, name, name === "c" ? 'require("../src/shared.js");' : "");
  }
  commit(p.wt, files, "test files");
  p.git("reset", "-q", "--hard", "feature/x");
  if (p.remote) p.git("push", "-q", "origin", "main");
  commit(p.wt, { "src/a.txt": "two" });
  p.on = (flag) => put(p.ctl, flag, "x");
  p.off = (...flags) => flags.forEach((flag) => fs.rmSync(path.join(p.ctl, flag)));
  /** the test files that ran since the last call, in order */
  p.took = () => {
    const file = path.join(p.ctl, "ran.log");
    if (!fs.existsSync(file)) return [];
    const names = fs.readFileSync(file, "utf8").trim().split("\n");
    fs.rmSync(file);
    return names;
  };
  return p;
}
/** one `trickster check` with the expected exit code: its output and the test files it ran */
function run(p, status, args = [], options = {}) {
  const done = check(p, args, options);
  assert.equal(done.status, status, said(done));
  return { out: said(done), ran: p.took() };
}
/** the first check is red on b alone, from a switch (a flaky red); all three files ran */
function flaky(t, options) {
  const p = setup(t, options);
  p.on("fail-b");
  assert.deepEqual(run(p, 1).ran.sort(), ["a", "b", "c"]);
  return p;
}
/** the whole lane ran, b before the others, and the check said so */
function wholeFailedFirst({ ran, out }) {
  assert.equal(ran[0], "b", `b first: ${ran}\n${out}`);
  assert.deepEqual([...ran].sort(), ["a", "b", "c"], out);
  assert.match(out, FIRST);
}

test("a fixed file runs first, then the rest, and the lane is saved green after both", T, (t) => {
  const p = setup(t);
  commit(p.wt, { "src/b.txt": "BROKEN" });
  run(p, 1);
  commit(p.wt, { "src/b.txt": "fixed" });
  wholeFailedFirst(run(p, 0));
  const third = run(p, 0);
  assert.match(third.out, /Reused green check of/);
  assert.deepEqual(third.ran, []);
});

test("a red in the rest keeps the lane red and saves no green", T, (t) => {
  const p = setup(t);
  commit(p.wt, { "src/b.txt": "BROKEN" });
  run(p, 1);
  commit(p.wt, { "src/b.txt": "fixed", "src/a.txt": "BROKEN" });
  wholeFailedFirst(run(p, 1));
  assert.doesNotMatch(run(p, 1).out, /Reused green/);
});

test("a file still red stops the lane before the rest", T, (t) => {
  const p = flaky(t);
  commit(p.wt, { "src/a.txt": "three" });
  assert.deepEqual(run(p, 1).ran, ["b"]);
});

test("unchanged content runs only the failed file and the lane turns green", T, (t) => {
  const p = flaky(t);
  p.off("fail-b");
  assert.deepEqual(run(p, 0).ran, ["b"]);
});

test("a red rerun of only the failed file stays complete", T, (t) => {
  const p = flaky(t);
  assert.deepEqual(run(p, 1).ran, ["b"]);
  p.off("fail-b");
  assert.deepEqual(run(p, 0).ran, ["b"]);
});

test("an unchanged rerun after a failed-first red runs the rest too", T, (t) => {
  const p = flaky(t);
  commit(p.wt, { "src/a.txt": "three" });
  assert.deepEqual(run(p, 1).ran, ["b"]);
  p.off("fail-b");
  wholeFailedFirst(run(p, 0));
});

test("a timed-out run reruns the whole lane, failed file first", T, (t) => {
  const p = setup(t, { lane: { timeoutMinutes: 1 } });
  // the lane worker loads this module (its test seam): its one-minute lane timeout fires after 20 s; the real tree kill stays
  const clock = path.join(p.ctl, "short timeout.js");
  put(p.ctl, "short timeout.js", "const real = global.setTimeout;\nglobal.setTimeout = (fn, ms, ...rest) => real(fn, ms === 60000 ? 20000 : ms, ...rest);\nmodule.exports = null;\n");
  p.on("fail-b"); p.on("hang-c");
  assert.match(run(p, 1, [], { env: { ...process.env, TRICKSTER_TREE_KILL: clock } }).out, /T: red timeout/);
  p.off("fail-b", "hang-c");
  wholeFailedFirst(run(p, 0));
});

test("a failure report past its read cap reruns the whole lane, failed file first", T, (t) => {
  const p = setup(t);
  p.on("fail-b"); p.on("big-b");
  run(p, 1);
  p.off("fail-b", "big-b");
  wholeFailedFirst(run(p, 0));
});

test("a failure from a file outside the lane's test paths reruns the whole lane, failed file first", T, (t) => {
  const p = setup(t);
  p.on("fail-b"); p.on("fail-shared");
  run(p, 1);
  p.off("fail-b", "fail-shared");
  wholeFailedFirst(run(p, 0));
});

test("an edit outside the lane's globs counts as changed content", T, (t) => {
  const p = flaky(t);
  p.off("fail-b");
  put(p.wt, "notes/outside.txt", "new");
  wholeFailedFirst(run(p, 0));
});

test("a record of a run that edited the content is not complete", T, (t) => {
  const p = setup(t);
  p.on("fail-b"); p.on("edit-c");
  run(p, 1);
  p.off("fail-b", "edit-c");
  gitIn(p.wt, "checkout", "--", "src/c.txt"); // back to the content the run started on
  wholeFailedFirst(run(p, 0));
});

test("a second worktree with other content skips no file on the first one's record", T, (t) => {
  const p = flaky(t);
  p.off("fail-b");
  const other = path.join(p.dir, "wt two é");
  p.git("worktree", "add", "-q", "-b", "feature/y", other, "feature/x");
  commit(other, { "src/c.txt": "other" });
  wholeFailedFirst(run(p, 0, [], { cwd: other }));
});

test("a recorded file that is gone is dropped and the other failed file still runs first", T, (t) => {
  const p = setup(t);
  p.on("fail-b"); p.on("fail-c");
  run(p, 1);
  p.off("fail-b", "fail-c");
  fs.rmSync(path.join(p.wt, "test/c.test.js"));
  commit(p.wt, {}, "change\n\nTest dropped: test/c.test.js: its one case is not needed any more"); // #1274: a deleted test needs a reason
  const second = run(p, 0);
  assert.deepEqual(second.ran, ["b", "a"], second.out);
  assert.match(second.out, /^T: 1 failed file first, then 1\r?$/m);
});

test("a forced red lane records its failure and the next forced run takes every file, that one first", T, (t) => {
  const p = setup(t);
  put(p.wt, "notes/outside.txt", "uncovered"); // a file no lane covers forces the fallback lane T
  p.on("fail-b");
  run(p, 1);
  p.off("fail-b");
  wholeFailedFirst(run(p, 0)); // unchanged content: an unforced lane would take b alone
});

test("a forced green removes the record", T, (t) => {
  const p = flaky(t);
  p.off("fail-b");
  put(p.wt, "notes/outside.txt", "uncovered");
  run(p, 0);
  fs.rmSync(path.join(p.wt, "notes/outside.txt")); // back to the record's content: a kept record would take b alone
  assert.deepEqual(run(p, 0).ran.sort(), ["a", "b", "c"]);
});

// Guard, green before the feature too: no record is used for a lane that is not `node --test`.
test("a lane that is not node --test runs whole again after a red", T, (t) => {
  const p = fixture(t, { lanes: [{ name: "A", command: `"${process.execPath}" A.js`, files: ["A/**"] }], fallbackLane: "A" });
  seed(p);
  commit(p.wt, { "A.js": "require('node:fs').appendFileSync('.trickster-count-A', 'run\\n'); process.exitCode = 1;\n", "A/input.txt": "two" });
  for (const runs of [1, 2]) {
    const done = check(p);
    assert.equal(done.status, 1, said(done));
    assert.equal(count(p, "A"), runs);
    assert.doesNotMatch(said(done), /failed files? first/);
  }
});

for (const flag of ["--all", "--no-post"]) test(`check ${flag} neither reads nor writes the record`, T, (t) => {
  const p = flaky(t);
  p.off("fail-b"); p.on("fail-c");
  assert.deepEqual(run(p, 1, [flag]).ran.sort(), ["a", "b", "c"], "the record is not read");
  p.off("fail-c");
  assert.deepEqual(run(p, 0).ran, ["b"], "the record still names b alone");
});

test("the merge gate neither reads nor writes the record", T, (t) => {
  const p = flaky(t, { make: gating });
  p.off("fail-b"); p.on("fail-c");
  p.publish();
  const merge = p.merge();
  assert.equal(merge.status, 1, p.say(merge));
  assert.deepEqual(p.took().sort(), ["a", "b", "c"], `the record is not read\n${p.say(merge)}`);
  p.off("fail-c");
  assert.deepEqual(run(p, 0, [], { env: p.env }).ran, ["b"], "the record still names b alone");
});
