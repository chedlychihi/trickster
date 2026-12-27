// Pure rules of the builder's GitHub check: setting, branch, check provenance, labels and safe log text.
const WM = require("../lib/workflow-mode");
const { isRun } = require("../ship/pr-checks");
const { isTyped, choreTitle } = require("../story/clone");

const settingOf = WM.checksSetting;
const AGAIN = "run the same command again, or `--here` once"; // exit 3's way out (#1260)
const draftTitle = (ref, title, strict) => (isTyped(title) ? `${title} (${ref})` : strict ? choreTitle(title, ref) : `#${ref}: ${title} (draft)`);
const labelChanges = (have, want) => ({ add: want.filter((one) => !have.includes(one)), remove: have.filter((one) => !want.includes(one)) });
const clip = (text, max = 40) => String(text ?? "").replace(/\u001b\[[0-?]*[ -/]*[@-~]/g, "")
  .replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u00ad\u034f\u061c\u180e\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, "")
  .split(/\r?\n/).slice(-max).join("\n");

function workBranchProblem({ branch, storyBranch, protectedBranches, dirty }) {
  if (!branch || protectedBranches.includes(branch)) return "The check needs a work branch, never a protected branch or detached HEAD";
  if (!storyBranch || branch !== storyBranch) return "The check needs the story's own work branch; `--here` runs it on this PC";
  if (dirty) return "The GitHub check needs a clean tree; commit the changes, run again";
  return null;
}

/** gh lists the latest run first; a newer run/job of a name supersedes a cancellation at the same commit. */
function latest(checks, repo) {
  const found = new Map();
  const order = (one) => /\/runs\/(\d+)(?:\/job\/(\d+))?/.exec(one.link)?.slice(1).map((id) => BigInt(id || 0)) || [0n, 0n];
  for (const one of checks.filter((entry) => isRun(entry, repo))) {
    const old = found.get(one.name), a = order(one), b = old && order(old);
    if (!old || a[0] > b[0] || (a[0] === b[0] && a[1] > b[1])) found.set(one.name, one);
  }
  return [...found.values()];
}

/** Pure check judgement; the reader verifies each run's head SHA before passing its entries here. */
function judge({ sha, repo, required, checks, headBefore, headAfter }) {
  const result = (code, state) => ({ code, state });
  if (!Array.isArray(checks)) return result(3, "unread");
  if (headBefore !== sha || headAfter !== sha) return result(3, "moved");
  const entries = latest(checks, repo).filter((one) => required.includes(one.name));
  if (entries.some((one) => ["fail", "skipping"].includes(one.bucket))) return result(1, "red");
  if (entries.some((one) => one.cancelled || one.bucket === "cancel")) return result(3, "cancelled");
  if (!required.length || required.some((name) => !entries.some((one) => one.name === name && one.bucket === "pass"))) return result(3, "pending");
  return result(0, "green");
}

module.exports = { AGAIN, settingOf, judge, clip, labelChanges, draftTitle, workBranchProblem, latest };
