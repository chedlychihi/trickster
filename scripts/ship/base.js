// Base sync of the ship flow: fetches and validates the base branch before a merge or ship.
const { git } = require("./context");
const { remoteBase } = require("../lib/branches");

/** Merge origin/<base> into HEAD → { behind[, conflicts] }; a conflict stays open for the builder, unless `abort` ends it */
function syncBase(root, base, { abort = false } = {}) {
  // Ask git to validate the name before it becomes a ref or fetch argument.
  try { git(root, "check-ref-format", "--branch", base); } catch { throw new Error(`invalid base branch: ${base}`); }
  git(root, "fetch", "--quiet", "origin", `refs/heads/${base}:${remoteBase(base)}`);
  const ref = remoteBase(base), name = `origin/${base}`;
  const behind = Number(git(root, "rev-list", "--count", `HEAD..${ref}`));
  if (!behind) return { behind: 0 };
  console.log(`Behind ${name} by ${behind}; merging ${name}`);
  try { git(root, "merge", "--no-edit", ref); } catch {
    const conflicts = git(root, "diff", "--name-only", "--diff-filter=U", "-z").split("\0").filter(Boolean);
    if (conflicts.length) { if (abort) git(root, "merge", "--abort"); return { behind, conflicts }; } // abort: the catch-up leaves no open merge (story #742)
    throw new Error(`merge ${name} failed; resolve the merge before shipping`);
  }
  return { behind };
}

module.exports = { syncBase };
