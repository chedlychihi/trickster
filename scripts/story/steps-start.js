// A second start at the same head (#1256 value 6): a reviewer, critic, ci-fixer or pr-shipper with its result there is refused.
// Tests: test/story/next-step-round.test.js, test/unit/isolation-verdict-gate.test.js.
const { localIdOf } = require("./sync");

const same = (a, b) => Boolean(a && b) && (String(a).startsWith(b) || String(b).startsWith(a));

/** The head of the branch a start works on, or null */
const headOfBrief = (ctx, branch) => (branch && /^[\w./][\w./-]*$/.test(branch) ? require("../hooks/review-gate").headOf(ctx, branch) || null : null);

/** Has `role` (with this lens; a critic with this pass) a result at `head`, so a second start there is refused */
function resultAt(facts, role, head, { lens = "", pass = false } = {}) {
  if (!head) return false;
  if (role === "spec-reviewer") return facts.some((one) => one.kind === "critiqued" && same(one.data?.commit, head) && (one.data.pass === "builder") === pass);
  if (role === "ci-fixer" || role === "pr-shipper") {
    const at = facts.findIndex((one) => one.kind === "agent-started" && one.data?.role === role && same(one.data.head, head));
    return at >= 0 && facts.slice(at + 1).some((one) => one.kind === "agent-stopped" && one.data?.role === role && one.data.done);
  }
  const wanted = lens ? `${role}/${lens}` : role;
  return facts.some((one) => one.kind === "verdict" && one.data?.role === wanted && same(one.data.sha, head));
}

/** A start through agents-status → { head (saved for a reviewer, ci-fixer and pr-shipper), taken: the line that refuses a
 * second one after its result at that head } */
function startHead(ctx, role, story, { gate, branch, lens, prompt, reviewer, resume }) {
  const counted = reviewer || ["ci-fixer", "pr-shipper", "spec-reviewer"].includes(role);
  const head = gate.head || (counted ? headOfBrief(ctx, branch || story.link?.branch) : null);
  if (!counted || !head) return { head };
  const facts = ctx.store.read().facts.filter((fact) => localIdOf(fact, ctx.store.clone()) === story.id);
  const pass = /^Pass:[ \t]*builder\b/m.test(prompt);
  // a resume is the same agent going on, not a second one
  return { head, taken: !resume && resultAt(facts, role, head, { lens, pass }) ? `#${story.id}: ${role} already has its result at head ${head.slice(0, 9)}: a second start needs a new head` : null };
}

module.exports = { resultAt, startHead, same };
