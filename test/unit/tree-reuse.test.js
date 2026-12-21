// #438 Fix 5 (docs/specs/workflow-simplify-part2.md "Tree reuse"): a `check --light` whose head differs from a saved green
// but whose tree (`HEAD^{tree}`) equals it reuses that green, prints `reused (tree)` and writes an entry for the new head,
// so a second check at that head reuses it by sha; one changed byte reuses nothing. The check is run as a person runs it,
// in a real git project in a temp folder (spaces, non-ASCII letters), lanes A and B approved.
const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { fixture, seed, check, count, put } = require("../helpers/lanes");
const { gitIn } = require("../helpers/project");

const T = { timeout: 240000 };
const said = (done) => `${done.stdout}${done.stderr}`;
const head = (p) => gitIn(p.wt, "rev-parse", "HEAD").trim();

/** feature/x one commit past the base touching lane A, checked green once (A ran once) */
function greened(t) {
  const p = fixture(t);
  seed(p);
  put(p.wt, "A/input.txt", "changed é");
  gitIn(p.wt, "add", "-A");
  gitIn(p.wt, "commit", "-qm", "change lane A");
  const first = check(p, ["--light"]);
  assert.equal(first.status, 0, said(first));
  assert.equal(count(p, "A"), 1);
  return p;
}

test("an amended commit with the same tree reuses the green, runs no lane, and gets its own entry", T, (t) => {
  const p = greened(t);
  const before = head(p);
  gitIn(p.wt, "commit", "--amend", "-qm", "change lane A, reworded");
  assert.notEqual(head(p), before);
  const done = check(p, ["--light"]);
  assert.equal(done.status, 0, said(done));
  assert.match(said(done), /reused \(tree\)/i);
  assert.equal(count(p, "A"), 1, "lane A did not run again");
  const again = check(p, ["--light"]);
  assert.match(said(again), new RegExp(`Reused green check of ${head(p)}`), "the new head has its own green");
  assert.doesNotMatch(said(again), /reused \(tree\)/i);
});

test("a rebase that keeps the tree reuses the green the same way", T, (t) => {
  const p = greened(t);
  const before = head(p);
  // a later committer date: in the commit's own second, git rebuilds the very same commit (a fast runner, #452)
  const later = { ...process.env, GIT_COMMITTER_DATE: new Date(Date.now() + 60000).toISOString() };
  execFileSync("git", ["-c", "core.autocrlf=false", "rebase", "--force-rebase", "-q", "main"], { cwd: p.wt, env: later, windowsHide: true, stdio: "pipe" });
  assert.notEqual(head(p), before, "the rebase made a new commit");
  const done = check(p, ["--light"]);
  assert.equal(done.status, 0, said(done));
  assert.match(said(done), /reused \(tree\)/i);
  assert.equal(count(p, "A"), 1);
});

test("one changed byte reuses nothing: the lane runs again", T, (t) => {
  const p = greened(t);
  put(p.wt, "A/input.txt", "changed é!");
  gitIn(p.wt, "add", "-A");
  gitIn(p.wt, "commit", "-qm", "one more byte");
  const done = check(p, ["--light"]);
  assert.equal(done.status, 0, said(done));
  assert.doesNotMatch(said(done), /reused/i);
  assert.equal(count(p, "A"), 2);
});

test("a dirty tree is never reused", T, (t) => {
  const p = greened(t);
  gitIn(p.wt, "commit", "--amend", "-qm", "reworded");
  put(p.wt, "A/input.txt", "dirty edit");
  const done = check(p, ["--light"]);
  assert.doesNotMatch(said(done), /reused \(tree\)/i);
});
