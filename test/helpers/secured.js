// #677 part 1a: a PR on a risky path (hooks, workflows, trickster.config.json ...) is strict, so `merge` asks the
// security-reviewer's APPROVED at its head. A test about something else gives its PR a story and that verdict here.
const assert = require("node:assert/strict");
const { reviewing, routeOf } = require("./review-hook");

/** the PR's story (added once on `branch` unless the fixture has one: `add: false`) routed normal, its head `sha` approved by the security-reviewer; call it again after a new head */
function secured(p, { branch = "feature/x", sha = p.sha, add = !p.secured } = {}) {
  reviewing(p);
  if (add) assert.equal(p.run("story", ["add", "A change", "--kind", "other", "--branch", branch], { cwd: p.main }).status, 0);
  p.secured = true;
  routeOf(p, 1, "normal");
  // #1265: a start where an older approval still counts is refused without a reason
  p.review("security-reviewer", { story: 1, branch, verdict: "APPROVED", sha, extra: "\nLook again: the test asks for a new approval" });
}

module.exports = { secured };
