// #966, #1181 (docs/specs/design-polish.md, Spec value 5): on a screen change reviewers wait for the design check (ship/design-gate.js
// `results`): APPROVED, or CHANGES followed by a built. While the user is there they also wait for an open design question and for
// a check after the last answer that was built. Unreadable: no hold (the merge asks again).
const settled = (facts, results) => results.some((one) => one.data.verdict === "APPROVED"
  || (one.data.verdict === "CHANGES" && facts.slice(facts.indexOf(one) + 1).some((x) => x.kind === "built")));

/** #1172 value 11: every Targets line of the branch's own specs says none: no reviewer is held (the merge still asks) */
function declaresNone(root, head, files, git) {
  const lines = files.filter((file) => /^docs\/specs\/[^/]+\.md$/.test(file)).flatMap((file) => git(root, "show", `${head}:${file}`).match(/^Targets:.*$/gm) || []);
  return lines.length > 0 && lines.every((line) => /^Targets:[ \t]*none\b/i.test(line));
}

/** Why the reviewers wait for the user's answers, or null; unattended (Away, a night): no answer is waited for */
function answers(ctx, story, facts, results) {
  const { root, store } = ctx, WM = require("../lib/workflow-mode");
  if (require("../story/round-cap").unattendedSince(root, store.config) !== null || WM.profileOf(root, store.config).name === "night") return null;
  if (require("../lib/switches").get(root, "autoLook").value === "on") return null; // #1328 value 8
  const asked = (store.read().items.find((one) => one.id === story.id)?.steps || []).filter((step) => step.type === "question" && /^Design, /.test(step.text));
  if (asked.some((step) => !step.done)) return `#${story.id}: an open design question: ask the user, then the reviewers`;
  const checked = Date.parse(results.at(-1).ts);
  const late = asked.some((step) => Date.parse(step.doneAt) > checked && facts.some((one) => one.kind === "built" && Date.parse(one.ts) > Date.parse(step.doneAt)));
  return late ? `#${story.id}: design check first: the built answers need the ux-reviewer's check, then the reviewers` : null;
}

/** The refusal text, or null */
function pictureHold(ctx, { story, head, list }, timeout) {
  try {
    const { config } = ctx.store, G = require("../ship/design-gate"), base = config.branches.base;
    if (!G.on(ctx.root, config)) return null;
    const files = require("../checks/feature-tests").branchCommits(ctx.root, ctx.store, head, { timeout }).filter((one) => !one.merge).flatMap((one) => one.files);
    if (!require("../lib/ui-targets").isScreenChange(files, config)) return null;
    const item = ctx.store.read().items.find((one) => one.id === story.id) || story;
    if (G.exempt(ctx.root, item, list, base, head) || declaresNone(ctx.root, head, files, require("../checks/files").gitWith(timeout))) return null;
    const results = G.results(ctx.root, config, list, base, head, timeout);
    if (!settled(list, results)) return `#${story.id}: design check first (picture check): start the ux-reviewer (ui.uxReviewer), then the reviewers`;
    return answers(ctx, story, list, results);
  } catch { return null; }
}

module.exports = { pictureHold };
