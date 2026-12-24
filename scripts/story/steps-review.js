// Who reviews a built head and what they said (#1256 values 5, 9), for steps-plan. Tests: test/story/open-steps.test.js.
const Cards = require("./cards");
const { same } = require("./steps-start");

/** → { needed: the approval waits for these; called: those a call names }. The route's reviewers: card-reviewer, on a
 * risky route the security-reviewer, on a screen change it has not passed the ux-reviewer, named alone until the picture
 * check has a verdict. A risky route's lens reviews (skill orchestrate) are named too, no approval waits for them */
function reviewersFor(store, item, story, facts, head) {
  const { root, config } = store, base = config.branches.base, Gate = require("../ship/design-gate"), risky = story.route === "risky";
  const screen = Gate.on(root, config) && Gate.screenAt(root, config, base, head, 10000) && !Gate.exempt(root, item, facts, base, head);
  const results = screen ? Gate.results(root, config, facts, base, head, 10000) : [];
  const ux = screen && results.at(-1)?.data.verdict !== "APPROVED";
  const needed = ["card-reviewer", ...(risky ? ["security-reviewer"] : []), ...(ux ? ["ux-reviewer"] : [])];
  const lenses = risky ? ["card-reviewer/windows-process", "card-reviewer/performance"] : [];
  return { needed, called: ux && !results.length ? ["ux-reviewer"] : [...needed, ...lenses] };
}

/** The verdicts at the head: "running" while a reviewer works, else CHANGES, else APPROVED once every needed one approved */
function reviewOf(store, facts, head, reviewers, running) {
  const names = require("../lib/own-agents").reviewersOf(store.config);
  if (running.some((one) => names.includes(one.role))) return "running";
  const latest = new Map();
  for (const one of facts) if (one.kind === "verdict" && same(one.data?.sha, head)) latest.set(one.data.role, one.data.verdict);
  if ([...latest.values()].includes("CHANGES")) return "CHANGES";
  return reviewers.every((role) => latest.get(role) === "APPROVED") ? "APPROVED" : undefined;
}

/** "Start …" for every reviewer still owed, `card`: the story's brief */
const startLines = (missing, card, start) => missing.map((key) => {
  const [role, lens] = key.split("/");
  return start(role, lens ? `${card} Lens: ${lens}` : card);
}).join(" and ");

module.exports = { reviewersFor, reviewOf, startLines };
