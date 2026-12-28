// #677 part 1a: a PR on a risky path (hooks, workflows, trickster.config.json ...) is strict, so `merge` asks the
// security-reviewer's APPROVED at its head, and the card-reviewer's (#1307). A test about something else gives its PR a story
// and both verdicts here.
const assert = require("node:assert/strict");
const { reviewing, routeOf } = require("./review-hook");

/** the PR's story (added once on `branch` unless the fixture has one: `add: false`) routed normal, its head `sha` approved by the security- and the card-reviewer; call it again after a new head */
function secured(p, { branch = "feature/x", sha = p.sha, add = !p.secured } = {}) {
  reviewing(p);
  // #1512: a merge that ran before already made the PR's story
  add &&= !require("../../scripts/story/store").openStore(p.main).read().items.some((item) => item.link?.branch === branch);
  if (add) assert.equal(p.run("story", ["add", "A change", "--kind", "other", "--branch", branch], { cwd: p.main }).status, 0);
  p.secured = true;
  routeOf(p, 1, "normal");
  // #1265: a start where an older approval still counts is refused without a reason
  for (const role of ["security-reviewer", "card-reviewer"]) p.review(role, { story: 1, branch, verdict: "APPROVED", sha, extra: "\nLook again: the test asks for a new approval" });
}

module.exports = { secured };
