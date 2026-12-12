<!-- template: spec v4 -->
# Spec ready: no tests or job card before a critic read the spec (story #857)

Feature: a spec counts as ready only after a critic agent read it and every finding has an answer; tests and job cards
  wait for that. The refinement round (several critics) is offered for big work, no longer automatic.
Targets: docs/specs/pictures/spec-ready-1.png@53b264a (owner confirmed); on 12-12
Goal: the owner (12-12): thorough specs build better and prevent later problems. On 12-12 the main conversation drafted
  three fix specs alone; a critic run on two of them afterwards found two lock-outs, a hook that would never fire and a
  wrong count the owner had already decided on (the `## Critique` of `builder-end-check.md` and `guard-message.md`).
Who: the main conversation (drafts, folds findings in); the `spec-reviewer` (the critic, read-only); the owner (one round).
Flow:
  1. A feature starts with a short scope round (value 16). Then the main conversation drafts the spec from the code, the request and
     those answers, and commits it on the story's branch.
  2. The critic reads that commit and reports at most 8 findings; its stop records the `critiqued` fact.
  3. Each finding gets a line in `## Critique`: taken, declined with the reason, or a question for the owner.
  4. One Q&A round for a fix, the full rounds for a feature or risky work; the owner's open points come from step 3.
  5. The spec says `Owner: agreed <date>`; the test-writer, the job card and the builder may start.
Who can do what: only a spec-reviewer's stop writes the fact; the owner agrees in the Q&A round and the
  main conversation writes it down with value 17's command (honest-agent model: a sloppy agent is stopped, a forging one is not).
Created / changed: two fact kinds, one spec section, two profile knobs, one gate function; texts of four rules.
Ends / cleanup: nothing to clean; the fact stays with the story's facts.
Settings: `work.profiles.<name>.specReady` and `work.profiles.<name>.refinement` (values 8 and 9).
Notifications: the refusal or warning line; the refinement offer is one question.
Reuse: the agent-stop hook's `fact:` lines (`scripts/story/fact-lines.js`), the tests-first gate
  (`scripts/story/cards.js:gateRefusal`), the spec finder (`scripts/story/specs.js:specSources`), the profile knobs, the
  existing `spec-reviewer`.
Not included: a second critic pass after the findings are folded in; specs gone stale on main (#894); job card content
  (#895); an exception for hotfixes (owner 12-12: a hotfix waits for the critic too); the two-sided `assess` skill, which stays the owner's own call.
Open questions: none.

## Use cases

- The owner wants a fix spec attacked before answering questions when the main conversation drafted it alone → Spec value 1
- The owner wants only the points that need them when a critic found many → Spec value 5
- The owner wants the draft built on their goal, not on guesses, when a feature starts → Spec value 16
- The owner wants several critics when the work is big → Spec value 9
- A builder wants a spec without gaps when a job card names it → Spec value 6
- The main conversation wants the missing step named when it starts tests too early → Spec value 7
- The owner wants small fixes to stay fast when a change is tiny or docs only → Spec value 2
- The owner wants unattended work to go on when nobody answers the round → Spec value 10
- A teammate wants open stories to go on after the update when their tests are already written → Spec value 11
- The owner wants to hear it when agreed values change after the yes → Spec value 14
- The owner wants to see which specs are agreed, the held ones too, when they open the board → Spec value 18
- A sub-story wants its parent's critique to count when they share one spec → Spec value 3

## User journeys

First and daily:
- 1. the bug is described 2. the draft is committed 3. the critic reports 4. one round 5. tests start → test: ready-fix
- 1. a feature's scope round 2. the draft 3. the critic 4. the refinement offer 5. the closing rounds 6. tests start → test: ready-feature
Failure and recovery:
- 1. tests start with no critique 2. refused, the missing step named 3. the critic runs 4. tests start → test: ready-refused
- 1. the critic dies without its fact line 2. still refused 3. a fresh critic → test: ready-lost-critic
- 1. a value changes during the build 2. the next start is refused 3. one short question, before and after 4. go on → test: ready-changed-values
- 1. the story sits in Inbox or On hold 2. the round ends 3. `--agreed` 4. the board shows it under Spec 5. tests start, it moves on → test: ready-on-board
Another person or machine:
- 1. the spec was critiqued in another clone 2. this clone has no fact 3. the pushed section names critic and commit → test: ready-other-clone
Leaving and off:
- 1. the profile is light or the knob says warn 2. the line is a warning 3. work goes on → test: ready-warn

## Spec values

1. Ready means all of: a spec is found, a `critiqued` fact for that spec file, a valid `## Critique` section, its `Owner:` line, and
   spec values unchanged since that line (value 14).
2. Which stories: every story whose kind is tests-first (`prGate.testsFirst`), hotfixes too, on the normal and risky routes. A story with no
   route yet counts as normal. The tiny route and the Docs and Chore kinds need nothing. A file on the risky list is never tiny, as today.
3. The critic is the `spec-reviewer`. Its report ends with `fact: critiqued branch=<branch> commit=<sha> spec=<path> findings=<n>`, the last
   line. The agent-stop hook records it when that commit is on that branch and holds that file. The fact counts for the spec file, so for every
   story that uses it: the spec is found as the Design probe finds it, through the story and its parents.
4. The critic's checks for a fix, before its checklist: is the root cause proven, or is it a symptom; which other callers,
   roles, modes and clones does the change reach; can it lock work out; is there a simpler concept; which numbers and
   claims in the spec does the evidence not support; what must a builder still guess. At most 8 findings, best first.
5. `## Critique` sits before `## Status`, in a spec of any mark:
   `Critic: spec-reviewer <dd-mm> at <sha9>, <n> findings`, then one line per finding,
   `- <finding> → Spec value <n> | declined: <reason> | owner: <answer>`, then `Owner: agreed <dd-mm>, values <hash8>`. The number of lines
   equals the fact's `findings`; with `0 findings` there is no line, the `Owner:` line stays. `->` is accepted for `→`.
6. One function, `specReady(store, item, { route })` in `scripts/story/spec-ready.js`, answers for every door: `story card save`,
   `story card brief`, and the start of a `test-writer`, a `builder` and a Codex job. It runs before the tests-first gate and its early
   returns. No door has its own rule. `trickster story spec-ready <id>` prints the answer; value 17 writes the `Owner:` line.
7. The refusal names the story, the first missing step and what to do:
   `#<id>: the spec is not ready: no spec found (commit docs/specs/<name>.md on <branch>)`; `…: no critique (start trickster:spec-reviewer on
   <path>)`; `…: <m> of <n> findings have no line in "## Critique"`; `…: no "Owner: agreed" line (run the Q&A round)`; value 14's line.
8. `work.profiles.<name>.specReady`: `block` | `warn`; default `warn` for light, `block` for normal, turbo and night. `warn` prints
   the same line with `warning:` in front and goes on. The active profile of the clone decides (as `specCases`). In Light mode, where no
   agent starts, `trickster check --light` prints it once, next to its `tests-written` record.
9. `work.profiles.<name>.refinement`: `always` | `ask` | `never`; default `ask`, and `never` for night. Work is big when the route is
   risky or the number on the spec's `**Build items**` line is over 3. `ask` offers it in one question that names each reader and what it
   looks at: the second `spec-reviewer` (`Pass: builder`) and, on a screen story, the `ux-reviewer`. On big work the offer comes first with
   "(Recommended)". The critic itself is never part of the offer: it always runs.
10. Unattended (Away, night): the critic runs; open points take the recommended option; the line reads
    `Owner: recommended answers, unattended <dd-mm>, values <hash8>`, counts as agreed, and the return report lists those points.
11. A story that already has a `tests-written` or `built` fact passes while its spec has no `## Critique` section: work that was running
    when the update landed goes on. A new story cannot get there, its test-writer is refused first.
12. Another clone: a fact is local. A valid `## Critique` section whose `at <sha9>` is an ancestor of the branch's head counts as the fact.
13. Order in the rules: draft, critic, Q&A; for a feature the scope round comes first. `feature-spec`, `feature-build`, `notice.md` and `agents/spec-reviewer.md` say the same.
14. `<hash8>` is the first 8 characters of the SHA-256 of the `## Spec values` section, spaces and line breaks folded to one space. When it no
    longer matches, every door refuses: `#<id>: the spec is not ready: "## Spec values" changed since the owner agreed (ask once, before and
    after, then write the new Owner line)`. No new critic is needed. Other sections may change freely.
15. The critic is not a step of the full chain: its start no longer turns a normal story into one that needs a test-writer
    (`scripts/story/cards.js:fullChain` drops `spec-reviewer`).
16. A Feature gets a scope round before its draft: one question-tool round of at most 3 questions, on the goal, who it is for and what
    stays out. What the request already answers is not asked; nothing left to ask, no round. A Fix has none. Unattended, the
    recommended answers are taken and listed as in value 10. This is rule text; no gate checks it, the closing round shows the answers.
17. `trickster story spec-ready <id> --agreed` (or `--unattended`) writes the `Owner:` line of value 5 or 10 into the spec, commits that one file on the
    story's branch and records the fact `spec-agreed` with `{ branch, commit, spec, values }`. It runs in the worktree that has the branch checked out (found
    through `git worktree list`). It refuses, and writes nothing: another step missing (value 7's line), no branch or no worktree, that file has other
    uncommitted changes, a subagent (`fact-guard.js`: the owner's answer is the main conversation's to write down).
18. The board: the store adds `agreed: true` to a story on every read when it has a `spec-agreed` fact, no work fact at all (`sync.js:isWork`), no
    PR and no resolution. Its stage word does not change, so the in-flight caps, the planner and the retro read it as before. The Board draws an agreed story
    in the Spec column when its kind has a Spec stage (project kinds too); a Fix, Docs or Chore story stays where it is drawn today. Agreed again after work began: nothing moves.
    The fact takes the story out of the Inbox once, with or without an open batch: the owner's yes is its triage; put back there later, it stays.
    A hold stays, with its reason: an agreed story on hold is drawn in Spec with an `On hold` chip (the reason on hover), no longer in the On hold line, and
    is never offered as ready. An agreed story does not count as "needs a spec" (`needs-you.js:needsSpec`). Facts are per clone: another clone's board shows its own.

## Compare list

- agreed story, column: today Inbox, Todo or the On hold line, target Spec → a normal card in the Spec column (owner 12-12)
- Spec column with cards: today the narrow empty strip, target a full column with its count → as Tests is drawn (owner 12-12)
- held story, chip: today none, target `On hold`, amber, clock icon, first in the card's chip row → as drawn, the hold's reason in its title (owner 12-12)
- every other part of the card: no difference. The picture uses #892 as the held example and shows its id pill with the Inbox glyph; the built pill shows the glyph of the story's own stage.

## Touches

**Files and callers**: new `scripts/story/spec-ready.js`; the spec finder of `scripts/story/design-probe.js:cardRefusal` moves into a function both
  use; `scripts/story/cards.js` (260 lines, at its limit: `fullChain` loses a role, `gateRefusal` gains one call in an existing line);
  `scripts/story/cli-cards.js`, `scripts/codex/jobs.js` (doors through `gateRefusal`); `scripts/hooks/agents-status.js` line 91 (the
  `test-writer` joins the roles asked; 255 lines); `scripts/checks/tool-facts.js` (Light's line); the `story` command table; `scripts/story/fact-lines.js` and
  `scripts/story/facts.js` (the kinds `critiqued`, role `spec-reviewer`, and `spec-agreed`, written by the command only); `scripts/story/sync.js` (leaves the Inbox);
  `scripts/story/store.js` (`agreed`); `scripts/story/needs-you.js`; `scripts/hooks/fact-guard.js`; `scripts/dashboard/board.js` (`columnOf`, the On hold line),
  `scripts/dashboard/board-card.js` (the chip, with `ui.js:chip`); `scripts/audit/doc-templates.js` (the section is
  allowed); `scripts/lib/config-work.js` (two knobs); `rules/feature-spec.md`, `skills/feature-build/SKILL.md`,
  `skills/orchestrate/notice.md`, `agents/spec-reviewer.md`.
**Old tests**: the tests that start a test-writer or builder or save a card through the hook or the CLI; their shared
  fixtures gain a ready spec (the test-writer lists them by grep for `card save` and `agents-status`).
**Lanes**: unit, story, docs, dashboard.
**Build items**: 7 (the board's stage, fact, section reader, gate, knobs, refinement offer text, rule texts).
**In flight**: #904 edits `agents-status.js`, `hooks.json` and the report order: this build starts after #904 is on main.

## Alternatives and non-goals

Rounds or critic, either one enough: refused by the owner; rounds share the drafter's blind spots. The two-sided `assess` for
every spec: two agents per fix; kept for big design choices. A second critic pass after folding: refused, it has no natural
end; a later rewrite is #894's case. A typed command instead of the `fact:` line: one more mechanism for the same proof. One more
condition inside `cardRefusal`: it runs at card save only, after the tests are written, and the point is to stop before them.
An exemption for old spec marks: refused, the way through is always open (run the critic, add the section).

## Design probe

Uncovered: a spec rewritten after its critique keeps the old critique; only its values are watched (value 14).
General form: one ready function for every door; #894's stale check joins it as one more condition.
Wins: lock-outs and wrong claims found before tests are written, not in review.
Cost: one sonnet agent per fix, 65k to 84k tokens and 1 to 2 minutes (three runs on 12-12).
Changeability: a new condition is one entry in the ready function's list, with its refusal line.

## Rollout

Optional knobs, defaults in code, no migration. Value 11 keeps running stories going. Undo: `specReady: "warn"` in the clone.

## Contract

New: fact kinds `critiqued`, `spec-agreed`; section `## Critique`; knobs `specReady`, `refinement`; the lines of values 7 and 14; command `story spec-ready` with `--agreed` and `--unattended`. Changed: an `On hold` chip on the story card; the refinement round is
offered, not automatic; a critic's start no longer means the full chain. Kept: the tests-first gate, the Design probe and the use-case checks.

## Test plan

Journey ready-fix
  a Fix with a critiqued, answered, agreed spec: test-writer start, card save, builder start and Codex start pass.
Journey ready-feature
  the same for a Feature on the risky route; the rule text holds the refinement offer and the scope
  round before the draft.
Journey ready-refused
  each missing step of value 7 at each of the five doors: refused, the line names the step; then it passes.
Journey ready-lost-critic
  a critic stopped without the line, with a wrong branch, with a commit without the spec, and the same
  line from a builder: no fact.
Journey ready-changed-values
  A changed spec value after the `Owner:` line: every door refuses with value 14's line; a new hash passes; a changed Status or Touches passes.
Journey ready-other-clone
  no fact, a valid section with an ancestor commit passes; a commit that is no ancestor is refused.
Journey ready-warn
  `warn` prints the line and goes on; an unknown knob value is refused by the config check.
Journey ready-on-board
  an Inbox and an On hold Feature: `--agreed` with a step missing writes nothing; ready, it commits the line and records the fact; the Board draws both under Spec, the
  held one with the chip and its reason; a test-writer's start moves them to Tests. A Fix stays in To do. Put back in the Inbox it stays there. The caps count is the same before and after;
  the "needs a spec" count drops by one; a held story is not ready. A subagent's call, a dirty spec file and a story with no branch are refused.
Rules: the tiny route, Docs and Chore pass without a spec; a story with `tests-written` passes; findings and lines counted, `->` read;
  the unattended `Owner:` line counts; a sub-story passes on its parent's spec; a normal story with a critic and no test-writer keeps the
  normal route; a hotfix is refused like any fix; no spec found is refused; `check --light` prints the warning once.

## Critique

Critic: spec-reviewer 12-12 at 8a4b33f4, 8 findings
- the critic's own start would force every normal story onto the full chain → Spec value 15
- the section can be typed by hand, and later edits pass → Spec value 14
- the doors differ and the early returns skip the check → Spec value 6
- sub-stories that share a spec get no fact → Spec value 3
- lock-outs: old marks, no spec found, hotfixes → Spec value 7
- Light mode has no door → Spec value 8
- put the check inside the Design probe's card refusal → declined: it runs at card save only, after the tests are written
- unsupported claims, build items and readers left to guess → Spec value 9
Critic: spec-reviewer 12-12 at 72e38e1d, 5 findings on values 17 and 18
- it drops a hold that has a reason → owner: the hold stays, shown by a chip
- it drops the open batch's rule for the Inbox → declined: the owner's yes to a spec is the triage
- the stage word breaks for re-agreed, PR and no-commit stories, and other readers take it as "spec missing" → Spec value 18
- anyone may write the fact, and its line may never be committed → Spec value 17
- fact data, folder and other clones left to guess → Spec value 17
Owner: agreed 12-12, values 6bf64607

## Status

12-12: the owner chose the concept, no exception for hotfixes, one question when agreed values change,
and a short scope round before a feature's draft. The critic's findings are folded in.
12-12, after the first yes: the owner added the Spec column on the board (values 17 and 18, value 6's command).
12-12: tests first: 39183311 (42 failing). Built on `feature/a-857-spec-ready`: `scripts/story/spec-ready.js` (the gate, one call in `cards.js:gateRefusal`), `scripts/story/spec-agree.js` (the command), the facts `critiqued` and `spec-agreed`, `agreed` in the store, the Spec column and the `On hold` chip on the Board, the two knobs, the four texts. Three of the test-writer's tests needed a fix (`ready-warn` order, the board fixture's in-flight cap, the branch the stage is derived from) and `work-profiles.test.js` one line (the Touches section missed it).
