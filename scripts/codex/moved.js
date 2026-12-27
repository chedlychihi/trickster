// #1283: a job collected although its story's branch got commits after `codex run`; and the tail of every collect.
// Tests: test/codex/codex-collect-moved.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { saveJob, record } = require("./jobs");
const { git, snapshot, checkGitSetup, changeSet, tipOf, holderOf, isDirty, bothText, dirtyText, wayOut, refusal } = require("./tree");

/**
 * Asked before the lanes: did the branch move since the job started, and may this job go on top of it?
 * `target` is the job's tree. Returns the tip as seen, the commit that stands for the base and the paths the branch changed.
 */
function movedOn(main, job, real, target) {
  const tip = tipOf(main, job.branch);
  if (!tip || tip === job.base) return { tip, base: job.base, paths: [] };
  const both = bothText(job.branch, tip, git(job.worktree, ["rev-parse", "HEAD"]).trim());
  const no = (start) => refusal(`${start}; ${both}. ${wayOut(job.id)}`);
  if (real !== job.base) throw no("The story's branch moved on and the job has merges of its own");
  try { git(main, ["merge-base", "--is-ancestor", job.base, tip]); } catch { throw no("The story's branch was rewritten after the job started"); }
  const dir = holderOf(main, job.branch);
  if (dir && isDirty(dir)) throw refusal(dirtyText(both));
  const paths = git(main, ["diff", "--no-ext-diff", "--no-renames", "--name-only", "-z", job.base, tip]).split("\0").filter(Boolean);
  // case-blind: two spellings are one file on Windows
  const own = new Map(changeSet(job).map((one) => [one.path.toLowerCase(), one.path]));
  const atTip = (name) => { try { return git(main, ["cat-file", "blob", `${tip}:${name}`], { encoding: "buffer" }); } catch { return null; } };
  const same = (name, mine) => {
    const theirs = atTip(name);
    return name === mine && (theirs ? Boolean(target.get(mine)?.equals(theirs)) : !target.has(mine));
  };
  const shared = paths.flatMap((name) => { const mine = own.get(name.toLowerCase()); return mine === undefined || same(name, mine) ? [] : [mine]; });
  if (shared.length) throw no(`The job and the story's branch both changed: ${shared.join(", ")}`);
  return { tip, base: tip, paths };
}

/** The stage goes to the tip; the tree it must end with is the job's, the branch's own paths as the tip's checkout has them */
function treeOn(stage, main, job, on, target) {
  if (on.base === job.base) return target;
  git(stage, ["fetch", "--no-tags", "--", main, `refs/heads/${job.branch}`]);
  git(stage, ["checkout", "-q", "-B", job.branch, on.base]);
  const at = snapshot(stage), tree = new Map(target);
  for (const name of on.paths) if (at.has(name)) tree.set(name, at.get(name)); else tree.delete(name);
  return tree;
}

/** The job clone follows the published commit; the branch's own paths are written or deleted there, and only those */
function follow(job, from, { head, real, paths }) {
  git(job.worktree, ["fetch", "--no-tags", "--", from, head]);
  if (git(job.worktree, ["rev-parse", "HEAD"]).trim() !== head) git(job.worktree, ["update-ref", `refs/heads/${job.branch}`, head, real]);
  git(job.worktree, ["reset", "--mixed", head]);
  const kept = new Set(git(job.worktree, ["ls-files", "-z"]).split("\0"));
  for (const name of paths) if (!kept.has(name)) fs.rmSync(path.join(job.worktree, name), { force: true });
  const restore = paths.filter((name) => kept.has(name));
  // on stdin: hundreds of paths do not fit a Windows command line
  if (restore.length) git(job.worktree, ["--literal-pathspecs", "restore", `--source=${head}`, "--worktree", "--pathspec-from-file=-", "--pathspec-file-nul"], { input: restore.join("\0") });
}

/** The record and facts of a published commit (`made` is what `job.publishing` saved), then the ship is asked for */
function finish(root, store, job, made) {
  const { head, testsCommit, failing } = made;
  const { publishing, ...rest } = job;
  const done = { ...rest, state: "collected", testsCommit, head, failing, collectedAt: new Date().toISOString() };
  saveJob(store, done);
  if (made.tests) record(store, job, "tests-written", { commit: testsCommit, failing });
  record(store, job, "built", { commit: head, report: job.report, ...(job.part ? { part: job.part } : {}), ...(made.held ? { concerns: true } : {}) });
  try { // #1256 value 2: the ship is asked for at once; a failure never undoes the collect
    const line = require("../ship/auto-next").autoShip(root, store, job.id);
    if (line) console.log(line);
  } catch (error) { console.error(`auto-ship not asked: ${error.message}`); }
  return done;
}

/** A collect stopped after the move, known by the saved sha only: finished with no lane. Null: not that case */
function interrupted(root, main, store, job) {
  const made = job.publishing;
  if (!made) return null;
  checkGitSetup(job);
  if (tipOf(main, job.branch) !== made.head && tipOf(job.worktree, job.branch) !== made.head) return null;
  follow(job, main, made);
  const done = finish(root, store, job, made);
  console.log(`Finished the interrupted collect of #${job.id}; no lane ran again`);
  return done;
}

module.exports = { movedOn, treeOn, follow, finish, interrupted };
