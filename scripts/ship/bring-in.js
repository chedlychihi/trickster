// #756 value 4: a PR behind its base is brought up to it by the merge itself (no re-ship by an agent): main merged in by git
// plumbing (no checkout), pushed to the PR's branch, CI runs again on the new head. A conflict stops with a line and pushes
// nothing; a fork's PR and a head `merge.behindOk` accepts are left as they are. Tests: test/journeys/merge-pipeline.test.js.
const { git } = require("./context");
const { ghJson } = require("../lib/gh");
const { remoteBase } = require("../lib/branches");

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** → the PR as GitHub shows it after the push (or `pr` itself when it is not behind) */
async function bringIn(ctx, gate, repo, pr) {
  const base = pr.baseRefName || gate.config.branches.base, ref = `refs/trickster-merge/behind-${process.pid}`;
  if (pr.isCrossRepository !== false) return pr;
  let merge;
  try {
    git(ctx.root, "fetch", "--quiet", "origin", `refs/heads/${base}:${remoteBase(base)}`, `+refs/pull/${pr.number}/head:${ref}`);
    if (git(ctx.root, "rev-parse", ref).toLowerCase() !== pr.headRefOid.toLowerCase()) throw new Error("PR head moved during the wait; run merge again");
    const since = git(ctx.root, "rev-parse", remoteBase(base));
    try { git(ctx.root, "merge-base", "--is-ancestor", since, ref); return pr; } catch { /* behind: merged below */ }
    if (require("./ci-merge").acceptBehind(ctx, gate, pr)) return pr; // #866 merges it as it is
    merge = require("./dev-release").upToDate(ctx.root, pr, pr.headRefOid, { sha: since, name: base });
  } catch (error) {
    if (error.conflict) throw new Error(`behind ${base} with a conflict in ${error.conflict.files.join(", ")}: the pr-shipper resolves it`);
    throw error;
  } finally { try { git(ctx.root, "update-ref", "-d", ref); } catch { /* never fetched */ } }
  git(ctx.root, "push", "--quiet", "origin", `${merge}:refs/heads/${pr.headRefName}`); // a fast-forward: a head that moved since refuses it
  console.log(`behind ${base}: merged it in (${merge.slice(0, 7)}), CI runs again`);
  for (let tries = 0; tries < 30; tries += 1) {
    const now = ghJson(["pr", "view", String(pr.number), "--repo", repo, "--json", require("./merge").PR_FIELDS], { cwd: ctx.root });
    if (now.headRefOid === merge) return now;
    await pause(2000);
  }
  throw new Error(`PR #${pr.number} does not show the merged-in head ${merge.slice(0, 7)} yet; run trickster merge ${pr.number} again`);
}

module.exports = { bringIn };
