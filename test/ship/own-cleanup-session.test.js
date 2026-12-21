// #877 part 1, one keep rule more than value 3 lists (for the owner to confirm): a folder a Claude session was active in
// during the last 12 hours stays. The record is <state>/transcript-path.json, { "<cwd>": { session, path, at } }, written
// at every prompt (scripts/hooks/guided-collab.js). The GitHub branch still goes. Fixture: test/helpers/own-cleanup.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { cleaning } = require("../helpers/own-cleanup");

const ago = (hours) => new Date(Date.now() - hours * 3600e3).toISOString();
const record = (p, cwd, at, raw) => fs.writeFileSync(path.join(p.state, "transcript-path.json"), raw ?? JSON.stringify({ [cwd]: { session: "s1", path: "t.jsonl", at } }));
const slashed = (dir) => dir.replace(/\\/g, "/").toUpperCase().slice(0, 1) + dir.replace(/\\/g, "/").slice(1); // mixed slashes, as the hook records them
const open = /a Claude session is open in it/;

function merged(p) {
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 0, p.say(run));
  return run;
}
const staysButGitHub = (p, run) => {
  assert.ok(fs.existsSync(path.join(p.tree, "A", "pr1.txt")), "the folder");
  assert.ok(p.branches().includes("feature/pr1"), "the local branch");
  assert.ok(!p.remoteBranches().includes("feature/pr1"), "the GitHub branch goes");
  assert.match(run.stdout, /^Kept #1: worktree, branch \(a Claude session is open in it/m);
  assert.match(run.stdout, /^Cleaned up #1: GitHub branch$/m);
};
const cleanedUp = (p, run) => {
  assert.equal(fs.existsSync(p.tree), false);
  assert.match(run.stdout, /^Cleaned up #1: worktree, branch, GitHub branch$/m);
};

test("a session recorded in the story's folder less than 12 hours ago: folder and local branch stay, the GitHub branch goes", { timeout: 120000 }, (t) => {
  const p = cleaning(t);
  record(p, slashed(p.tree), ago(1));
  staysButGitHub(p, merged(p));
});

test("a session recorded in a subfolder of the story's folder: the same", { timeout: 120000 }, (t) => {
  const p = cleaning(t);
  record(p, `${slashed(p.tree)}/A`, ago(1));
  staysButGitHub(p, merged(p));
});

test("a session recorded over 12 hours ago: cleaned up", { timeout: 120000 }, (t) => {
  const p = cleaning(t);
  record(p, p.tree, ago(13));
  cleanedUp(p, merged(p));
});

test("a session recorded in another folder: cleaned up", { timeout: 120000 }, (t) => {
  const p = cleaning(t);
  record(p, `${p.tree} other`, ago(1));
  cleanedUp(p, merged(p));
});

test("a record that cannot be read: the folder stays", { timeout: 120000 }, (t) => {
  const p = cleaning(t);
  record(p, "", "", "{ not json");
  const run = merged(p);
  assert.ok(fs.existsSync(path.join(p.tree, "A", "pr1.txt")));
  assert.match(run.stdout, /^Kept #1: worktree[^\n]*cannot be read/m);
});

test("no record file: cleaned up", { timeout: 120000 }, (t) => {
  const p = cleaning(t);
  assert.equal(fs.existsSync(path.join(p.state, "transcript-path.json")), false);
  cleanedUp(p, merged(p));
});

test("worktree remove refuses with the same reason", { timeout: 120000 }, (t) => {
  const p = cleaning(t);
  p.mergedOnGitHub();
  p.age();
  record(p, slashed(p.tree), ago(1));
  const run = p.run("worktree", ["remove", "1"]);
  assert.notEqual(run.status, 0, p.say(run));
  assert.match(p.say(run), open);
  assert.ok(fs.existsSync(path.join(p.tree, "A", "pr1.txt")));
});
