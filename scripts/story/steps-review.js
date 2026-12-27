// Who reviews a built head and what they said (#1256 values 5, 9), for steps-plan. Tests: test/story/open-steps.test.js.
const Cards = require("./cards");
const { same } = require("./steps-start");
const { lookCalled, callOnly } = require("../ship/accept");

const refsOf = (facts) => facts.map((one) => String(one.story)); // `facts` are one story's

/** #1265: does an older security approval still count at `head`, so a start would be refused (the start gate's own rule) */
function stands(store, item, facts, head) {
  const last = facts.findLast((one) => one.kind === "verdict" && one.data?.role === "security-reviewer" && one.data.verdict === "APPROVED");
  if (!head || !last || same(last.data.sha, head)) return false;
  const ctx = { root: store.root, store, now: store.now() };
  return Boolean(require("../ship/approval-subject").lookStands(ctx, store, item, String(head).toLowerCase(), facts, require("../hooks/review-reads").budget()));
}

/** → { needed: the approval waits for these; called: those a call names }. The route's reviewers: card-reviewer, on a
 * risky route the security-reviewer, on a screen change it has not passed the ux-reviewer, named alone until the picture
 * check has a verdict. The lens reviews are not named here: they run once per night or batch (skill orchestrate, batch) */
function reviewersFor(store, item, story, facts, head, named = false) {
  const { root, config } = store, base = config.branches.base, Gate = require("../ship/design-gate"), risky = story.route === "risky";
  const screen = Gate.on(root, config) && Gate.screenAt(root, config, base, head, 10000) && !Gate.exempt(root, item, facts, base, head);
  const results = screen ? Gate.results(root, config, facts, base, head, 10000) : [];
  const last = results.at(-1)?.data;
  // #1328 value 8: with autoLook on the merge needs a check of the merging head, so a moved head names the ux-reviewer again
  const ux = screen && (last?.verdict !== "APPROVED" || (require("../lib/switches").get(root, "autoLook").value === "on"
    && !require("../ship/look-gate").isHead(last.sha, { headRefOid: head }, { root, config, base, local: true })));
  const security = (risky || lookCalled(facts, refsOf(facts), root)) && !stands(store, item, facts, head); // #1265 values 2, 6
  // #1307: the merge's own reader names whoever else this head's diff owes (a risky file, a steering text)
  // only for one named story: a list of steps (session start) has no time for a diff per story
  const owes = named && head ? require("../ship/review-refusal").owed(root, store, item, head)?.roles || [] : [];
  const needed = [...new Set(["card-reviewer", ...(security || owes.includes("security-reviewer") ? ["security-reviewer"] : []), ...(ux ? ["ux-reviewer"] : [])])];
  return { needed, called: ux && !results.length ? ["ux-reviewer"] : needed };
}

/** The verdicts at the head: "running" while a reviewer works, else CHANGES, else APPROVED once every needed one approved */
function reviewOf(store, facts, head, reviewers, running) {
  const names = require("../lib/own-agents").reviewersOf(store.config);
  if (running.some((one) => names.includes(one.role))) return "running";
  const latest = new Map();
  for (const one of facts) if (one.kind === "verdict" && same(one.data?.sha, head)) latest.set(one.data.role, one.data.verdict);
  if (lookCalled(facts, refsOf(facts), store.root)) latest.delete("security-reviewer"); // #1265: an approval before the call is none
  if ([...latest.values()].includes("CHANGES")) return "CHANGES";
  return reviewers.every((role) => latest.get(role) === "APPROVED") ? "APPROVED" : undefined;
}

/** #1265: when every CHANGES at `head` is only the call for a security look, the roles to start; else null: a fix round */
function callRound(store, facts, head) {
  const changes = facts.filter((one) => one.kind === "verdict" && same(one.data?.sha, head) && one.data.verdict === "CHANGES");
  if (!changes.length || !changes.every(callOnly)) return null;
  return [lookCalled(facts, refsOf(facts), store.root) ? "security-reviewer" : "card-reviewer"];
}

/** "Start …" for every reviewer still owed, `card`: the story's brief; a repair's names the failing test of main (#1288) */
function startLines(missing, card, start, item, store, head) {
  const brief = item?.repair && require("../ship/main-red").repairOf(store, item, head) === "new" ? `${card}\nThis repairs a red main: check that test "${item.repair.test}" passes at the PR head.` : card;
  return missing.map((role) => start(role, brief)).join(" and ");
}

module.exports = { reviewersFor, reviewOf, callRound, startLines };
