// #1181 (docs/specs/design-polish.md, Spec value 5): nobody passes unchecked. A result verdict is a ux-reviewer's on a commit of the
// branch that already holds the story's screen change. One judge for the reviewers' hold (picture-hold.js), the lenses
// (verdict-lens.js) and every merge (merge.js `ready`: single, --auto, queued, Away and both trains go through it).
// Tests: test/merge/design-gate.test.js, test/story/design-polish.test.js, test/story/reviewers-once.test.js.
const { gitWith } = require("../checks/files");
const { isScreenChange, wordsStory } = require("../lib/ui-targets");
const { refOf } = require("../story/clone");

/** The round is on: a UI project, its ux-reviewer on, and the profile's rounds above 0 */
const on = (root, config) => Boolean(config.ui) && config.ui.uxReviewer !== false && require("../lib/workflow-mode").profileOf(root, config).uxFindings.rounds > 0;

const baseOf = (root, base, git) => require("../checks/feature-tests").baseRef(root, base, git);

/** Does the branch up to commit `sha` change a screen file? false when `sha` is not readable here */
function screenAt(root, config, base, sha, timeout) {
  if (!/^[0-9a-f]{40}$/i.test(String(sha))) return false;
  const git = gitWith(timeout);
  try {
    const fork = git(root, "merge-base", baseOf(root, base, git), sha).trim();
    return isScreenChange(git(root, "diff", "--name-only", "--no-renames", "-z", fork, sha, "--").split("\0").filter(Boolean), config);
  } catch { return false; }
}

/** Is every screen file the branch changed (up to `sha` or `head`) the same at `head` as at `sha`? */
function unchanged(root, config, base, sha, head, git) {
  try {
    const list = (from, to) => git(root, "diff", "--name-only", "--no-renames", "-z", from, to, "--").split("\0").filter(Boolean);
    const own = new Set([sha, head].flatMap((end) => list(git(root, "merge-base", baseOf(root, base, git), end).trim(), end)));
    // letter case ignored, as needsLook does
    const lower = { ...config, ui: config.ui && { ...config.ui, files: config.ui.files?.map((one) => one.toLowerCase()) } };
    return !list(sha, head).some((file) => own.has(file) && isScreenChange([file.toLowerCase()], lower));
  } catch { return false; }
}

/** The story's result verdicts, oldest first: a ux-reviewer's (never forced) on a commit up to `head` that holds the screen change.
 * An APPROVED counts only with the mark of a check of the built screen (`data.lenses`, verdict.js; a draft read has none) and
 * while the screen files stay as checked; a CHANGES always counts. */
function results(root, config, facts, base, head, timeout) {
  const git = gitWith(timeout);
  const onBranch = (sha) => { try { git(root, "merge-base", "--is-ancestor", sha, head); return true; } catch { return false; } };
  return facts.filter((one) => one.kind === "verdict" && one.via !== "forced" && one.data?.role === "ux-reviewer"
    && screenAt(root, config, base, one.data.sha, timeout) && onBranch(one.data.sha)
    && (one.data.verdict !== "APPROVED" || (Boolean(one.data.lenses) && unchanged(root, config, base, one.data.sha, head, git))));
}

/** The tiny route, a `Words:` spec (#973) and the user's own "Skip design check #<id>" need no check */
function exempt(root, story, facts, base, head) {
  if (story.route?.path === "tiny" || facts.some((one) => one.kind === "design-skipped" && one.by === "you" && one.via === "chat")) return true;
  try { return wordsStory(root, baseOf(root, base), head, story.id); } catch { return false; }
}

const factsOf = (store, story) => {
  const refs = [String(story.id), refOf(story.id, store.clone())];
  return require("../story/facts").readFacts(store.factsFile).facts.filter((one) => refs.includes(String(one.story)));
};

/** #1228: the line the user reads at the look and the merge when the newest check could not try the app, or null */
function notTried(root, { store, config, story, base, head }) {
  if (!story || !on(root, config)) return null;
  const reason = results(root, config, factsOf(store, story), base, head).at(-1)?.data.untried;
  return reason ? `Not tried in the real app: ${reason}` : null;
}

/** Why `trickster merge` refuses the story's PR, or null. `files`: the PR's diff, null when unread (then it asks) */
function refusal(root, { store, config, story, base, head, files }) {
  if (!story || !on(root, config) || (files && !isScreenChange(files, config))) return null;
  const facts = factsOf(store, story);
  if (exempt(root, story, facts, base, head)) return null;
  const last = results(root, config, facts, base, head).at(-1);
  if (last?.data.verdict === "APPROVED") return null;
  return `#${story.id}: design check not passed (${last ? "the newest ux-reviewer verdict on the built screen is CHANGES" : "no ux-reviewer check of the built screen as it is now"}): start the ux-reviewer; only the user's own "Skip design check #${story.id}" lifts it`;
}

module.exports = { on, screenAt, unchanged, results, exempt, refusal, notTried };
