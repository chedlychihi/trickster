// #966: on a screen change reviewers wait for the picture check (ux-reviewer verdict after the FIRST built fact); unreadable: no hold
const { gitWith } = require("../checks/files");

const settled = (list) => { const at = list.findIndex((one) => one.kind === "built"); // APPROVED, or CHANGES followed by a built
  return at >= 0 && list.some((one, i) => i > at && one.kind === "verdict" && one.via !== "forced" && one.data?.role === "ux-reviewer"
    && (one.data.verdict === "APPROVED" || (one.data.verdict === "CHANGES" && list.slice(i + 1).some((x) => x.kind === "built")))); };

/** The refusal text, or null */
function pictureHold(ctx, { story, head, list }, timeout) {
  try {
    const { config } = ctx.store;
    const { big, small } = require("../lib/workflow-mode").profileOf(ctx.root, config).uxFindings || {};
    if (!config.ui || config.ui.uxReviewer === false || !(big > 0 || small > 0) || require("./agents-status-lib").isTiny(ctx, story.id) || settled(list)) return null;
    const files = require("../checks/feature-tests").branchCommits(ctx.root, ctx.store, head, { timeout }).filter((one) => !one.merge).flatMap((one) => one.files);
    if (!require("../lib/ui-targets").isScreenChange(files, config)) return null;
    const git = gitWith(timeout);
    const targets = files.some((file) => /^docs\/specs\/[^/]+\.md$/.test(file) && /^Targets:[ \t]*(?!none\b)\S/im.test(git(ctx.root, "show", `${head}:${file}`)));
    return targets ? `#${story.id}: picture check first: start the ux-reviewer (ui.uxReviewer), then the reviewers` : null;
  } catch { return null; }
}

module.exports = { pictureHold };
