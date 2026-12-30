// The steps of the workflow map (value 1): plain data, one entry per state word of status-state.js.
// A step's name, actor and command are the work that brings a story there; `after` is the step that follows; `yours` is the owner's part
// while the story is there (null: nothing); `settings` are config keys, most important first ("<profile>" is the clone's work profile).
// Every command, skill, agent and setting named here is checked against the code (test/unit/workflow-map.test.js).
const P = "work.profiles.<profile>";
const STEPS = [
  { id: "unknown", kind: "step", name: "read where it stands", line: "The state could not be read: read the story first, then its facts.", actor: "the main conversation", skill: "checkup",
    command: "trickster story show <id>", yours: null, after: "unknown", settings: [] },
  { id: "filed", kind: "step", name: "file it", line: "File every feature or fix as a story.", actor: "you or the main conversation",
    yours: "say where it goes", after: "no-spec", settings: [] },
  { id: "no-spec", kind: "step", name: "settle the spec", line: "Size the story first and name that in plain words: a small change (not risky; a card of at most 20 changed lines, a docs or chore story with no code and at most 150 lines of text, or a small fix with no story) needs no spec and one reader; anything else gets a spec (skill feature-build), one reader, your yes, then the builder.", actor: "the main conversation, with you", skill: "feature-build",
    yours: "answer the spec's questions", inRule: false, after: "specced", settings: [] },
  { id: "specced", kind: "step", name: "write the spec", line: "Agree a spec (skill feature-build); skill orchestrate runs story, card and agents.", actor: "the main conversation, with you",
    skill: "feature-build", agent: "spec-reviewer", command: "trickster story spec-ready <id>", yours: null, after: "tests-written", settings: [`${P}.partItems`, `${P}.partLines`],
    byRoute: { tiny: { after: "building" } } },
  { id: "not-started", kind: "step", name: "hand it out", line: "Hand the story out through skill orchestrate: its job card first, then the agents.", actor: "the main conversation", skill: "orchestrate",
    command: "trickster story card show <id>", yours: null, after: "tests-written", settings: [`${P}.stories`], byRoute: { tiny: { after: "building" } } },
  { id: "tests-written", kind: "step", name: "write the failing tests first", line: "Send spec and Test plan to test-writer: failing tests first.", actor: "the test-writer",
    agent: "test-writer", command: "trickster story card brief <id>", yours: null, after: "building", usedBy: "tests-written", settings: [`${P}.builders`] },
  { id: "in-progress", kind: "step", name: "carry on", line: "Work is under way and no clearer state is recorded.", actor: "the main conversation", command: "trickster story show <id>",
    yours: null, after: "building", settings: [] },
  { id: "building", kind: "step", name: "build", line: "Send the job card to builder or Codex to build from those tests.", actor: "the builder or Codex", skill: "codex", agent: "builder",
    command: "trickster codex kind <id>", yours: null, after: "review", usedBy: "built", settings: [`${P}.builders`, `${P}.builderCheck`, `${P}.builderCheckOn`, `${P}.heavy`, "codex.enabled", `${P}.shortLines`],
    offs: [{ key: "codex.enabled", value: false, part: "Codex" }, { key: `${P}.builders`, value: 0, part: "builder agents" }] },
  { id: "check-running", kind: "step", name: "run the check", line: "The check runs the touched lanes: wait for it, then read its result.", actor: "the builder", command: "trickster runs --last 3",
    yours: null, after: "review", settings: [`${P}.builderCheck`, `${P}.builderCheckOn`] },
  { id: "check-red", kind: "step", name: "fix the red lines", line: "A red check and the findings of the reviewers are one fix round, then a new check.", actor: "the same builder",
    command: "trickster check --no-post --story <id>", yours: null, after: "check-red", settings: [`${P}.builderCheck`, `${P}.builderCheckOn`] },
  { id: "review", kind: "step", name: "review it", line: "Run trickster check --light; an agent that did not build it reviews beside it; a red check and the findings are one fix round.", actor: "a reviewer that did not build it",
    agent: "card-reviewer", yours: null, after: "approved", usedBy: "verdict", settings: [] },
  { id: "approved", kind: "step", name: "get it approved", line: "A reviewer's APPROVED counts once the check at its sha is green.", actor: "the reviewers and the check",
    yours: null, after: "shipped", usedBy: "approved", settings: ["prGate.ci"], byRoute: { risky: { yours: "be at hand: a risky story is not left to Away" } } },
  { id: "shipped", kind: "step", name: "ship it", line: "Run trickster ship to open the PR.", actor: "the pr-shipper", skill: "ship-a-branch", agent: "pr-shipper",
    command: "trickster ship --story <id> --title TITLE --body FILE", yours: null, after: "waiting-merge", usedBy: "shipped", settings: ["prGate.ci"] },
  { id: "look", kind: "step", name: "look at the picture", line: "A screen change waits for the owner to look at its picture and say OK.", actor: "you", yours: "look at the picture and say OK",
    after: "merged", settings: [] },
  { id: "waiting-merge", kind: "step", name: "pass the review gates", line: "The PR waits for its required check and the review gates.", actor: "CI and the reviewers", yours: "say yes to the merge", yoursUnless: "autoMerge", inRule: false,
    after: "merged", settings: [] },
  { id: "merged", kind: "step", name: "merge it", line: "Run trickster merge when review and merge gates pass.", actor: "trickster merge", command: "trickster merge <pr>",
    yours: null, usedBy: "merged", settings: [`${P}.cleanup`] },
  { id: "parked", kind: "step", name: "resume it or let it go", line: "A story on hold waits until the owner resumes it or lets it go.", actor: "you", command: "trickster story resume <id>",
    yours: "decide: resume it or let it go", after: "parked", settings: [] },
  { id: "stage", kind: "step", name: "go on at the project's own stage", line: "A stage of this project's own: its line is in trickster.config.json.", actor: "the project", yours: null, after: "stage", settings: [] },
  { id: "ended", kind: "step", name: "close it", line: "The story ended without a merge.", actor: "the main conversation", yours: null, settings: [] },
];
// A moment belongs to no story (#1517): the user's words open it (`opens`), its steps print in this order; a step whose
// `offs` matches is left out.
const MOMENTS = [
  { id: "session-end", kind: "moment", name: "Wrap up", line: "end of the session", skill: "session-end",
    opens: ["wrap up", "wrap up the session", "wrap up this session", "finish the session", "end the session",
      "end this session", "/session-end", "/trickster:session-end"],
    steps: [
      { id: "settle", line: "Settle running work: wait up to 10 min for each agent of this session, else checkpoint and stop; leave no process you started." },
      { id: "stories", line: "Clean the stories: stage, next step, open to-dos as steps (skill checkup)." },
      { id: "next", line: "Rank what is next; only the user's yes moves the line." },
      { id: "playbook", line: "A correction or wrong brief from this talk: write its playbook line and tell the user." },
      { id: "tidy", line: "Remove merged worktrees and branches (skill project-cleanup)." },
      { id: "handoff", line: 'Save the hand-off: trickster story handoff session "<text>"' },
      { id: "learn", line: "Learn from this session, asking nothing: trickster story learn", offs: [{ key: "learn.enabled", value: false }] },
      { id: "lessons", line: "Turn repeated refusals into lessons: trickster story lessons", offs: [{ key: `${P}.lessonMin`, value: 0 }] },
      { id: "away", line: "If the user is leaving, not only clearing, and no Away or night run is on: offer the block, then a night run or Away." },
    ] },
  { id: "hotfix", kind: "moment", name: "Hotfix", line: "fix a live bug now", skill: "hotfix", opens: ["/hotfix", "/trickster:hotfix"],
    steps: [
      { id: "report", line: 'Record the report as the first round (`trickster story log <id> --kind decision --first-round --source "<their words>" "<what>"`), ask the assess question; a spec only if the change is not small.' },
      { id: "branch", line: "`git fetch`, then a `fix/` branch from `origin/<live>` in its own worktree." },
      { id: "test", line: 'Commit the failing regression test ("Tests first: …"), then fix the cause.' },
      { id: "ship", line: "`trickster ship --base <live>`; the full local check, never a light one." },
      { id: "back", line: "After the user's merge, merge live into the base by a PR." },
      { id: "live", line: "Give the user the steps to go live and roll back; never deploy yourself." },
    ] },
];
module.exports = { STEPS, MOMENTS };
