<!-- template: spec v4 -->
# UX round: after each UI build the owner picks fixes for what still looks off (story #892)

Feature: after a screen is built, the ux-reviewer lists its design problems with two fixes each and draws its picks; the owner answers in question
  rounds; the builder fixes the chosen ones in one round, before the code reviews.
Goal: the owner, 11-12: screens get better while they are built, not weeks later. Model run: the dashboard top (#890), where ten problems were found after
  the build and cost a hotfix of their own.
Who: the ux-reviewer (finds, draws); the main conversation (asks, because agents cannot); the owner (picks); the builder (fixes).
Flow:
  1. The builder reports a screen change as built, its own checks green.
  2. The ux-reviewer does its picture check, then lists the N worst design problems, each with two fixes and its pick, and draws the screen with its
     picks applied (the draft).
  3. The main conversation shows the built picture beside the draft and asks in rounds of up to 4 questions, worst problem first.
  4. The answers update the draft once; the owner confirms it; it becomes the story's target picture.
  5. The builder fixes everything picked in one round. Then the code reviews, the PR and the owner's look, as today.
Who can do what: only the owner picks and confirms; the ux-reviewer changes no code; a confirmed target is never redrawn to match the build.
Created / changed: the draft (an HTML file and its picture); the spec's `Targets:` line; one knob; three agent and skill texts.
Ends / cleanup: the draft's HTML goes with the story's scratch folder; the confirmed picture stays with the spec, the target it replaces is removed.
Settings: `work.profiles.<name>.uxFindings` (value 2); `ui.uxReviewer` off turns the whole round off, as today.
Notifications: the question rounds only.
Reuse: the picture check and `trickster shot` (`agents/ux-reviewer.md`), the Targets rules and their SHA confirmation (`docs/specs/screen-targets.md`), the owner's
  look (`ui.lookStep`), `docs/rules/taste.md`, the decision lines of the card review.
Not included: a UX round for a screen nobody changed; a check that stops a merge when a problem stays open; drawing options before the build, which the
  spec step does already.
Open questions: none.

## Use cases

- The owner wants to see what is still off when a screen is built → Spec value 3
- The owner wants to choose between two fixes, or leave it, when a problem is shown → Spec value 4
- The owner wants to see the result before it is built when several fixes are picked → Spec value 5
- The owner wants fewer questions when the change is small → Spec value 2
- The builder wants one list, not a trickle, when the owner has answered → Spec value 6
- The owner wants the build to go on when they are away → Spec value 8
- The owner wants a pick never to be asked twice when the same screen changes again → Spec value 7
- A teammate wants their own number when they work on their clone → Spec value 2

## User journeys

First and daily:
- 1. a small screen change is built 2. five problems 3. two question rounds 4. the draft is confirmed 5. one fix round 6. reviews → test: ux-round-small
Failure and recovery:
- 1. the picture check fails 2. the builder fixes that first 3. then the round starts → test: ux-round-after-check
- 1. the owner dismisses the questions 2. nothing is changed 3. the problems stay listed for their look → test: ux-round-dismissed
Another person or machine: none: the round runs where the screen was built, and the target travels with the spec
Leaving and off:
- 1. the owner is away 2. the round is listed, not asked 3. the story waits for their look as today → test: ux-round-away
- 1. `uxFindings` is 0 2. the picture check runs alone → test: ux-round-off

## Spec values

1. When: every story that changes a file of `ui.files`, on any route but tiny, after the builder's `built` and before the card review. Once per story: a later fix
   round gets the picture check only.
2. How many: `work.profiles.<name>.uxFindings` `{ big, small }`, each 0 to 20, per clone. Defaults: 10 and 5 for normal, turbo and night; 3 and 3 for light. Big is a
   new screen, or 3 or more parts changed (rows of the spec's `## Compare list`). The main conversation writes `Findings: <n>` in the ux-reviewer's brief.
   N is a ceiling: fewer real problems give a shorter list, and none is a valid answer.
3. One finding, worst for the user first: `<k>. <part>: <what is wrong, as the user meets it>`, `A: <fix>`, `B: <fix>`, `Pick: A|B, <why in a few words>`, and the
   crop that shows it. The list replaces today's taste ideas. It never repeats a line of `taste.md` the owner decided the other way, nor a row the confirmed target
   shows on purpose, unless a user cannot use it.
4. The questions: one per finding, its options A and B (the pick first, with "(Recommended)") and "Leave as is"; 4 in a round, until all are answered. The built
   picture and the draft are shown before the first round.
5. The draft: the built page saved as one HTML file, the picks applied, shot at the same width as the built picture, next to it as `<spec>-draft.png`. The answers change it once.
   The owner confirms it in one last question; then it is saved as a `Targets:` picture with its SHA, in place of the target of that screen. All "Leave as is": no
   draft to confirm, the target stays.
6. The fix brief holds the confirmed picture and the picked fixes as numbered lines. One round, tests first where behaviour changes. The picture check that follows
   compares with the new target.
7. A pick against the recommendation, and each "Leave as is", is one line in `docs/rules/taste.md`, by its rule.
8. Unattended, the round is not asked and nothing is applied: the findings and the draft go to the return report, and the story waits for the owner's look
   (`ui.lookStep`) as today. At their return the rounds come first, then the look.

## Touches

**Files and callers**: `agents/ux-reviewer.md` (31 lines, limit 40: the taste-idea part is replaced); `skills/orchestrate/notice.md` (89 lines, limit 90: its UX sentence points to the
  new file); new `skills/orchestrate/ux-round.md` (the steps of values 3 to 8); `skills/orchestrate/modes.md` (the return); `rules/feature-spec.md` (194 lines: "taste ideas" becomes
  the UX round); `scripts/lib/config-work.js` (the knob); `docs/specs/work-profiles.md`.
**Old tests**: the text tests that name "taste ideas" or "3 ideas".
**Lanes**: unit, docs.
**Build items**: 3.
**In flight**: #857 rewrites lines of `notice.md` and `feature-spec.md`; this build starts after it. #891 adds a knob to the same file.

## Alternatives and non-goals

After the code reviews, as the picture check runs today: every picked fix moves the head, so both reviews and CI run twice. Letting the builder apply the picks unasked:
the owner's taste wins and is not known. A gate that counts answered findings: the owner's look already stops the merge.

## Design probe

Uncovered: a project without `ui.files` never gets a round
General form: the same list could serve a page that is already live; today it starts from a build only
Wins: the ten problems of the dashboard top would have been one fix round and not a story of their own.
Cost: one ux-reviewer run that exists already gets longer; 2 to 3 question rounds for a big screen.
Changeability: the number is a knob; the steps live in one file.

## Rollout

An optional knob, no migration. Stories already in review finish the old way.

## Contract

New: knob `uxFindings`, brief line `Findings: <n>`, `skills/orchestrate/ux-round.md`. Changed: the ux-reviewer's taste ideas become findings; the picture check moves before
the card review.

## Test plan

Journey ux-round-small
  The texts agree: `notice.md` sends every screen build to `ux-round.md` before the card review; that file holds the finding's form, the three options, 4 a round, the one
  redraw, the confirmation and the one fix round; `ux-reviewer.md` holds the same form and the line `Findings:`.
Journey ux-round-after-check
  The text puts the picture check and its fix before the questions.
Journey ux-round-dismissed
  The text says: no answer, no change, the findings stay for the look.
Journey ux-round-away
  `modes.md` and `ux-round.md` agree: listed, not asked, asked at the return.
Journey ux-round-off
  `uxFindings` 0 and `ui.uxReviewer` off: the text runs the picture check alone, or nothing.
Rules: the knob's defaults per profile, 0 to 20, a wrong value refused naming it; the line limits of the agent and skill files hold.
First real run: the next screen story of this repository, its rounds timed.

## Status
12-12: draft from the owner's picks of 11-12, waiting for its critic.
