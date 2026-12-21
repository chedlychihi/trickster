// #438 Fix 5 (docs/specs/workflow-simplify-part2.md "Fix 5: lanes, checks, runs", Spec values 1-2): a lane's `testGlob`
// names its test files, the `git ls-files` matches (tracked files only, sorted, at most 400, relative, inside the
// repository); the runner expands it before the per-file cache and the approval see the lane, so a glob lane is run,
// cached and approved as a lane with the explicit file list. A real git project in a temp folder (spaces, non-ASCII
// letters); the owner's approval is `trickster approve T`; every test file appends a marker to `.ran-<name>`.
// Not here: the pick of faster-stories Part 5a (it reads this expansion and is built after #438); a tracked link (git on
// Windows stores one as a file, the lane's link check is `pathProblem`'s, test/unit/lane-approval-test-files.test.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { fixture, check, put } = require("../helpers/lanes");
const { ROOT, minimalConfig, gitIn } = require("../helpers/project");

const T = { timeout: 240000 };
const HEAD = `"${process.execPath}" --test --test-timeout=60000`;
const marker = (name) => `require('node:fs').appendFileSync('.ran-${name}', 'x');\nrequire('node:test')('ok', () => {});\n`;
const cli = (p, args) => spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), ...args], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 60000 });
const ran = (p, name) => { const file = path.join(p.wt, `.ran-${name}`); return fs.existsSync(file) ? fs.readFileSync(file, "utf8").length : 0; };
const said = (done) => `${done.stdout}${done.stderr}`;

/** A fixture with one glob lane T over test/**; tracked tests `names` (each writes its marker); the lane approved */
function globbed(t, names = ["été", "zweite"], { glob = "test/**/*.test.js", approve = true } = {}) {
  const lane = { name: "T", command: HEAD, testGlob: glob, files: ["test/**"], cache: true };
  const p = fixture(t, { lanes: [lane], fallbackLane: "T" });
  put(p.wt, ".gitignore", ".trickster/\n.trickster-count-*\n.ran-*\n");
  for (const name of names) put(p.wt, `test/${name}.test.js`, marker(name));
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "tests");
  p.add = (name, tracked = true) => { put(p.wt, `test/${name}.test.js`, marker(name)); if (tracked) { gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", `add ${name}`); } };
  p.all = () => check(p, ["--all"]);
  if (approve) { const done = cli(p, ["approve", "T"]); assert.equal(done.status, 0, done.stderr); }
  return p;
}

test("a glob lane runs its tracked files and never an untracked one", T, (t) => {
  const p = globbed(t);
  p.add("dritte", false);
  const done = p.all();
  assert.equal(done.status, 0, said(done));
  assert.deepEqual([ran(p, "été"), ran(p, "zweite"), ran(p, "dritte")], [1, 1, 0]);
});

test("a new tracked test file runs with no config edit", T, (t) => {
  const p = globbed(t);
  assert.equal(p.all().status, 0);
  p.add("neu");
  const done = p.all();
  assert.equal(done.status, 0, said(done));
  assert.equal(ran(p, "neu"), 1);
});

test("the approval holds after a tracked file is added: no new `trickster approve`", T, (t) => {
  const p = globbed(t);
  p.add("neu");
  const done = p.all();
  assert.doesNotMatch(said(done), /Unapproved/);
  assert.equal(done.status, 0, said(done));
});

test("an unapproved glob lane is refused, naming trickster approve T", T, (t) => {
  const p = globbed(t, ["été"], { approve: false });
  const done = p.all();
  assert.equal(done.status, 1);
  assert.match(said(done), /approve T\b/);
});

test("a glob lane gets the per-file cache: a second run skips every file, one changed file runs alone", T, (t) => {
  const p = globbed(t);
  assert.equal(p.all().status, 0);
  const again = p.all();
  assert.equal(again.status, 0, said(again));
  assert.deepEqual([ran(p, "été"), ran(p, "zweite")], [1, 1], "nothing ran twice");
  put(p.wt, "test/zweite.test.js", `${marker("zweite")}// changed\n`);
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "change one file");
  assert.equal(p.all().status, 0);
  assert.deepEqual([ran(p, "été"), ran(p, "zweite")], [1, 2], "only the changed file ran");
});

test("more than 400 matching files are refused", T, (t) => {
  const p = globbed(t, []);
  for (let at = 0; at < 401; at += 1) put(p.wt, `test/many/t${at}.test.js`, "");
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "many");
  const done = p.all();
  assert.notEqual(done.status, 0);
  assert.match(said(done), /400/);
});

test("a glob outside the repository, or an absolute one, is refused (one inside it is fine)", T, (t) => {
  const inside = globbed(t, ["été"]).all();
  assert.equal(inside.status, 0, said(inside));
  for (const glob of ["../outside/*.test.js", "C:/elsewhere/**/*.test.js"]) {
    const p = globbed(t, ["été"], { glob, approve: false });
    put(p.wt, "trickster.config.json", minimalConfig({ ...p.config, lanes: [{ name: "T", command: HEAD, testGlob: glob, files: ["test/**"] }] }));
    const done = p.all();
    assert.notEqual(done.status, 0, glob);
    assert.match(said(done), /testGlob/, glob);
  }
});

test("changing a lane's testGlob text needs a new approval and runs the whole lane again, never a cached file", T, (t) => {
  const p = globbed(t);
  assert.equal(p.all().status, 0);
  assert.deepEqual([ran(p, "été"), ran(p, "zweite")], [1, 1]);
  put(p.wt, "trickster.config.json", minimalConfig({ ...p.config, lanes: [{ name: "T", command: HEAD, testGlob: "test/*.test.js", files: ["test/**"], cache: true }] }));
  const refused = p.all();
  assert.equal(refused.status, 1, said(refused));
  assert.match(said(refused), /approve T\b/, "the glob text is part of the approval");
  const approved = cli(p, ["approve", "T"]);
  assert.equal(approved.status, 0, approved.stderr);
  const done = p.all();
  assert.equal(done.status, 0, said(done));
  assert.deepEqual([ran(p, "été"), ran(p, "zweite")], [2, 2], "the same files ran again: the glob text is in the cache key");
});
