// A card-reviewer or security-reviewer starts on a built story at once, beside the check (#715):
// the start reads no check state. Its refusals stay: the brief names the base, a protected branch or HEAD, or another branch than
// the built fact's. An APPROVED counts only when the check at its sha is green: review-settle.js (`greenAt`, `settle`); the shared
// reads (checks.json, the facts, the read bound) are in review-reads.js. Tests: test/journeys/review-gate.test.js.
// #966: on a screen change the start also waits for the picture check (picture-hold.js).
const { execFileSync } = require("node:child_process");
const { BUILDS, readMs, ghReadMs, facts, triggered, codeAt, budget } = require("./review-reads");
const { settle, greenAt } = require("./review-settle");

const GATED = ["card-reviewer", "security-reviewer", "isolation-reviewer"];

/** { head } of refs/heads/<branch> only (never a tag or HEAD), or null when it does not resolve */
function headOf(ctx, branch) {
  if (!/^[\w./][\w./-]*$/.test(branch)) return null;
  try { return execFileSync("git", ["rev-parse", "--verify", "--quiet", `refs/heads/${branch}^{commit}`], { cwd: ctx.root, encoding: "utf8", windowsHide: true, timeout: 5000, stdio: ["ignore", "pipe", "ignore"] }).trim().toLowerCase() || null; } catch { return null; }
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
  const branch = brief || built || lastBranch(["agent-started", "codex-started"], BUILDS);
  if (!branch) return null;
  const head = headOf(ctx, branch);
  if (!triggered(list) && !(head && codeAt(ctx, head, read))) return null; // not built (a Tests first commit or docs only): nothing to judge
  const { base, protected: guarded = [] } = ctx.store.config.branches || {};
  // the base, a protected branch or HEAD, however spelled (case, `refs/heads/`, `heads/`)
  const plain = (name) => String(name).replace(/^(?:refs\/)?heads\//i, "").toLowerCase();
  if (plain(branch) === "head" || [base, ...guarded].some((one) => one && plain(one) === plain(branch))) return { refused: `#${story.id} brief names ${branch}, the base, a protected branch or HEAD: the reviewers start on the story's own branch` };
  if (!head) return null; // no such branch: the stop's settle still judges
  const own = built || lastBranch(["agent-started", "codex-started"], BUILDS);
  if (own && branch !== own) return { refused: `#${story.id} brief names ${branch}, built fact says ${own}` };
  const hold = require("./picture-hold").pictureHold(ctx, { story, head, list }, read); // #966
  return hold ? { refused: hold } : { head };
}

module.exports = { atStart, headOf, settle, greenAt, readMs, ghReadMs };
