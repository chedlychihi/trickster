// #966 (docs/specs/reviewers-once.md): on a screen change a card, security or isolation reviewer waits for the story's picture
// check (the ux-reviewer's verdict after the FIRST `built` fact), so a picture fix never makes them run twice. A pure read of
// the story's facts and its own branch; any unreadable part allows the start. Tests: test/journeys/reviewers-once.test.js.
const { budget } = require("./review-reads");
const { gitWith } = require("../checks/files");

/** The picture check is settled: an APPROVED after the first built fact, or a CHANGES a later built fact follows (list order) */
function settled(list) {
  const first = list.findIndex((one) => one.kind === "built");
  if (first < 0) return false; // no build: no verdict counts (the draft read's APPROVED is older than the build)
  return list.some((one, at) => at > first && one.kind === "verdict" && one.via !== "forced" && one.data?.role === "ux-reviewer"
    && (one.data.verdict === "APPROVED" || (one.data.verdict === "CHANGES" && list.slice(at + 1).some((later) => later.kind === "built"))));
}

/** The refusal text, or null (no hold, or anything unreadable) */
function pictureHold(ctx, { story, head, list }) {
  try {
    const { config } = ctx.store;
    if (!config.ui || config.ui.uxReviewer === false) return null;
    const { big, small } = require("../lib/workflow-mode").profileOf(ctx.root, config).uxFindings || {};
    if (!(big > 0 || small > 0) || require("./agents-status-lib").isTiny(ctx, story.id)) return null;
    if (settled(list)) return null;
    const timeout = budget(), git = gitWith(timeout);
    const files = require("../checks/feature-tests").branchCommits(ctx.root, ctx.store, head, { timeout }).filter((one) => !one.merge).flatMap((one) => one.files);
    if (!require("../lib/ui-targets").isScreenChange(files, config)) return null;
    const hasTargets = [...new Set(files)].filter((file) => /^docs\/specs\/[^/]+\.md$/.test(file)).some((file) => {
      try { return /^Targets:[ \t]*\S/m.test(git(ctx.root, "show", `${head}:${file}`)); } catch { return false; }
    });
    return hasTargets ? `#${story.id} is a screen change: the picture check comes first. Start the ux-reviewer (picture check) on the built head; after its APPROVED, or its CHANGES and the builder's fix, the card, security and isolation reviewers start` : null;
  } catch { return null; }
}

module.exports = { pictureHold, settled };
