// The GitHub merge train's ownership (docs/specs/github-merge-train.md steps 5, 8, 11; parts file "Part 1"): its state file
// `<state>/train-github.json`, the one proof "this branch and PR are ours", the lease delete of our branch, and `mergedProof`
// (what a merged train PR must show before a tag or a fact). Nothing is touched on GitHub without `ours`; Part 2 (recover) reads
// the same file and calls the same functions. Tests: test/journeys/github-merge-train*.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { git } = require("./context");
const { writeJson } = require("../lib/artifacts");
const { decideChecks } = require("./ci-merge");
const { remoteBase } = require("../lib/branches");

const BRANCH = /^trickster-train\/\d+-[0-9a-f]{8}$/;
const file = (ctx) => path.join(ctx.state, "train-github.json");

/** The file's text and parsed state: { text, state } (state null when unreadable), or null when there is none */
function read(ctx) {
  let text;
  try { text = fs.readFileSync(file(ctx), "utf8"); } catch (error) { if (error.code === "ENOENT") return null; throw error; }
  try { return { text, state: JSON.parse(text) }; } catch { return { text, state: null }; }
}
const write = (ctx, state) => writeJson(file(ctx), state);
const remove = (ctx) => fs.rmSync(file(ctx), { force: true });

/**
 * Whether `pr` (a `pr view` answer) is our train PR for `st` ({ branch, tip, base }): our branch name, our base, the same
 * repository, in `state`; `strict` (the default) also needs its head to be the tip. A cleanup that only closes our own PR
 * passes `strict: false`: a PR we made is closed even when the branch moved under it.
 */
const ours = (pr, st, { strict = true, state = "OPEN" } = {}) => Boolean(pr) && BRANCH.test(st.branch) && pr.headRefName === st.branch
  && pr.baseRefName === st.base && pr.isCrossRepository === false && pr.state === state
  && (!strict || String(pr.headRefOid).toLowerCase() === st.tip);

/** Deletes our branch, only while it is still at the tip (the lease): true when gone, false when it moved or the push failed */
function deleteBranch(ctx, st) {
  if (!BRANCH.test(st.branch)) return false;
  try { if (!git(ctx.root, "ls-remote", "--heads", "origin", `refs/heads/${st.branch}`)) return true; } catch { return false; } // already gone (GitHub deletes merged heads on request)
  try { git(ctx.root, "push", "--quiet", `--force-with-lease=refs/heads/${st.branch}:${st.tip}`, "origin", `:refs/heads/${st.branch}`); return true; } catch { return false; }
}

/**
 * A merged train PR is proven when the merge commit's tree is the tip's, every member head is an ancestor of it, it is on origin/<base> and the
 * required checks are green at head = tip (`decideChecks`) → null, or the first reason it is not. `st`: { tip, pr, base, members: [{ head }] }
 */
function mergedProof(ctx, gate, repo, st, merge) {
  try {
    if (!/^[0-9a-f]{40}$/.test(String(merge))) return "GitHub names no merge commit";
    try { git(ctx.root, "merge-base", "--is-ancestor", merge, remoteBase(st.base)); } catch { return `its merge commit is not on ${st.base}`; }
    if (git(ctx.root, "rev-parse", `${merge}^{tree}`) !== git(ctx.root, "rev-parse", `${st.tip}^{tree}`)) return "its tree is not the tested tree";
    for (const one of st.members) {
      try { git(ctx.root, "merge-base", "--is-ancestor", one.head, merge); } catch { return `PR #${one.pr}'s head is not in it`; }
    }
    return decideChecks(ctx, gate, repo, { number: st.pr, headRefOid: st.tip }).why || null;
  } catch (error) { return `not proven (${String(error.message).split("\n")[0]})`; }
}

module.exports = { BRANCH, read, write, remove, ours, deleteBranch, mergedProof };
