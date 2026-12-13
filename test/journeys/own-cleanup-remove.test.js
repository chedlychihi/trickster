// #877 part 1 (docs/specs/own-cleanup.md, values 1 and 3): `trickster worktree remove <story>` is the command form of
// "what may go". It removes a merged story's clean, quiet folder (its links first, never through a link) and, for every
// condition of value 3 taken alone, keeps the folder and says why. Unreadable git, GitHub or story list keeps everything.
// Interface chosen by these tests: a refusal is exit 1 with the reason in the output (wording per case below).
// Fixture: test/helpers/own-cleanup.js: PR #1 merged on the fake GitHub, its head in the base, the folder five hours old.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { read, put } = require("../helpers/ship");
const { cleaning } = require("../helpers/own-cleanup");

test("remove: a merged story's quiet folder goes; the linked folder's contents and a linked outside folder stay; ignored files are counted", { timeout: 120000 }, (t) => {
  const p = cleaning(t);
  const outside = path.join(p.dir, "outside é");
  fs.mkdirSync(outside);
  fs.writeFileSync(path.join(outside, "keep.txt"), "not the worktree's\n");
  fs.symlinkSync(outside, path.join(p.tree, "linked-out"), "junction");
  fs.writeFileSync(path.join(p.tree, ".env"), "SECRET=1\n");
  p.mergedOnGitHub();
  p.age();
  const run = p.run("worktree", ["remove", "1"]);
  assert.equal(run.status, 0, p.say(run));
  assert.equal(fs.existsSync(p.tree), false, "the folder");
  assert.match(run.stdout, /\b1 ignored file/);
  assert.equal(fs.readFileSync(path.join(p.main, "node_modules", "marker.txt"), "utf8"), "main's own\n", "the project's linked folder");
  assert.equal(fs.readFileSync(path.join(outside, "keep.txt"), "utf8"), "not the worktree's\n", "a link inside is never followed");
  assert.equal(p.trees(), 2, "main and the folder the command ran from");
});

/** [name, reason, { setup(p), merged: false (PR #1 is still open), move: false (the base lacks its head), age: false, config, cwd, env }] */
const CASES = [
  ["a changed file", /changed file/, { setup: (p) => fs.writeFileSync(path.join(p.tree, "A", "pr1.txt"), "unfinished\n") }],
  ["an untracked file", /untracked/, { setup: (p) => fs.writeFileSync(path.join(p.tree, "new.txt"), "unfinished\n") }],
  ["a file changed in the last 2 hours", /2 hours/, { age: false }],
  ["a listed agent younger than 12 hours", /an agent works on it/, { setup: (p) => assert.equal(p.hold().status, 0) }],
  ["a PR that is not merged on GitHub", /not merged/, { merged: false }],
  ["a PR whose branch is not the story's branch", /does not match/, { setup: (p) => put(p.dir, "github.json", JSON.stringify(read(p.file).map((pr) => ({ ...pr, headRefName: "feature/other" })))) }],
  ["a commit made after the merge (the tip is not the merged commit)", /moved since the merge/, { setup: (p) => p.git("-C", p.tree, "commit", "--allow-empty", "-qm", "late work") }],
  ["a merge that left no head in the base (squash or rebase)", /merged as a new commit, remove by hand/, { move: false }],
  ["a protected branch", /protected/, { config: { branches: { base: "main", protected: ["main", "feature/pr1"] } } }],
  ["another open PR built on the branch", /open PR/, { setup: (p) => p.addPrs({ number: 3, state: "OPEN", title: "Stacked", body: "", headRefName: "feature/stacked", headRefOid: p.base,
    baseRefName: "feature/pr1", url: "https://example.test/pr/3", isCrossRepository: false, createdAt: "2026-11-01T09:00:00.000Z" }) }],
  ["the main folder", /main folder/, { worktree: false, setup: (p) => p.git("checkout", "-q", "feature/pr1") }],
  ["the folder the command runs from", /runs from/, { cwd: (p) => p.tree }],
  ["GitHub that cannot be read", /GitHub[^\n]*cannot be read/, { env: { FAKE_GH_DOWN: "1" } }],
  ["a story list that cannot be read", /story list[^\n]*cannot be read/, { setup: (p) => fs.writeFileSync(path.join(p.state, "stories.json"), "{ not json") }],
  ["git that cannot be read (the fetch of the base fails)", /git[^\n]*cannot be read/, { setup: (p) => p.git("remote", "set-url", "origin", path.join(p.dir, "missing é.git")) }],
];

for (const [name, reason, how] of CASES) {
  test(`remove: ${name} alone keeps the folder and the branch, and the line says why`, { timeout: 120000 }, (t) => {
    const p = cleaning(t, { worktree: how.worktree !== false, config: how.config });
    if (how.merged !== false) p.mergedOnGitHub({ move: how.move !== false });
    how.setup?.(p);
    if (how.age !== false && fs.existsSync(p.tree)) p.age();
    const run = p.run("worktree", ["remove", "1"], { cwd: how.cwd ? how.cwd(p) : p.wt, env: { ...p.env, ...how.env } });
    assert.notEqual(run.status, 0, p.say(run));
    assert.match(p.say(run), reason);
    assert.ok(fs.existsSync(path.join(how.worktree === false ? p.main : p.tree, "A", "pr1.txt")), "the folder and its files");
    assert.equal(p.git("-C", how.worktree === false ? p.main : p.tree, "rev-parse", "--is-inside-work-tree").trim(), "true", "git still knows the folder");
    assert.equal(fs.existsSync(path.join(p.main, "node_modules", "marker.txt")), true);
  });
}

test("remove: a fresh branch without a commit and without a linked PR stays, even though its tip is in the base", { timeout: 120000 }, (t) => {
  const p = cleaning(t);
  assert.equal(p.run("story", ["add", "Fresh one", "--kind", "chore", "--branch", "feature/fresh"]).status, 0);
  const fresh = path.join(p.dir, "fresh é");
  p.git("worktree", "add", "-q", "-b", "feature/fresh", fresh, p.base);
  p.mergedOnGitHub();
  p.age(fresh);
  const run = p.run("worktree", ["remove", "2"]);
  assert.notEqual(run.status, 0, p.say(run));
  assert.match(p.say(run), /no PR is linked/);
  assert.ok(fs.existsSync(fresh), "the folder");
  assert.ok(p.branches().includes("feature/fresh"));
});
