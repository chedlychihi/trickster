<!-- template: spec v3 -->
Feature: refinement round on a draft spec, and a mid-build look
Goal: design problems reach the owner before the build, not after it works.
Who: the owner, on every normal and risky feature story.
Flow:
  1. The spec Q&A ends in a draft spec; a screen story has its drawn target.
  2. Readers start together on the draft: the spec-reviewer; on a screen story the ux-reviewer; on a risky or large
     story a second spec-reviewer whose brief has the line `Pass: builder`.
  3. All findings reach the owner as one multi-select, then "build it / change something".
  4. Screen story: the builder stops after its first visible screen; the owner gets a picture and one question while a
     fresh builder carries on from the hand-off.
Who can do what: the owner picks findings and answers the look; readers only report.
Created / changed: hand-off files; for the look, `<scratchpad>/handoff/<id>-first-look.png` and a `wip:` commit.
Ends / cleanup: as every hand-off; the builder stops its preview before reporting.
Settings: none new. The ux pass follows `ui.uxReviewer`; the mid-build question follows `ui.lookStep`.
Notifications: one question at the first look; none in Away or an unattended run.
Reuse: extends skill feature-build step 3 (spec review), notice.md "A screen change" (the ux-reviewer spec pass already
runs next to the spec-reviewer), the brief-line pattern of `Lens:`, builder.md step 4's live preview and hand-off.
Not included: the tiny route; new agents, config keys or hooks; any change to the tests-first or review gates.
Open questions: none.

## Spec values
- Builder pass: "the risky route, or a spec with more than 3 build items" (owner 09-12).
- Mid-build look: "ask, don't wait" (owner 09-12).
- UX judges the draft: what would stop the user from keeping the screen (owner 09-12).
- The tiny route gets no new agents or questions (owner 09-12).

## Touches
**Files and callers**: `skills/feature-build/SKILL.md` step 3; `skills/orchestrate/notice.md` (Agent rules: "A screen
change" and Risky chain; step 3: the first-look notice); `agents/spec-reviewer.md`; `agents/ux-reviewer.md`;
`agents/builder.md` step 4; `rules/feature-spec.md` (Workflow step 2; the preview sentence of Screen comparison).
**Old tests**: the text tests reading these files (`test/ui-rules.test.js`, `test/phase4b-docs.test.js`,
`test/phase4b-docs-targets.test.js`, `test/design-probe-text.test.js`, `test/faster-stories-rules.test.js`,
`test/loosen-reviewers.test.js`, `test/workflow-wired-in.test.js`); none should assert a sentence this removes.
**Lanes**: unit.
**Build items**: 3 (readers, UX lens, mid-build look).
**In flight**: #813 (work profiles) may edit notice.md; whoever lands second merges.

## Alternatives and non-goals
A read-only builder start for the builder pass: refused, the tests-first gate blocks a risky builder before tests, and
the gate stays as it is. A builder that waits for the owner: refused, it stalls a night. A new agent: not needed, the
brief line carries the lens.

## Design probe
Uncovered: a screen that changes again after the first look: Not included (the final Look covers it). Bug fixes: Not
included beyond their one Q&A round.
General form: a reader is a role plus one brief line; a project's own `review.reviewers` can join later.
Wins: a wrong layout costs one screen of code, not the whole build.
Cost: one more sonnet read on risky or large work; one more builder start per screen story.
Changeability: who reads is one list in feature-build step 3.

## Rollout
Text only; no config or state change. Reverting the commit undoes it.

## Contract
New brief line: `Pass: builder` (spec-reviewer). New builder report first line: `DONE_WITH_CONCERNS (first look)`. The
ux-reviewer spec pass ends with a verdict line on the spec commit's full sha (without one its stop counts as a CHANGES
round).

## Test plan
Rules (text tests), `test/refinement-round.test.js`:
  1. feature-build step 3 names the three readers, "more than 3 build items", one multi-select; tiny route skips.
  2. spec-reviewer names `Pass: builder`: what it would guess, build differently, or split.
  3. ux-reviewer's early pass names what would stop the user keeping the screen, and the verdict line.
  4. builder and notice.md name the first look: stop, picture, fresh builder first, then the question; Away asks nothing.
Test files: `test/refinement-round.test.js`

## Status
Draft; spec review next.
