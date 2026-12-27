// The shipped skills and agents that are no step of the workflow map (value 5): `part: false` with the reason.
// A skill or agent a step names is not listed here; a new one without a line in either place turns test/unit/workflow-map.test.js red.
const skill = (id, reason) => ({ id, kind: "skill", name: id, line: reason, part: false, reason });
const agent = (id, reason) => ({ id, kind: "agent", name: id, line: reason, part: false, reason });
// #1190 (docs/specs/role-quality.md value 3): how each role starts. step: the workflow itself; due: the "Due:" line
// (roles-due.js); request: the user's words; some: only some stories need it. A role file without a row is red.
const STARTS = {
  "card-reviewer": "step", "spec-reviewer": "step",
  "docs-checker": "due", "prompt-reader": "due", retro: "due",
  "module-reviewer": "request", researcher: "request",
  builder: "some", "spec-writer": "some", "ci-fixer": "some", "explore-cheap": "some", "pr-shipper": "some", "qa-runner": "some",
  "screens-checker": "some", "security-reviewer": "some", "test-writer": "some", tracker: "some", "ux-reviewer": "some",
};

// #1190 (docs/specs/short-menu.md value 3): how each skill outside the / menu starts, by the same four words. `from` is
// the file that starts a step or some skill. A hidden skill without a row is red.
const step = (from) => ({ kind: "step", from });
const some = (from) => ({ kind: "some", from });
const due = { kind: "due" };
const request = { kind: "request" };
const SKILL_STARTS = {
  "feature-build": step("rules/feature-spec.md"), "ship-a-branch": step("agents/pr-shipper.md"), "pr-format": step("agents/builder.md"),
  worktree: step("agents/test-writer.md"), "reuse-first": step("agents/test-writer.md"), sync: step("skills/orchestrate/SKILL.md"),
  "ci-failure": some("agents/ci-fixer.md"), codex: some("skills/orchestrate/job-card.md"), references: some("skills/feature-build/SKILL.md"),
  regroup: some("skills/orchestrate/list.md"), "ux-research": some("skills/feature-build/SKILL.md"),
  retro: due, "docs-check": due,
  assess: request, "test-audit": request, checkup: request, where: request, extend: request, "project-cleanup": request, audit: request,
};

module.exports = { STARTS, SKILL_STARTS, OTHERS: [
  skill("assess", "judges one part from both sides on the owner's word"),
  skill("audit", "finds what is left over, one table, only ticked rows change, on request"),
  skill("ci-failure", "reads a red PR check before anything is re-run"),
  skill("recap", "tells the user what is new and what it does for them"),
  skill("docs-check", "keeps CLAUDE.md, the docs and the skills current after merges"),
  skill("extend", "adds a project's own agent or skill, no step of one story"),
  skill("hotfix", "the owner's own emergency fix of what is live, outside the story flow"),
  skill("pr-format", "a helper: the shape of a PR text"),
  skill("project-cleanup", "tidies temp files, old runs and merged branches on request"),
  skill("questions", "asks the user everything that waits for them, on request"),
  skill("references", "keeps the picked comparable products"),
  skill("regroup", "moves overlapping open stories into one story on the owner's yes"),
  skill("retro","the weekly look back, no step of one story"),
  skill("reuse-first", "a helper the agents read before the first test or line"),
  skill("session-end", "wraps up a session; no step of one story"),
  skill("setup", "installs trickster in a project"),
  skill("settings", "the settings profile: the user changes how trickster works"),
  skill("sync", "a session-start helper: this clone on the latest base"),
  skill("test-audit", "says which tests to keep, merge, trim or drop, on request"),
  skill("update", "moves the pinned version"),
  skill("ux-research", "fills the reference rule for a screen kind"),
  skill("where", "answers where things live"),
  skill("worktree", "a helper: an agent's own checkout of a branch"),
  agent("ci-fixer", "fixes a red PR on the main conversation's word"),
  agent("docs-checker", "the docs check of skill docs-check"),
  agent("explore-cheap", "a read-only search helper"),
  agent("module-reviewer", "the module review of skill assess, one-sided"),
  agent("prompt-reader", "labels the learn pack at session end"),
  agent("qa-runner", "runs one long check and reports its failures"),
  agent("researcher", "researches a picked comparable product"),
  agent("retro", "the weekly retro"),
  agent("screens-checker", "takes the screen pictures of a screen story"),
  agent("security-reviewer", "an extra reviewer of a risky route, inside the review and approval steps"),
  agent("spec-writer", "writes or changes a spec, inside the spec steps"),
  agent("tracker", "reads where the stories stand"),
  agent("ux-reviewer", "checks a screen story's pictures"),
] };
