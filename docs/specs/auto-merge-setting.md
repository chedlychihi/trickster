<!-- template: spec v4 -->
# Auto-merge as a setting (#978)

Goal: a green, approved PR does not wait for a yes the owner always gives.

## Root cause
Auto-merge is a bare git config key, `trickster.autoMerge` (skills `ship-a-branch`, `orchestrate`; `story next`,
`ship/away-merge.js`). The owner has to know the command, and risky and other PRs are treated alike.

## Behaviour
1. The setting is an owner switch: `trickster switch autoMerge on|off`, default off, per clone. It is a row of the
   table in `scripts/lib/switches.js`, so the ask rule, the guards and the doctor cover it.
2. On: a tiny or normal PR that is green and approved is merged by the session without asking.
3. By day a risky PR (story route `risky`, or a diff on a router risky path) is left open and reported
   "ready, waits for you". `story next` says so, and `merge --train` leaves it out.
4. In a night run every green, approved PR merges, risky included.
5. Every existing gate still runs: required checks, reviewer approvals at the head, Look OK, tests first, the away
   rules (no config or workflow change, main conversation only, nothing after away's time ran out).

## Use cases
- The owner turns it on and a normal PR merges when green and approved → Spec value 1
- A risky PR is green at noon and waits for the owner → Spec value 2
- A risky PR is green during a night run and merges → Spec value 3
- A PR with a red check or a missing approval → Spec value 4

## User journeys
First and daily:
- switch on; a green approved normal PR merges, a risky one is listed as waiting. → test: auto-merge-setting
Failure and recovery:
- a gate refuses; the PR stays open and the refusal shows. → test: auto-merge-setting
Another person or machine:
- another clone has its own switch, off until its owner turns it on. → test: auto-merge-setting
Leaving and off:
- switch off: every PR waits for the owner again. → test: auto-merge-setting

## Spec values
1. With the switch on, green approved tiny and normal PRs merge themselves.
2. By day a risky PR waits for the owner.
3. In a night run every green approved PR merges.
4. The setting never weakens a merge gate, and only the owner changes it.

## Touches
scripts/lib/switches.js, scripts/lib/migrations.js, scripts/ship/away-merge.js, scripts/ship/train.js,
scripts/story/next.js, skills/ship-a-branch/SKILL.md, skills/orchestrate/batch.md, skills/orchestrate/modes.md, test/

**Reuse:** the switch table (#749), `riskyHit` (scripts/story/route.js), `awayMerge` and its screen (away-merge.js).

## Alternatives and non-goals
A config key: rejected, it would need a PR and apply to every clone. A background merger: rejected, the session
merges. Non-goal: GitHub's own auto-merge.

## Design probe
Uncovered: a PR with no story has no route and waits for the owner; a plain `trickster merge` of a risky PR by day is
not blocked, since the owner's "merge it" runs the same command.
General form: a per-clone owner choice is a switch row; readers ask one function.
Wins: one place to turn it on; the day rule for risky PRs is code for trains.
Cost: a migration step.
Changeability: one function answers "may this PR merge itself now".

## Rollout
Next trickster version. A migration turns the switch on where git config `trickster.autoMerge` is `true`.

## Contract
`trickster switch autoMerge on|off`; the readers print `auto merge: on|off`.

## Test plan
Journey auto-merge-setting (`test/journeys/auto-merge-setting.test.js`): off waits; on merges a normal PR; a risky
one waits by day and merges in a night run; a red or unapproved one never merges; a subagent cannot set the switch.

## Status
Draft. Build items: (1) the switch and its migration, (2) the may-merge function used by next, train and away-merge,
(3) the skill texts.
Open question: what marks a night run (recommended: `trickster work night`, which turns away on, so the away rules
apply; an unattended Normal run "until noon" then counts as day).
Open question: does a single `trickster merge` of a risky PR by day need proof of the owner's yes (recommended: no,
the skill and the train hold it).
Open question: does the switch replace the git config key (recommended: yes, one setting only).
