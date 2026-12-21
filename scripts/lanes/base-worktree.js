// A throwaway detached worktree in a temp folder named <prefix><pid>-*: the screenshot lane's Before checkout (origin/<base>,
// prefix trickster-before-) and the merge gate's copy of a PR's head commit (prefix trickster-merge-,
// scripts/ship/merge-gate.js), with `devEnv.linkDirs` (default node_modules when the checkout has one) linked in as
// junctions to the checkout's copies. Removal unlinks the links first, so git never deletes through them; a worktree
// left by a dead process (Ctrl+C, a killed process) is removed before the next one of its prefix is added. Tests:
// test/unit/ui-look.test.js, test/merge/ship-merge.test.js.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { git } = require("../ship/context");
const { baseRef } = require("../checks/feature-tests");
const { pidAlive } = require("../lib/parent-watch");
const { isInside } = require("../lib/config");

const PREFIX = "trickster-before-";

const linkNames = (config, root) => {
  const named = config.devEnv?.linkDirs || [];
  if (named.length) return named.filter(isInside); // never a link outside the worktree
  return fs.existsSync(path.join(root, "node_modules")) ? ["node_modules"] : [];
};
const isLink = (file) => { try { return fs.lstatSync(file).isSymbolicLink(); } catch { return false; } };
function unlink(file) {
  try { fs.unlinkSync(file); } catch (error) { if (error.code === "EPERM" || error.code === "EISDIR") fs.rmdirSync(file); else throw error; }
}

/** Removes a worktree and its temp folder; a folder that stays is a warning, never a failure */
function removeBase(root, dir, names, label = "screenshots") {
  try {
    for (const name of names) if (isLink(path.join(dir, name))) unlink(path.join(dir, name));
    if (fs.existsSync(dir)) for (const entry of fs.readdirSync(dir)) if (isLink(path.join(dir, entry))) unlink(path.join(dir, entry));
  } catch (error) { console.log(`${label}: warning: a link in ${dir} not removed (${error.message}); the worktree is kept`); return; }
  try { git(root, "worktree", "remove", "--force", dir); } catch { /* never added, or already gone */ }
  try { fs.rmSync(path.dirname(dir), { recursive: true, force: true, maxRetries: 5 }); } catch (error) {
    console.log(`${label}: warning: ${path.dirname(dir)} not removed (${error.message})`);
  }
}

/** Prunes missing worktrees and removes the worktrees of `prefix` whose process is gone */
function clearStale(root, names, prefix, label) {
  // #919: a prune would forget a folder that lost its .git file (lost-worktree): with one listed, no prune
  try { if (!require("../hooks/lost-worktree").notes(root).length) git(root, "worktree", "prune"); } catch { /* nothing to prune */ }
  const dirs = git(root, "worktree", "list", "--porcelain").split(/\r?\n/).filter((line) => line.startsWith("worktree ")).map((line) => path.resolve(line.slice(9)));
  for (const dir of dirs) {
    const owner = new RegExp(`^${prefix}(\\d+)-`).exec(path.basename(path.dirname(dir)));
    if (path.basename(dir) === "base" && owner && !pidAlive(Number(owner[1]))) removeBase(root, dir, names, label);
  }
}

/**
 * run(dir) in a fresh detached worktree of origin/<base>, or of `commit` (a PR's head), removed after (also on Ctrl+C or
 * SIGTERM). `config` names the links (default ctx.config); `prefix` and `label` tell one caller's worktrees from another's.
 */
async function withBase(ctx, base, run, { commit, prefix = PREFIX, config = ctx.config, label = "screenshots" } = {}) {
  const names = linkNames(config, ctx.root);
  clearStale(ctx.root, names, prefix, label);
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), `${prefix}${process.pid}-`)), "base");
  const onSignal = (signal) => { removeBase(ctx.root, dir, names, label); process.exitCode = signal === "SIGINT" ? 130 : 143; };
  const onInt = () => onSignal("SIGINT"), onTerm = () => onSignal("SIGTERM");
  process.once("SIGINT", onInt); process.once("SIGTERM", onTerm);
  try {
    git(ctx.root, "worktree", "add", "--detach", "--quiet", dir, commit || baseRef(ctx.root, base));
    for (const name of names) {
      const from = path.join(ctx.root, name), to = path.join(dir, name);
      if (!fs.existsSync(from) || fs.existsSync(to)) continue;
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.symlinkSync(from, to, "junction");
    }
    return await run(dir);
  } finally {
    process.off("SIGINT", onInt); process.off("SIGTERM", onTerm);
    removeBase(ctx.root, dir, names, label);
  }
}

module.exports = { withBase, isLink, unlink };
