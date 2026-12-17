<!-- template: spec v4 -->
# Reviewers start once on a stable head (#966)

Goal: a story is reviewed once, not again after every later fix.

## Root cause
The card-reviewer (and on the risky route security and isolation) start at once on the built head. On a screen change
the picture check comes after (skills/orchestrate/notice.md, ux-round.md), and its fix round moves the head, so every
reviewer runs again.

## Behaviour
1. Order after `built`: cheap checks first (the builder's end check, lint, audit, the card review script's checks).
   Red: back to the builder before any reviewer starts.
2. On a screen change next: after pictures, the UX round and the picture check, with their one fix round.
3. Then card, security and isolation (and the lens reviewers) start together on that head. Then the owner's look.
4. The start of a card, security or isolation reviewer on a screen story is refused while no ux-reviewer verdict
   covers the built head: none, or CHANGES with no newer `built` fact. The refusal says which step comes first.
5. Spec-pass reviews are not held. Reviewers still do not wait for CI (#715).

## Use cases
- A screen story is built; the picture check finds a fault; the reviewers see only the fixed head → Spec value 1
- A builder's head fails lint → Spec value 2
- A story with no screen change → Spec value 3

## User journeys
First and daily:
- built, pictures, picture check approved, then the reviewers start. → test: reviewers-once
Failure and recovery:
- a reviewer started too early is refused with the next step; after the fix round it starts. → test: reviewers-once
Another person or machine:
- the rule reads the story's facts and the diff; no setup. → test: reviewers-once
Leaving and off:
- `ui.uxReviewer` off: no picture check, reviewers start as today. → test: reviewers-once

## Spec values
1. On a screen change the picture check and its fix round come before card, security and isolation.
2. Cheap checks come before any reviewer.
3. A story with no screen change starts its reviewers as today, after the cheap checks.

## Touches
**Files and callers:** `atStart` (scripts/hooks/review-gate.js) called by agents-status.js, scripts/hooks/agent-gates.js,
skills/orchestrate/notice.md and ux-round.md, skills/feature-build.
**Old tests:** test/journeys/review-gate.test.js and the agent-gate journeys.
**Lanes:** a gate change: risky route. **Build items:** 3. **In flight:** none found.
**Reuse:** `needsLook` (scripts/lib/ui-targets.js), the ux-reviewer verdict fact, `atStart`'s refusals.

## Alternatives and non-goals
Order by instruction only: rejected, it is today's state in other words. Carrying approvals over a picture fix:
rejected, a code change needs review. Non-goals: the merge gate, round counts, which roles review a route.

## Design probe
Uncovered: a fix after the owner's look still re-reviews.
General form: the start gate holds expensive work until the head is settled.
Wins: one review round less on each screen story with a picture fix.
Cost: reviewers start later on screen stories.
Changeability: the order is one function beside `atStart`.

## Rollout
Next trickster version; no state change. Stories already in review are not affected.

## Contract
One new refusal text at a reviewer's start.

## Test plan
Journey reviewers-once (`test/journeys/reviewers-once.test.js`, through the hook's input): screen story without a
picture verdict refused for each role; after APPROVED allowed; CHANGES then a new build allowed; no screen change and
ux reviewer off allowed; spec pass allowed.

## Status
Draft. Build items: (1) the start refusal, (2) the order in the skills, (3) the cheap-check step before reviewers.
Open question: do the cheap checks include CI (recommended: no, keep reviewers beside CI, #715).
Open question: merged #871 wants Track 1 stories off gates and hooks to take the card review alone (recommended: not
here, its own config PR the owner approves).
Open question: must the reviewers wait for the UX round's owner answer too (recommended: yes, its fix round moves the
head; unattended applies nothing and does not wait).
