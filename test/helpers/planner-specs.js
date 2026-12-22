// The spec-aware planner's journey project (docs/specs/spec-aware-planner.md, Test plan "Journeys", story #326): a temp
// git repo (helpers/project.js: spaces and non-ASCII letters in its path), config version 3, base branch main, clone a,
// and the stories the spec names. The list and facts are written as files (no gh, no fact reconcile); specs and
// branches are real git commits. Used by test/unit/planner-journey.test.js, sweep.test.js and story.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { storyProject } = require("./story-mgmt");
const Facts = require("../../scripts/story/facts");
const Cards = require("../../scripts/story/cards");

const BRANCH_313 = "feature/a-313-part2-types";
const BRANCH_300 = "docs/a-300-work-router";
const SPEC_313 = `# Feature spec: self-maintaining stories, parts 2 and 3 (story #313)

Created / changed: nothing else.
Touches: \`rules/stories.md\`,
  \`skills/orchestrate/SKILL.md\`.
Open questions: none.

## Migration

Migrates FORMAT 3 to FORMAT 4: config FORMAT 4 and \`to: 4\`.
`;
const SPEC_300 = `# Feature spec: the work router (story #300)

Feature: route the next job.
Depends on #313 parts 2 and 3 (the stories' own limits)
Created / changed: config FORMAT 4 (\`router.mode\`)
Touches: \`README.md\`.
Open questions: none.
`;
const SPEC_227 = "# Feature spec: the rules sweep (story #227)\n\nTouches: `scripts/story/cards.js`.\n";
const SPEC_250 = "# Fix spec: the ghost branch (story #250)\n\nTouches: `scripts/story/cards.js`.\n";
/** A job card (all sections) whose Files are the given paths */
const cardText = (...files) => ["Problem", `Files\n${files.map((file) => `- \`${file}\``).join("\n")}`, "Build\n- the change", "Tests\n- a test", "Spec values\n- none", "Don't touch\n- the rest", "Done\n- green", "You'd accept when\n- it works"]
  .map((part) => (part.includes("\n") ? `## ${part}` : `## ${part}\nx`)).join("\n\n");

const story = (id, title, fields = {}) => ({ id, title, details: "", kind: "feature", stage: "todo", size: "M", order: id, addedAt: "2026-11-20T09:00:00.000Z", touchedAt: "2026-11-20T09:00:00.000Z", ...fields });

/** The project with the spec's branches, specs and stories; p.read(file) the bytes of a state file, p.snapshot() what a read-only run must not change */
function specProject(t, planner = undefined) {
  const p = storyProject(t, { version: 3, branches: { base: "main" }, ...(planner ? { planner } : {}) });
  const commit = (files, message) => {
    for (const [name, text] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(p.main, name)), { recursive: true }); fs.writeFileSync(path.join(p.main, name), text); }
    p.git("add", "-A");
    p.git("commit", "-q", "-m", message);
  };
  const onBranch = (branch, files) => { p.git("switch", "-q", "-c", branch); commit(files, branch); p.git("switch", "-q", "main"); };
  onBranch(BRANCH_313, { "docs/specs/self-maintaining-stories-parts.md": SPEC_313 });
  onBranch(BRANCH_300, { "docs/specs/work-router.md": SPEC_300 });
  commit({ "docs/specs/rules-sweep.md": SPEC_227, "docs/specs/ghost.md": SPEC_250 }, "specs on main");
  const lever = { tag: "leverage" };
  const items = [
    story(313, "Self-maintaining stories: the parts", { stage: "building", link: { branch: BRANCH_313 } }),
    story(300, "Work router: the next job", { kind: "docs", ...lever }),
    story(227, "Rules sweep: wording", { kind: "chore", ...lever }),
    story(250, "Ghost branch: a missing one", { kind: "fix", link: { branch: "feature/a-250-ghost" }, ...lever }),
    ...[261, 262, 263].map((id) => story(id, `Filler ${id}`, lever)),
    story(260, "Late builder: behind six", { stage: "building" }),
    story(223, "Old work: merged", { stage: "merge", link: { pr: 9 }, stageLog: [{ stage: "merge", at: "2026-11-20T10:00:00.000Z", by: "claude" }] }),
  ];
  fs.mkdirSync(p.state, { recursive: true });
  fs.writeFileSync(path.join(p.state, "clone.json"), JSON.stringify({ cloneId: "a" }));
  fs.writeFileSync(path.join(p.state, "stories.json"), JSON.stringify({ version: 2, next: 400, items, foreign: [] }, null, 2));
  Facts.appendFact(Facts.factsFileOf(p.state), { story: "a-223", kind: "merged", by: "watcher", data: { pr: 9 } }, Date.parse("2026-11-21T10:00:00Z"));
  Cards.saveCard(p.state, 227, cardText("rules/stories.md", "README.md"), { for: "either", now: Date.parse("2026-11-22T10:00:00Z") });
  const read = (name) => (fs.existsSync(path.join(p.state, name)) ? fs.readFileSync(path.join(p.state, name), "utf8") : "");
  const snapshot = () => [read("stories.json"), read("facts.jsonl"), p.git("status", "--porcelain"), p.git("for-each-ref"), p.git("worktree", "list")].join("\u0000");
  return { ...p, read, snapshot, cardText };
}

module.exports = { specProject, cardText, BRANCH_313, BRANCH_300 };
