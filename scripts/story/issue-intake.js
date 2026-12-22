// Session-start issue intake, shared by orchestrate and doctor. The check only reads; the skills do the triage.
const { ghJson } = require("../lib/gh");

const INTAKE_FIX = 'triage it into a step on an existing story, or at most one new sub-story under the right main story, then gh issue comment <n> --body "Tracked as story #<id> (<title>)"';
const GH_UNREADABLE = "gh couldn't be read: merged PRs, missing PRs and unlinked issues are unknown, not fine.";
const titleLine = (title) => String(title ?? "").replace(/\s+/g, " ").trim().slice(0, 80).trim();

function readOpenIssues(options) {
  try {
    const issues = ghJson(["issue", "list", "--state", "open", "--json", "number,title"], options);
    if (!Array.isArray(issues)) throw new Error("expected an issue list");
    return { issues, issuesRead: true };
  } catch { return { issues: [], issuesRead: false }; }
}

/** A story in any stage links an issue by its title, details or a step's text, or an existing recorded issue link. */
function unlinkedIssues(issues, stories) {
  const linked = new Set();
  for (const story of stories) {
    const { details = [], steps = [] } = story.archived?.names || {}; // what an archived story's texts named
    for (const text of [story.title, story.details, ...details, ...steps, ...(story.steps || []).flatMap((step) => [step.text, step.details])]) {
      for (const match of String(text || "").matchAll(/\(#(\d+)\)|\bissue #(\d+)\b/gi)) linked.add(Number(match[1] || match[2]));
    }
    if (story.link?.issue) linked.add(Number(story.link.issue));
  }
  return issues.filter((issue) => (!issue.state || issue.state.toUpperCase() === "OPEN") && !linked.has(issue.number))
    .map((issue) => ({ kind: "issue-without-story", text: `Issue #${issue.number} ${titleLine(issue.title)}: no story links it`, fix: INTAKE_FIX }));
}

/** Advisory only: an unavailable GitHub or an untracked issue never changes doctor's exit code. */
function doctorNotes(root, config) {
  const stories = require("./store").openStore(root, { config }).read().items;
  const data = readOpenIssues({ cwd: root });
  if (!data.issuesRead) return [`note: ${GH_UNREADABLE}`];
  return unlinkedIssues(data.issues, stories).map((issue) => `note: ${issue.text}; ${issue.fix}`);
}

module.exports = { readOpenIssues, unlinkedIssues, doctorNotes, GH_UNREADABLE };
