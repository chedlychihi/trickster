// The head a start works on, and whether a role has its result there: then its call is not shown again (#1256 value 6).
// A second start is refused only while the first still works (the place count, agent-slots.js).
// Tests: test/story/open-steps.test.js, test/story/next-step-round.test.js.

const same = (a, b) => Boolean(a && b) && (String(a).startsWith(b) || String(b).startsWith(a));

/** The head of the branch a start works on, or null */
const headOfBrief = (ctx, branch) => (branch && /^[\w./][\w./-]*$/.test(branch) ? require("../hooks/review-gate").headOf(ctx, branch) || null : null);

/** Has `role` a result at `head` */
function resultAt(facts, role, head) {
  if (!head) return false;
  if (role === "spec-reviewer") return facts.some((one) => one.kind === "critiqued" && same(one.data?.commit, head) && one.data.pass !== "builder");
  if (role === "ci-fixer" || role === "pr-shipper") {
    const at = facts.findIndex((one) => one.kind === "agent-started" && one.data?.role === role && same(one.data.head, head));
    return at >= 0 && facts.slice(at + 1).some((one) => one.kind === "agent-stopped" && one.data?.role === role && one.data.done);
  }
  return facts.some((one) => one.kind === "verdict" && one.data?.role === role && same(one.data.sha, head));
}

/** The head a start saves (for a reviewer, critic, ci-fixer and pr-shipper), or undefined */
function startHead(ctx, role, story, { gate, branch, reviewer }) {
  const counted = reviewer || ["ci-fixer", "pr-shipper", "spec-reviewer"].includes(role);
  return gate.head || (counted ? headOfBrief(ctx, branch || story.link?.branch) : null);
}

module.exports = { resultAt, startHead, same };
