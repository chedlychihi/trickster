// Base sync of the ship flow: fetches and validates the base branch before a merge or ship.
const { git } = require("./context");

function syncBase(root, base) {
  // Ask git to validate the name before it becomes a ref or fetch argument.
  try { git(root, "check-ref-format", "--branch", base); } catch { throw new Error(`invalid base branch: ${base}`); }
  git(root, "fetch", "--quiet", "origin", `refs/heads/${base}:refs/remotes/origin/${base}`);
  const ref = `origin/${base}`;
  const behind = Number(git(root, "rev-list", "--count", `HEAD..${ref}`));
  if (!behind) return { behind: 0 };
  console.log(`Behind ${ref} by ${behind}; merging ${ref}`);
  try { git(root, "merge", "--no-edit", ref); } catch {
    const conflicts = git(root, "diff", "--name-only", "--diff-filter=U", "-z").split("\0").filter(Boolean);
    if (conflicts.length) return { behind, conflicts };
    throw new Error(`merge ${ref} failed; resolve the merge before shipping`);
  }
  return { behind };
}

module.exports = { syncBase };
