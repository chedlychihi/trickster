<!-- template: spec v4 -->
# Reviewers start once on a stable head (#966)

Goal: a story is reviewed once, not again after a later picture fix.

## Root cause
The card-reviewer (on the risky route also security and isolation) starts at once on the built head, and the texts
put the picture check after the card review (skills/orchestrate/notice.md, ux-round.md, agents/ux-reviewer.md). Its
fix round moves the head, so reviewers run again. How often that happened is not measured.

## Behaviour
1. On a screen change the order is: built, the UX round (already first today), the picture check and its one fix
   round, then card, security, isolation and the lens reviewers, then the owner's look.
2. The picture check works from the spec and its Targets alone and records APPROVED or CHANGES at the built head with
   the verdict command. Its CHANGES does not count toward the fix-round cap. The card-reviewer keeps its own table; a
   difference there is a normal card fix round.
3. A card, security or isolation reviewer's start is refused until the story has a picture-check APPROVED, or a
   picture-check CHANGES followed by a newer `built` fact. Later heads never ask again.
4. It holds only when the branch diff is a screen change (`isScreenChange`), `ui.uxReviewer` is on, `uxFindings` is
   above 0, the route is not tiny and the spec has Targets. An unreadable diff or spec allows the start.
5. Attended, the reviewers wait for the owner's design answer: its fix comes before the picture check. Unattended,
   they never wait for the owner.
6. A story whose files touch no safety gate (the router's risky list: hooks, CI workflow, install, protected paths,
   gate code) takes the normal route and one card review: no security, isolation or lens review (#871). The merge
   gate is unchanged.
7. Spec-pass reviews are not held. Reviewers still do not wait for CI (#715).

Threat model: a sloppy orchestrator starting reviewers early; bug classes: a false refusal that locks a story, a
stale or wrong-head ux verdict, the draft read's APPROVED counted as a picture check.

## Use cases
- A screen story is built; the picture check finds a fault; the reviewers see only the fixed head → Spec value 1
- A night run builds a screen story → Spec value 2
- A chore touches no gate → Spec value 3

## User journeys
First and daily:
- built, pictures, picture check approved, then the reviewers start. → test: reviewers-once
Failure and recovery:
- a reviewer started too early is refused with the next step; after the fix it starts. → test: reviewers-once
Another person or machine:
- the rule reads the story's facts and the diff; no setup. → test: reviewers-once
Leaving and off:
- `ui.uxReviewer` off: no picture check, reviewers start as today. → test: reviewers-once

## Spec values
1. On a screen change the picture check and its fix round come before card, security and isolation.
2. Reviewers wait for the owner's design answer when attended, never in an unattended run.
3. A story that touches no safety gate gets one card review.

## Touches
**Files and callers:** `atStart` and `GATED`, which gains the isolation-reviewer (scripts/hooks/review-gate.js);
`startGates` (scripts/hooks/agents-status-recover.js), its caller, also on a lost start; agents/ux-reviewer.md
(40-line limit); skills/orchestrate/notice.md and ux-round.md.
**Old tests:** test/journeys/review-gate.test.js (today: ux, isolation and builder starts are never gated),
test/journeys/ux-round-texts.test.js.
**Lanes:** a gate change: risky route. **Build items:** 3. **In flight:** none found.
**Reuse:** `isScreenChange` (scripts/lib/ui-targets.js), the verdict command, `atStart`'s refusals, `riskyHit`.

## Alternatives and non-goals
Order by instruction only: rejected, it is today's state in other words. A cheap-checks step before reviewers:
rejected, `built` already needs the end check. Non-goals: the merge gate, round counts, the review profile keys.

## Design probe
Uncovered: a fix after the owner's look still re-reviews.
General form: the start gate holds expensive work until the head is settled.
Wins: one review round less on each screen story with a picture fix.
Cost: reviewers start later on screen stories.
Changeability: the rule is one function beside `atStart`.

## Rollout
Next trickster version; no state change. A story already past its picture check without a recorded verdict records
one once.

## Contract
One new refusal text at a reviewer's start; the picture check's verdict.

## Test plan
Journey reviewers-once (`test/journeys/reviewers-once.test.js`, through the hook's input): card, lens card, security
and isolation refused without a picture verdict; APPROVED allows; CHANGES then a new build allows; a later head
allows; the draft read does not count; each off case of Behaviour 4; spec-pass starts of security and isolation
allowed; a diff off the risky list routes normal.

## Critique
- 1 taken: the picture check records a verdict; it does not count toward the cap; ux-reviewer.md in Touches.
- 2 taken: later heads never ask again.
- 3 taken: the hold's conditions are listed; unreadable allows.
- 4 taken: the picture check runs before the card review; the texts and the root cause are corrected.
- 5 taken: the cheap-checks value and build item are dropped.
- 6 taken: isolation gated, the old test and `startGates` named, test lines added.
- 7 taken: Threat model line; open questions settled.
Owner: agreed 17-12, values 9075f831, main c1385babd

## Status
Draft, critic folded in. Tests first: see the branch's first test commit. Owner: reviewers wait for the design answer when attended only; #871 is included (17-12).
Build items: (1) the picture-check verdict, (2) the start refusal, (3) the order and route texts.
