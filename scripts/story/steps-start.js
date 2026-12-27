// The head a start works on, and whether a role has its result there: then its call is not shown again (#1256 value 6).
// A second start is refused only while the first still works (the place count, agent-slots.js).
// Tests: test/story/open-steps.test.js, test/story/next-step-round.test.js.

const path = require("node:path");
const Cards = require("./cards");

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

/** `once`: what one question reads once for all its stories (#1390) */
const profileIn = (store, once) => (once.profile ??= require("../lib/workflow-mode").profileOf(store.root, store.config));

/** The running agents of story `id`: the list's entries that are not gone (#1256 value 6) */
function runningOn(store, id, once = {}) {
  const read = once.active ??= require("../lib/artifacts").readJson(path.join(store.dir, "agents-active.json"), [], { warn: () => {} });
  const { gone } = require("./agent-pulse"), quiet = () => profileIn(store, once).quietMinutes || 10;
  const now = Number(process.env.TRICKSTER_HOOK_NOW) || store.now();
  return (Array.isArray(read) ? read : []).filter((one) => Number(/^#(\d+)/.exec(String(one.job))?.[1]) === id && now - Date.parse(one.doingAt || one.since) < 12 * 3600000 && !(one.stoppedAt && gone(one, now, quiet())));
}

const start = (role, brief) => `Start trickster:${role}: "${brief}"`;
/** The call for a ship that did not happen; auto-ship's log says the same (#1333) */
const shipperCall = (id, branch, why) => start("pr-shipper", `${Cards.brief({ id, branch })} Ship stopped${why}`);

module.exports = { start, shipperCall, profileIn, runningOn, resultAt, startHead, same };
