// The screenshot lane's Before checkout: a detached worktree of origin/<base> in a temp folder named
// trickster-before-<pid>-*, with `devEnv.linkDirs` (default node_modules when the checkout has one) linked in as
// junctions to the checkout's copies. Removal unlinks the links first, so git never deletes through them; a worktree
// left by a dead check (Ctrl+C, a killed process) is removed before the next one is added. Tests:
// test/journeys/ui-look.test.js.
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

/** Removes a Before worktree and its temp folder; a folder that stays is a warning, never a failure */
function removeBase(root, dir, names) {
  try {
    for (const name of names) if (isLink(path.join(dir, name))) unlink(path.join(dir, name));
    if (fs.existsSync(dir)) for (const entry of fs.readdirSync(dir)) if (isLink(path.join(dir, entry))) unlink(path.join(dir, entry));
  } catch (error) { console.log(`screenshots: warning: a link in ${dir} not removed (${error.message}); the worktree is kept`); return; }
  try { git(root, "worktree", "remove", "--force", dir); } catch { /* never added, or already gone */ }
  try { fs.rmSync(path.dirname(dir), { recursive: true, force: true, maxRetries: 5 }); } catch (error) {
    console.log(`screenshots: warning: ${path.dirname(dir)} not removed (${error.message})`);
  }
}

/** Prunes missing worktrees and removes the Before worktrees of checks whose process is gone */
function clearStale(root, names) {
  try { git(root, "worktree", "prune"); } catch { /* nothing to prune */ }
  const dirs = git(root, "worktree", "list", "--porcelain").split(/\r?\n/).filter((line) => line.startsWith("worktree ")).map((line) => path.resolve(line.slice(9)));
  for (const dir of dirs) {
    const owner = new RegExp(`^${PREFIX}(\\d+)-`).exec(path.basename(path.dirname(dir)));
    if (path.basename(dir) === "base" && owner && !pidAlive(Number(owner[1]))) removeBase(root, dir, names);
  }
}

/** run(dir) in a fresh Before worktree, removed after (also on Ctrl+C or SIGTERM) */
async function withBase(ctx, base, run) {
  const names = linkNames(ctx.config, ctx.root);
  clearStale(ctx.root, names);
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), `${PREFIX}${process.pid}-`)), "base");
  const onSignal = (signal) => { removeBase(ctx.root, dir, names); process.exit(signal === "SIGINT" ? 130 : 143); };
  process.once("SIGINT", onSignal); process.once("SIGTERM", onSignal);
  try {
    git(ctx.root, "worktree", "add", "--detach", "--quiet", dir, baseRef(ctx.root, base));
    for (const name of names) {
      const from = path.join(ctx.root, name), to = path.join(dir, name);
      if (!fs.existsSync(from) || fs.existsSync(to)) continue;
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.symlinkSync(from, to, "junction");
    }
    return await run(dir);
  } finally {
    process.off("SIGINT", onSignal); process.off("SIGTERM", onSignal);
    removeBase(ctx.root, dir, names);
  }
}

module.exports = { withBase };
