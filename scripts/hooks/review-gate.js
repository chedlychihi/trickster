// A card-reviewer or security-reviewer starts on a built story at once, beside the check (#715):
// the start reads no check state. Its refusals stay: the brief names the base, a protected branch or HEAD, or another branch than
// the built fact's. An APPROVED counts only when the check at its sha is green: review-settle.js (`greenAt`, `settle`); the shared
// reads (checks.json, the facts, the read bound) are in review-reads.js. Tests: test/story/review-gate.test.js.
// #966, #1181: on a screen change the start also waits for the design check (picture-hold.js).
const { execFileSync } = require("node:child_process");
const { BUILDS, readMs, ghReadMs, facts, triggered, codeAt, budget } = require("./review-reads");
const { settle, greenAt } = require("./review-settle");
// lazy: the main conversation's every Bash call loads this file and must not pay for more (test/unit/budgets.test.js)
const remoteBase = (branch) => require("../lib/branches").remoteBase(branch);

const GATED = ["card-reviewer", "security-reviewer"];

/** { head } of refs/heads/<branch> only (never a tag or HEAD), or null when it does not resolve; `pull/<n>/head` (#1512: a PR
 *  with no local branch) is what the merge fetched from GitHub */
function headOf(ctx, branch) {
  if (!/^[\w./][\w./-]*$/.test(branch)) return null;
  try { return execFileSync("git", ["rev-parse", "--verify", "--quiet", `${/^pull\/\d+\/head$/.test(branch) ? "refs/remotes/origin" : "refs/heads"}/${branch}^{commit}`], { cwd: ctx.root, encoding: "utf8", windowsHide: true, timeout: 5000, stdio: ["ignore", "pipe", "ignore"] }).trim().toLowerCase() || null; } catch { return null; }
}

/** Does a fetch refspec of origin keep refs/remotes/origin/<branch>? */
function fetches(specs, branch) {
  const ref = `refs/heads/${branch}`;
  const middle = (pattern) => {
    const [before, after] = pattern.split("*");
    if (after === undefined) return pattern === ref ? "" : null;
    return ref.startsWith(before) && ref.endsWith(after) ? ref.slice(before.length, ref.length - after.length) : null;
  };
  if (specs.some((one) => one.startsWith("^") && middle(one.slice(1)) !== null)) return false;
  return specs.some((one) => {
    const [from, to] = one.replace(/^\+/, "").split(":"), found = to ? middle(from) : null;
    return found !== null && to.replace("*", () => found) === remoteBase(branch);
  });
}

/** #1172 value 25: on the GitHub route a reviewer reads what origin has → true while origin lacks `head`. Any other git
 *  failure, or a fetch setting that does not cover the branch: false */
function unpushed(ctx, branch, head) {
  const git = (...args) => execFileSync("git", args, { cwd: ctx.root, encoding: "utf8", windowsHide: true, timeout: readMs(), stdio: ["ignore", "pipe", "ignore"] });
  const says = (...args) => { try { git(...args); return true; } catch (error) { if (error.status !== 1) throw error; return false; } };
  try {
    const { baseGate } = require("../ship/context");
    if (baseGate(ctx.root, ctx.store.config.branches.base, { fetch: false }).config.prGate.ci !== "github") return false;
    if (!fetches(git("config", "--get-all", "remote.origin.fetch").split(/\r?\n/).filter(Boolean), branch)) return false;
    return !(says("rev-parse", "--verify", "--quiet", remoteBase(branch)) && says("merge-base", "--is-ancestor", head, remoteBase(branch)));
  } catch { return false; }
}

/** #1273 value 7: why `head` of `branch` must be pushed first: the story's open pull request lacks it; else null */
function pushFirst(ctx, story, branch, head) {
  const pr = story.link?.pr;
  if (!pr || !head || ["MERGED", "CLOSED"].includes(require("../story/view").readView(ctx.store.dir).prs?.[pr]?.state)) return null;
  return unpushed(ctx, branch, head) ? `push first: ${head.slice(0, 9)} is not on PR #${pr} yet` : null;
}

/** #1265 value 3: why this security look changes nothing, else null */
function counting(ctx, story, head, list, read) {
  const from = require("../ship/approval-subject").lookStands(ctx, ctx.store, story, head, list, read);
  return from && `#${story.id}: security-reviewer approved at ${from.slice(0, 9)}: still counts at ${head.slice(0, 9)}; to look all the same, add a line "Look again: <why>" to the brief`;
}

/** The start of a reviewer: null (not gated or nothing to judge), { head } (allowed on that head) or { refused } (the refusal text) */
function atStart(ctx, { role, story, prompt, requireBuilt = false }) {
  if (!GATED.includes(role)) return null;
  const list = facts(ctx, story.id), read = budget(); // one read budget for every git read
  if (requireBuilt && !list.some((one) => one.kind === "built")) return { refused: `#${story.id} is not built: collect or build it before a Codex review` };
  const card = /card on story #(\d+), branch ([\w./-]*[\w-])/i.exec(prompt);
  const brief = card && Number(card[1]) === story.id ? card[2] : null;
  const lastBranch = (kinds, roles) => list.findLast((one) => kinds.includes(one.kind) && (!roles || roles.includes(one.kind === "codex-started" ? "codex" : one.data?.role)) && one.data?.branch)?.data.branch || null;
  const built = lastBranch(["built"]);
  // #1265: with no built fact the open pull request's branch counts before the last builder start's (a helper branch)
  const ended = list.findLastIndex((one) => ["merged", "closed"].includes(one.kind));
  const opened = list.slice(ended + 1).findLast((one) => ["pr", "shipped"].includes(one.kind) && one.via !== "forced" && one.data?.branch)?.data.branch;
  const own = built || opened || lastBranch(["agent-started", "codex-started"], BUILDS);
  const branch = brief || own;
  if (!branch) { // #1181: a brief with no branch never lets a screen change past the design check: the story's linked branch
    const linked = story.link?.branch && headOf(ctx, story.link.branch);
    const held = linked && require("./picture-hold").pictureHold(ctx, { story, head: linked, list }, read);
    return held ? { refused: held } : null;
  }
  const head = headOf(ctx, branch);
  if (!triggered(list) && !(head && codeAt(ctx, head, read))) { // not built (a Tests first commit or docs only): only the push is asked
    const late = ctx.asking !== false && !/^Spec pass:/m.test(prompt) && branch === story.link?.branch && pushFirst(ctx, story, branch, head);
    return late ? { refused: `#${story.id}: ${late}: push it, then start the ${role}` } : null;
  }
  const { base, protected: guarded = [] } = ctx.store.config.branches || {};
  // the base, a protected branch or HEAD, however spelled (case, `refs/heads/`, `heads/`)
  const plain = (name) => String(name).replace(/^(?:refs\/)?heads\//i, "").toLowerCase();
  if (plain(branch) === "head" || [base, ...guarded].some((one) => one && plain(one) === plain(branch))) return { refused: `#${story.id} brief names ${branch}, the base, a protected branch or HEAD: the reviewers start on the story's own branch` };
  if (!head) return null; // no such branch: the stop's settle still judges
  if (own && branch !== own) return { refused: `#${story.id} brief names ${branch}, built fact says ${own}` };
  // a resumed or recovered agent (`asking` false) is not asked, a spec pass reads no pushed code
  if (ctx.asking !== false && !/^Spec pass:/m.test(prompt) && unpushed(ctx, branch, head)) return { refused: `#${story.id}: ${head.slice(0, 9)} of ${branch} is not on origin: ship it first (trickster ship --story ${story.id}), then start the ${role}` };
  // only a new start is refused: never a resume or recovery (asking false), a Codex review (unset) or a spec pass
  const same = role === "security-reviewer" && ctx.asking === true && !/^Spec pass:/m.test(prompt) && !/^Look again:[ \t]*\S/m.test(prompt) && counting(ctx, story, head, list, read);
  if (same) return { refused: same };
  const hold = require("./picture-hold").pictureHold(ctx, { story, head, list }, read); // #966
  return hold ? { refused: hold } : { head };
}

module.exports = { atStart, pushFirst, headOf, settle, greenAt, readMs, ghReadMs };
