// Values 2 and 9 of docs/specs/own-cleanup.md: what goes after a merge, in this order: the story's worktree (its links
// first, never through them), its local branch, its GitHub branch, each by the sha the rule (worktree-rule.js) read,
// never `branch -d`, `branch -D` or `worktree remove --force`. A failed step is one line; it never changes the merge's
// exit code. Tests: test/journeys/own-cleanup*.test.js.
const fs = require("node:fs");
const { judge, scan, first, keep, local, net } = require("./worktree-rule");
const { isLink, unlink } = require("../lanes/base-worktree");

const files = (n) => `${n} ignored file${n === 1 ? "" : "s"}`;
const here = (part) => part && part.exists !== false;

/** The folder of a worktree removed: every link in it unlinked first (a junction too), then git removes the rest; throws with a reason, the folder then stays */
function removeFolder(root, dir) {
  for (const link of scan(dir).links) if (isLink(link)) unlink(link);
  local(root, "worktree", "remove", dir);
  if (fs.existsSync(dir)) throw new Error("the folder is still there (in use?)");
}

/** The local branch deleted at `sha` only: a branch that moved since is kept by git itself */
const removeBranch = (root, name, sha) => local(root, "update-ref", "-d", `refs/heads/${name}`, sha);
/** The GitHub branch deleted if it is still at `sha` */
const removeRemote = (root, name, sha) => net(root, "push", "--quiet", `--force-with-lease=refs/heads/${name}:${sha}`, "origin", `:${name}`);

/** Carries out a verdict of `judge` in order (`dry`: only says what would go) → { went: [what], kept: [[what, why]], ignored } */
function carryOut(ctx, verdict, { remote = true, dry = false } = {}) {
  const went = [], kept = [];
  let ignored = 0, stays = null;
  const step = (what, part, run, why) => {
    if (!here(part)) return;
    if (!part.go) { kept.push([what, part.why]); return; }
    if (why) { kept.push([what, why]); return; }
    try { if (!dry) run(); went.push(what); return true; } catch (error) { kept.push([what, `${what === "worktree" ? "not removed" : "not deleted"}: ${first(error)}`]); }
  };
  if (step("worktree", verdict.tree, () => removeFolder(ctx.root, verdict.tree.dir))) ignored = verdict.tree.ignored || 0;
  else if (here(verdict.tree)) stays = `its worktree ${verdict.tree.dir} stays`;
  step("branch", verdict.local, () => removeBranch(ctx.root, verdict.branch, verdict.local.sha), stays);
  if (!remote && here(verdict.remote)) kept.push(["GitHub branch", "cleanup: local"]);
  else step("GitHub branch", verdict.remote, () => removeRemote(ctx.root, verdict.branch, verdict.remote.sha));
  return { went, kept, ignored };
}

/** `Cleaned up #1: worktree, branch[; 1 ignored file went with the folder]` and `Kept #1: worktree, branch (why); GitHub branch (why)`: nothing to say prints nothing */
function lines(id, { went, kept, ignored }) {
  const out = [];
  if (went.length) out.push(`Cleaned up #${id}: ${went.join(", ")}${ignored ? `; ${files(ignored)} went with the folder` : ""}`);
  const why = [...new Set(kept.map(([, reason]) => reason))];
  if (kept.length) out.push(`Kept #${id}: ${why.map((reason) => `${kept.filter((one) => one[1] === reason).map((one) => one[0]).join(", ")} (${reason})`).join("; ")}`);
  return out;
}

/**
 * After a merge that is on the base: for each `{ number, head, from }` (the PR, the head that merged, its head before the
 * Version commit) the story linked to it is cleaned up as far as value 3 allows, one line for what went and one for
 * what stayed. The knob `cleanup` (off: not even read; local: no GitHub branch). Never throws, never changes an exit code.
 */
function afterMerge(ctx, merges, config = ctx.config) {
  if (!merges.length) return;
  let knob = "on";
  try { knob = require("../lib/workflow-mode").profileOf(ctx.root, ctx.config).cleanup || "on"; } catch (error) { knob = "on"; } // an unreadable setting is the default
  if (knob === "off") return;
  for (const merged of merges) {
    try {
      // the story whose link names this PR (the rule then matches its number and branch); none in this clone: not ours to clean
      const found = require("./store").openStore(ctx.root, { config: ctx.config }).read().items.find((one) => one.link?.pr === merged.number);
      if (!found) continue;
      const verdict = judge(ctx, String(found.id), { merged, config });
      const result = verdict.unread ? { went: [], kept: [["worktree, branch, GitHub branch", verdict.tree.why]], ignored: 0 } : carryOut(ctx, verdict, { remote: knob === "on" });
      for (const line of lines(found.id, result)) console.log(line);
    } catch (error) { console.log(`Cleanup of PR #${merged.number} stopped: ${first(error)}`); }
  }
}

module.exports = { afterMerge, carryOut, removeFolder, lines, keep };
