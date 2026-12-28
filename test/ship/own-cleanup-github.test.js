// #877 part 1 (docs/specs/own-cleanup.md, values 2, 3 and 9; card Build 3): the cleanup after a merge on the GitHub route
// (scripts/ship/ci-merge.js, the route this repository uses), after the version commit the merge puts on the PR's
// branch (the local branch and its folder are then one commit behind the PR's last commit), and after `merge --train`.
// Fixture: test/helpers/own-cleanup.js (`github`, `dev`, `prs`, `ghTrain`); temp repositories only, a fake gh, a bare remote.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { templateSet } = require("../helpers/project");
const { read } = require("../helpers/ship");
const { cleaning, J } = require("../helpers/own-cleanup");

const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });

const lines = (run) => run.stdout.split(/\r?\n/).filter(Boolean);
const gone = (p, n = 1) => {
  assert.equal(fs.existsSync(p.treeOf(n)), false, `the folder of #${n}`);
  assert.ok(!p.branches().includes(`feature/pr${n}`), `the local branch of #${n}`);
  assert.ok(!p.remoteBranches().includes(`feature/pr${n}`), `the GitHub branch of #${n}`);
};
const stays = (p, n = 1) => {
  assert.ok(fs.existsSync(path.join(p.treeOf(n), "A", `pr${n}.txt`)), `the folder of #${n}`);
  assert.ok(p.branches().includes(`feature/pr${n}`) && p.remoteBranches().includes(`feature/pr${n}`), `both branches of #${n}`);
};
const quiet = (p, run) => assert.doesNotMatch(p.say(run), /Cleaned up|Kept #/, "no cleanup line");

test("github route: the folder and both branches go after the merge; the cleanup line is the last one", { timeout: 120000 }, (t) => {
  const p = cleaning(t, { github: true, template: tpls });
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 0, p.say(run));
  assert.equal(read(p.file)[0].state, "MERGED");
  assert.equal(lines(run).at(-1), "Cleaned up #1: worktree, branch, GitHub branch", p.say(run));
  gone(p);
  assert.equal(fs.readFileSync(path.join(p.main, "node_modules", "marker.txt"), "utf8"), "main's own\n", "never through a link");
});

test("github route, dev channel: the Version commit leaves the local branch one commit behind; it goes by its own sha, after the tag", { timeout: 120000 }, (t) => {
  const p = cleaning(t, { github: true, dev: true, template: tpls });
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 0, p.say(run));
  const head = p.merges()[0].head;
  assert.match(p.remoteGit("log", "-1", "--format=%s", head), /^Version /, "the merged head is the Version commit");
  assert.notEqual(head, p.heads[0]);
  const tag = lines(run).findIndex((line) => /v0\.1\.\d+-dev\.\d+|Version /.test(line)), last = lines(run).length - 1;
  assert.ok(tag >= 0 && tag < last, p.say(run));
  assert.equal(lines(run)[last], "Cleaned up #1: worktree, branch, GitHub branch", "the cleanup comes last, after the tag");
  gone(p);
});

test("github route, dev channel: a teammate's commit under the Version commit leaves a local tip in the base, which goes", { timeout: 120000 }, (t) => {
  const p = cleaning(t, { github: true, dev: true, template: tpls });
  p.teammate(1); // another commit on the branch, pushed before the merge: the local branch does not have it
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 0, p.say(run));
  assert.equal(read(p.file)[0].state, "MERGED");
  assert.equal(lines(run).at(-1), "Cleaned up #1: worktree, branch, GitHub branch", p.say(run));
  gone(p);
});

test("github route, dev channel: a push after the merge keeps the folder and both branches", { timeout: 120000 }, (t) => {
  const p = cleaning(t, { github: true, dev: true, template: tpls });
  p.afterMerge(`git("--git-dir", remote, "update-ref", "refs/heads/feature/pr1", ${J(p.base)});`);
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 0, p.say(run));
  assert.equal(p.routerError(), "");
  assert.ok(fs.existsSync(path.join(p.tree, "A", "pr1.txt")) && p.branches().includes("feature/pr1"));
  assert.equal(p.remoteGit("rev-parse", "refs/heads/feature/pr1"), p.base);
  assert.match(run.stdout, /^Kept #1: [^\n]*moved since the merge/m);
});

test("github route: a refused merge removes nothing and prints no cleanup line", { timeout: 120000 }, (t) => {
  const p = cleaning(t, { github: true, template: tpls });
  const run = p.run("merge", ["1"], { env: { ...p.env, FAKE_GH_MERGE_REFUSE: "1" } });
  assert.notEqual(run.status, 0, p.say(run));
  assert.equal(read(p.file)[0].state, "OPEN");
  stays(p);
  quiet(p, run);
});

test("github route: an error answer after GitHub took the merge is read again (#1484): the cleanup follows", { timeout: 120000 }, (t) => {
  const p = cleaning(t, { github: true, template: tpls });
  const run = p.run("merge", ["1"], { env: { ...p.env, FAKE_GH_MERGE_FAIL_AFTER: "1" } });
  assert.equal(run.status, 0, p.say(run));
  assert.match(run.stdout, /^Cleaned up #1:/m);
});

test("github route: the cleanup makes two more GitHub calls and at most 9 more git starts than the knob off, which starts no git for a worktree or a branch", { timeout: 120000 }, (t) => {
  const on = cleaning(t, { github: true, template: tpls }), off = cleaning(t, { github: true, template: tpls, config: { work: { profiles: { normal: { cleanup: "off" } } } } });
  on.countGit(); off.countGit();
  const [ran, quietRun] = [on.run("merge", ["1"]), off.run("merge", ["1"])];
  assert.equal(ran.status, 0, on.say(ran));
  assert.equal(quietRun.status, 0, off.say(quietRun));
  assert.match(ran.stdout, /^Cleaned up #1:/m);
  quiet(off, quietRun);
  assert.equal(on.calls().length - off.calls().length, 2, `GitHub calls: ${J(on.calls().map((a) => a.slice(0, 2).join(" ")))} against ${J(off.calls().map((a) => a.slice(0, 2).join(" ")))}`);
  const worked = off.starts().filter((args) => args.includes("worktree") && args.includes("remove") && args.some((one) => /story/.test(one)) || args.includes("update-ref") && args.some((one) => /refs\/heads\/feature\/pr1$/.test(one)) || args.some((one) => one.startsWith("--force-with-lease=")));
  assert.deepEqual(worked, [], "the knob off: no worktree or branch work");
  // measured: 9 starts for a story with a folder and both branches (fetch, ls-remote, for-each-ref, worktree list, merge-base, status, worktree remove, update-ref, push)
  assert.ok(on.starts().length - off.starts().length <= 9, `git starts: ${on.starts().length} against ${off.starts().length}`);
});

test("merge --train: every merged story's folder and branches go, one line each, after the train's own last line; a PR that did not merge stays", { timeout: 120000 }, (t) => {
  const p = cleaning(t, { prs: [{}, {}, { story: { approved: false } }], template: tpls }); // #3 is not ready for the train
  const run = p.train();
  assert.equal(run.status, 0, p.say(run));
  assert.deepEqual(p.states(), { 1: "MERGED", 2: "MERGED", 3: "OPEN" });
  gone(p, 1); gone(p, 2); stays(p, 3);
  const all = lines(run), last = all.findIndex((line) => /^Train: PR #1, #2: green, merged/.test(line));
  assert.ok(last >= 0, p.say(run));
  assert.deepEqual(all.slice(last + 1), ["Cleaned up #1: worktree, branch, GitHub branch", "Cleaned up #2: worktree, branch, GitHub branch"]);
});

test("merge --train on the dev channel: the Version commit is on the group's last PR; its local branch goes by its own sha", { timeout: 120000 }, (t) => {
  const p = cleaning(t, { prs: 2, dev: true, template: tpls });
  const run = p.train();
  assert.equal(run.status, 0, p.say(run));
  assert.match(p.remoteGit("log", "-1", "--format=%s", p.merges().at(-1).head), /^Version /);
  gone(p, 1); gone(p, 2);
  assert.equal(lines(run).at(-1), "Cleaned up #2: worktree, branch, GitHub branch", p.say(run));
});

test("merge --train: a train stopped at its first merge removes nothing", { timeout: 120000 }, (t) => {
  const p = cleaning(t, { prs: 2, template: tpls });
  p.env.FAKE_GH_MERGE_REFUSE = "1"; // GitHub refuses the first PR's merge: the train stops
  const run = p.train();
  assert.notEqual(run.status, 0, p.say(run));
  stays(p, 1); stays(p, 2);
  quiet(p, run);
});

test("merge --train on the GitHub route: the members are closed by the train, not merged on GitHub; they stay, with the reason", { timeout: 120000 }, (t) => {
  const p = cleaning(t, { prs: 2, ghTrain: true });
  const run = p.train();
  assert.equal(run.status, 0, p.say(run));
  assert.equal(p.merges().length, 1, "the train merged");
  stays(p, 1); stays(p, 2);
  assert.match(run.stdout, /^Kept #1: [^\n]*not merged/m);
  assert.match(run.stdout, /^Kept #2: [^\n]*not merged/m);
  assert.doesNotMatch(run.stdout, /^Cleaned up #/m);
});
