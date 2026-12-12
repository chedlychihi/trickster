<!-- template: spec v4 -->
# Spec ready: no tests or job card before a critic read the spec (story #857)

Feature: a spec counts as ready only after a critic agent read it and every finding has an answer; tests and job cards
  wait for that. The refinement round (several critics) is offered for big work, no longer automatic.
Goal: the owner (12-12): thorough specs build better and prevent later problems. On 12-12 the main conversation drafted
  three fix specs alone; a critic run on two of them afterwards found two lock-outs, a hook that would never fire and a
  wrong count the owner had already decided on.
Who: the main conversation (drafts, folds findings in); the `spec-reviewer` (the critic, read-only); the owner (one round).
Flow:
  1. The main conversation drafts the spec from the code and the request, and commits it on the story's branch.
  2. The critic reads that commit and reports at most 8 findings; its stop records the `critiqued` fact.
  3. Each finding gets a line in `## Critique`: taken, declined with the reason, or a question for the owner.
  4. One Q&A round for a fix, the full rounds for a feature or risky work; the owner's open points come from step 3.
  5. The spec says `Owner: agreed <date>`; the test-writer, the job card and the builder may start.
Who can do what: only a spec-reviewer's stop writes the fact; only the owner agrees; nobody skips one spec by a flag.
Created / changed: one fact kind, one spec section, two profile knobs, one gate function; texts of four rules.
Ends / cleanup: nothing to clean; the fact stays with the story's facts.
Settings: `work.profiles.<name>.specReady` and `work.profiles.<name>.refinement` (values 8 and 9).
Notifications: the refusal or warning line; the refinement offer is one question.
Reuse: the agent-stop hook's `fact:` lines (`scripts/story/fact-lines.js`), the tests-first gate
  (`scripts/story/cards.js:gateRefusal`), the spec finder (`scripts/story/specs.js:specSources`), the profile knobs, the
  existing `spec-reviewer`.
Not included: a second critic pass after the findings are folded in; specs gone stale on main (#894); job card content
  (#895); the two-sided `assess` skill, which stays the owner's own call.
Open questions: none.

## Use cases

- The owner wants a fix spec attacked before answering questions when the main conversation drafted it alone → Spec value 1
- The owner wants only the points that need them when a critic found many → Spec value 5
- The owner wants several critics when the work is big → Spec value 9
- A builder wants a spec without gaps when a job card names it → Spec value 6
- The main conversation wants the missing step named when it starts tests too early → Spec value 7
- The owner wants small fixes to stay fast when a change is tiny or docs only → Spec value 2
- The owner wants unattended work to go on when nobody answers the round → Spec value 10
- A teammate wants open stories to go on after the update when their tests are already written → Spec value 11

## User journeys

First and daily:
- 1. the bug is described 2. the draft is committed 3. the critic reports 4. one round 5. tests start → test: ready-fix
- 1. a feature's draft 2. the critic 3. the refinement offer 4. the rounds 5. tests start → test: ready-feature
Failure and recovery:
- 1. tests start with no critique 2. refused, the missing step named 3. the critic runs 4. tests start → test: ready-refused
- 1. the critic dies without its fact line 2. still refused 3. a fresh critic → test: ready-lost-critic
Another person or machine:
- 1. the spec was critiqued in another clone 2. this clone has no fact 3. the pushed section names critic and commit → test: ready-other-clone
Leaving and off:
- 1. the profile is light or the knob says warn 2. the line is a warning 3. work goes on → test: ready-warn

## Spec values

1. Ready means all three: a `critiqued` fact for the story's spec, a valid `## Critique` section, and its `Owner:` line.
2. Which stories: every story whose kind is tests-first (`prGate.testsFirst`), on the normal and risky routes. The tiny
   route and the Docs and Chore kinds need nothing. A file on the router's risky list is never tiny, as today.
3. The critic is the `spec-reviewer`. Its report ends with `fact: critiqued branch=<branch> commit=<sha> findings=<n>`, the last
   line. The agent-stop hook records it when the commit is on that branch and holds the story's spec.
4. The critic's checks for a fix, before its checklist: is the root cause proven, or is it a symptom; which other callers,
   roles, modes and clones does the change reach; can it lock work out; is there a simpler concept; which numbers and
   claims in the spec does the evidence not support; what must a builder still guess. At most 8 findings, best first.
5. `## Critique` sits before `## Status`:
   `Critic: spec-reviewer <dd-mm> at <sha9>, <n> findings`, then one line per finding,
   `- <finding> → Spec value <n> | declined: <reason> | owner: <answer>`, then `Owner: agreed <dd-mm>`. The number of lines equals
   the fact's `findings`; `0 findings` needs no line. `->` is accepted for `→`.
6. One function answers "is it ready" for every door: `story card save`, `story card brief`, and the start of a `test-writer`,
   a `builder` and a Codex job. No door has its own rule.
7. The refusal names the story, the first missing step and what to do:
   `#<id>: the spec is not ready: no critique (start trickster:spec-reviewer on <spec path>)`;
   `…: <m> of <n> findings have no line in "## Critique"`; `…: no "Owner: agreed" line (run the Q&A round)`.
8. `work.profiles.<name>.specReady`: `block` | `warn`; default `warn` for light, `block` for normal, turbo and night. `warn` prints
   the same line with `warning:` in front and goes on. The active profile of the clone decides (as `specCases`).
9. `work.profiles.<name>.refinement`: `always` | `ask` | `never`; default `ask`, and `never` for night. Work is big when the route is
   risky or the spec has more than 3 build items. `ask` offers it in one question that names each reader and what it looks
   at; on big work the offer comes first with "(Recommended)". The readers are those of today (#817).
10. Unattended (Away, night): the critic runs; open points take the recommended option; the line reads
    `Owner: recommended answers, unattended <dd-mm>`, counts as agreed, and the return report lists those points.
11. A story that already has a `tests-written` or `built` fact when the update lands is not asked.
12. Another clone: a fact is local. A valid `## Critique` section whose `at <sha9>` is an ancestor of the branch's head counts as
    the fact.
13. Order in the rules: draft, critic, Q&A. `feature-spec`, `feature-build`, `notice.md` and `agents/spec-reviewer.md` say the same.

## Touches

**Files and callers**: new `scripts/story/spec-ready.js`; `scripts/story/cards.js:gateRefusal` (callers `cli-cards.js`,
  `codex/jobs.js`, `hooks/agents-status.js`; the file is at its 260-line limit: one call only);
  `scripts/hooks/agents-status.js` (255 lines: the test-writer's start asks too); `scripts/story/fact-lines.js` and
  `scripts/story/facts.js` (the kind `critiqued`, role `spec-reviewer`); `scripts/audit/doc-templates.js` (the section is
  allowed); `scripts/lib/config-work.js` (two knobs); `rules/feature-spec.md`, `skills/feature-build/SKILL.md`,
  `skills/orchestrate/notice.md`, `agents/spec-reviewer.md`.
**Old tests**: the tests that start a test-writer or builder or save a card through the hook or the CLI; their shared
  fixtures gain a ready spec (the test-writer lists them by grep for `card save` and `agents-status`).
**Lanes**: unit, story, docs.
**Build items**: 6 (fact, section reader, gate, knobs, refinement offer text, rule texts).
**In flight**: #904 edits `agents-status.js` and the report order; #904 merges first.

## Alternatives and non-goals

Rounds or critic, either one enough: refused by the owner; rounds share the drafter's blind spots. The two-sided `assess` for
every spec: two agents per fix; kept for big design choices. A second critic pass after folding: refused, it has no natural
end; a later rewrite is #894's case. A typed command instead of the `fact:` line: one more mechanism for the same proof.

## Design probe

Uncovered: a spec shared by several stories (one critique counts for each story the spec's first heading names).
General form: one ready function for every door; #894's stale check joins it as a fourth condition.
Wins: lock-outs and wrong claims found before tests are written, not in review.
Cost: one sonnet agent and about 2 minutes per fix (measured 12-12: 79k and 84k tokens).
Changeability: a new condition is one entry in the ready function's list, with its refusal line.

## Rollout

Optional knobs, defaults in code, no migration. Value 11 keeps running stories going. Undo: `specReady: "warn"` in the clone.

## Contract

New: fact kind `critiqued`; section `## Critique`; knobs `specReady`, `refinement`; the lines of value 7. Changed: the refinement round is
offered, not automatic. Kept: the tests-first gate, the Design probe and the use-case checks.

## Test plan

Journey ready-fix
  a Fix with a critiqued, answered, agreed spec: test-writer start, card save, builder start and Codex start pass.
Journey ready-feature
  the same for a Feature on the risky route; the rule text holds the refinement offer.
Journey ready-refused
  each missing step of value 7 at each of the five doors: refused, the line names the step; then it passes.
Journey ready-lost-critic
  a critic stopped without the line, with a wrong branch, with a commit without the spec, and the same
  line from a builder: no fact.
Journey ready-other-clone
  no fact, a valid section with an ancestor commit passes; a commit that is no ancestor is refused.
Journey ready-warn
  `warn` prints the line and goes on; an unknown knob value is refused by the config check.
Rules: the tiny route, Docs and Chore pass without a spec; a story with `tests-written` passes; findings and lines counted, `->` read;
  the unattended `Owner:` line counts.

## Status

12-12: the owner chose the concept (draft, critic, Q&A; critic always; refuse per profile; tiny and docs skip). Draft, not yet critiqued.
