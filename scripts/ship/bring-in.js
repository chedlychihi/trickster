// #756 value 4: a PR behind its base is brought up to it by the merge itself (no re-ship by an agent): main merged in by git
// plumbing (no checkout), pushed to the PR's branch, CI runs again on the new head. #1483: one that is behind cleanly and shares no
// file merges as it is (behind-ok.js); #1232: only a story's branch of this clone is merged into. A conflict stops with a line and
// pushes nothing; a fork's PR is left as it is. Tests: test/merge/merge-pipeline.test.js, test/ship/behind-ok-merge.test.js.
const { git } = require("./context");
const { clean } = require("./pr-checks");
const { ghJson } = require("../lib/gh");
const { remoteBase, isProtected } = require("../lib/branches");

const ok = (root, ...args) => { try { git(root, ...args); return true; } catch { return false; } };
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** #1232: a merge puts the base into a story's branch of this clone only; the story's link decides, never its title */
function ownerMerges(ctx, config, pr, base, why) {
  const items = require("../story/store").openStore(ctx.root, { config }).read().items;
  if (items.some((one) => one.link?.pr === pr.number || one.link?.branch === pr.headRefName)) return;
  throw new Error(`behind ${base}: the branch's owner merges the base in${why ? ` (${clean(why).slice(0, 200)})` : ""}`);
}

/**
 * → the PR as GitHub shows it after the push (or `pr` itself when it is not behind, or not ours to push to: a fork, a protected
 * branch, a branch outside the config's work-branch prefixes; the old "behind main" refusal stands for those). `fields`: the --json fields of a PR
 * read (merge.js PR_FIELDS). `gates`: runs the merge's gates at the old head once the PR is known behind and clean, before the push
 */
async function bringIn(ctx, gate, repo, pr, fields, gates) {
  const base = pr.baseRefName || gate.config.branches.base, ref = `refs/trickster-merge/behind-${process.pid}`;
  if (pr.isCrossRepository !== false || isProtected(gate.config, pr.headRefName)) return pr;
  if (!(gate.config.branches.prefixes || []).some((one) => pr.headRefName.startsWith(`${one}/`))) return pr; // a work branch of this project's own prefixes only
  const said = {};
  let merge;
  try {
    git(ctx.root, "fetch", "--quiet", "origin", `refs/heads/${base}:${remoteBase(base)}`, `+refs/pull/${pr.number}/head:${ref}`);
    if (git(ctx.root, "rev-parse", ref).toLowerCase() !== pr.headRefOid.toLowerCase()) throw new Error("PR head moved during the wait; run merge again");
    const since = git(ctx.root, "rev-parse", remoteBase(base));
    if (ok(ctx.root, "merge-base", "--is-ancestor", since, ref) || require("./ci-merge").acceptBehind(ctx, gate, pr, { said })) return pr;
    merge = require("./dev-release").upToDate(ctx.root, pr, pr.headRefOid, { sha: since, name: base });
  } catch (error) {
    if (error.conflict) throw new Error(`behind ${base} with a conflict in ${error.conflict.files.join(", ")}: the pr-shipper resolves it`);
    throw error;
  } finally { ok(ctx.root, "update-ref", "-d", ref); }
  ownerMerges(ctx, gate.config, pr, base, said.why);
  await gates();
  git(ctx.root, "push", "--quiet", "origin", `${merge}:refs/heads/${pr.headRefName}`); // a fast-forward: a head that moved since refuses it
  require("./own-start").moved(ctx, merge);
  console.log(`behind ${base}: merged it in (${merge.slice(0, 7)}), CI runs again`);
  for (let tries = 0; tries < 30; tries += 1) {
    const now = ghJson(["pr", "view", String(pr.number), "--repo", repo, "--json", fields], { cwd: ctx.root });
    if (now.headRefOid === merge) return now;
    await pause(2000);
  }
  throw new Error(`PR #${pr.number} does not show the merged-in head ${merge.slice(0, 7)} yet; run trickster merge ${pr.number} again`);
}

module.exports = { bringIn, ownerMerges };
