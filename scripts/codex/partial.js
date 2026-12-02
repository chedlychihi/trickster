// `codex collect --partial` and `codex discard` (#438 Fix 9d, docs/specs/workflow-simplify-part3.md): a done or red job
// (a timeout included) is applied as one `wip: #<id> Codex run <n>` commit without the final tests (so it takes no heavy
// slot; the next check runs them), or closed with nothing applied, its clone and report set aside. A live runner is refused.
// Tests: test/codex-partial.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { acquireCoordinator } = require("../lib/coordinator");
const { pidAlive } = require("../lib/parent-watch");
const { context, readJob, saveJob, setAside } = require("./jobs");
const { git, snapshot, sameTree, clone, checkGitSetup } = require("./tree");
const { materialize, commit } = require("./collect");

/** The job to close: done or red; a live runner is refused */
function closable(store, item, what) {
  const job = readJob(store, item.id);
  if (!job) throw new Error(`No Codex job to ${what}`);
  if (job.state === "running" && pidAlive(job.runnerPid)) throw new Error(`Cannot ${what} #${item.id}: its runner is still running (pid ${job.runnerPid}); wait for it or stop it first`);
  if (job.state === "collected") throw new Error(`Cannot ${what} #${item.id}: the job is collected already`);
  if (!["done", "red", "running"].includes(job.state)) throw new Error(`Cannot ${what} a ${job.state} job`);
  return job;
}

async function partial(root, text, { env = process.env } = {}) {
  const { store, config, item } = context(root, text, env);
  if (!config.enabled) return { off: true };
  const release = acquireCoordinator(path.join(store.dir, "codex.lock"));
  try {
    const job = closable(store, item, "collect");
    checkGitSetup(job);
    if (git(job.worktree, ["rev-parse", "HEAD"]).trim() !== job.base) throw new Error("Job HEAD moved since start; review its commits before collection");
    if (git(job.worktree, ["branch", "--show-current"]).trim() !== job.branch) throw new Error("Job branch changed since start");
    const target = snapshot(job.worktree);
    const before = git(job.worktree, ["log", "--format=%s", job.base]).split(/\r?\n/).filter((line) => line.startsWith(`wip: #${item.id} Codex run `)).length;
    const stage = fs.mkdtempSync(path.join(path.dirname(job.worktree), `collect-${job.id}-`));
    try {
      clone(job.worktree, stage, job.base, job.branch);
      materialize(stage, target, true); materialize(stage, target, false);
      sameTree(target, snapshot(stage));
      const head = commit(stage, `wip: #${item.id} Codex run ${before + 1}`);
      checkGitSetup(job);
      git(job.worktree, ["fetch", "--no-tags", "--", stage, job.branch]);
      git(job.worktree, ["update-ref", `refs/heads/${job.branch}`, head, job.base]);
      git(job.worktree, ["reset", "--mixed", head]);
      const done = { ...job, state: "collected", partial: true, head, collectedAt: new Date().toISOString() };
      saveJob(store, done);
      return done;
    } finally {
      const parent = fs.realpathSync.native(path.dirname(job.worktree));
      if (path.dirname(fs.realpathSync.native(stage)) === parent && path.basename(stage).startsWith(`collect-${job.id}-`)) fs.rmSync(stage, { recursive: true, force: true });
    }
  } finally { release(); }
}

async function discard(root, text, { env = process.env } = {}) {
  const { store, config, item } = context(root, text, env);
  if (!config.enabled) return { off: true };
  const release = acquireCoordinator(path.join(store.dir, "codex.lock"));
  try {
    const job = closable(store, item, "discard");
    setAside(store, job);
    return { ...job, state: "discarded" };
  } finally { release(); }
}

module.exports = { partial, discard };
