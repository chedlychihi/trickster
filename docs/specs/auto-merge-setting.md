<!-- template: spec v4 -->
# Auto-merge as a setting (#978)

Goal: a green, approved PR does not wait for a yes the owner always gives.

## Root cause
Auto-merge is a bare git config key, `trickster.autoMerge` (skills `ship-a-branch`, `orchestrate`; `story next`,
`ship/away-merge.js`). The owner has to know the command, and risky and other PRs are treated alike.

## Behaviour
1. `trickster switch autoMerge on|off`: an owner switch, default off, per clone (table in `scripts/lib/switches.js`).
2. `trickster switch nightRun <HH:MM|off>`: an owner switch that marks a night run and lapses by itself at that time.
   The work mode stays Normal.
3. The session merges by itself with `trickster merge <pr> --auto`. It checks the switch, the risky rule (the base's
   config) and the approved fact at the head. `merge --train` started by the session checks the same.
4. By day a risky PR waits, by instruction: the skills say to report "ready, waits for you". A plain
   `trickster merge <pr>` gets no new refusal. In a night run every green approved PR merges, risky included.
5. `story next` reports by route only. Every existing gate still runs: required checks, approvals, Look OK, tests
   first, and the away rules while away is on.
6. No migration: where the old git key is `true`, update prints "run `trickster switch autoMerge on`". Nothing reads
   the key any more.

Threat model: a sloppy or over-eager agent; it may forget `--auto` or try to set a switch. It is not an attacker who
edits files or forges facts.

## Use cases
- The owner turns it on and a normal PR merges when green and approved → Spec value 1
- A risky PR is green at noon and waits for the owner → Spec value 2
- A risky PR is green during a night run and merges → Spec value 3
- A PR with a red check or a missing approval → Spec value 4

## User journeys
First and daily:
- switch on; `--auto` merges a green approved normal PR and refuses a risky one by day. → test: auto-merge-switch
Failure and recovery:
- a gate refuses; the PR stays open and the refusal shows. → test: auto-merge-switch
Another person or machine:
- another clone has its own switches, off until its owner turns them on. → test: auto-merge-switch
Leaving and off:
- the night run lapses at its time; with autoMerge off `--auto` merges nothing. → test: auto-merge-switch

## Spec values
1. With the switch on, green approved tiny and normal PRs merge themselves.
2. By day a risky PR waits for the owner.
3. In a night run every green approved PR merges.
4. The setting never weakens a merge gate, and only the owner changes it.

## Touches
**Files and callers:** scripts/lib/switches.js (a time value), scripts/ship/merge.js, away-merge.js, train.js,
scripts/story/next.js, workflow-map-steps.js, workflow-lines.js, scripts/hooks/fact-guard.js,
scripts/install/update.js, skills/ship-a-branch, skills/orchestrate (batch.md, modes.md), agents/pr-shipper.md, README.
**Old tests:** those that set the git key: test/merge/away-merge.test.js, test/merge/merge-train-lock.test.js,
test/journeys/github-merge-train-frame.test.js, test/journeys/workflow-map.test.js, test/merge-train.test.js,
test/unit/work-profiles.test.js, test/attended-away-rules.test.js.
**Lanes:** the new test joins lane `merge`. **Build items:** 3. **In flight:** none found.
**Reuse:** the switch table (#749), `riskyHit` (scripts/story/route.js).

## Alternatives and non-goals
A config key: rejected, it would need a PR and apply to every clone. A night work mode as the mark: rejected by the
owner. A background merger: rejected, the session merges. Non-goal: GitHub's own auto-merge.

## Design probe
Uncovered: a PR with no story has no route and waits; a session that skips `--auto` is held by instruction only.
General form: a per-clone owner choice is a switch row; one function answers "may this PR merge itself now".
Wins: one place to turn it on, for a day or a night.
Cost: a time value in the switch table.
Changeability: that one function.

## Rollout
Next trickster version; no migration, update prints the line of Behaviour 6.

## Contract
`trickster switch autoMerge on|off`, `trickster switch nightRun <HH:MM|off>`, `trickster merge <pr> --auto`.

## Test plan
Journey auto-merge-switch (`test/journeys/auto-merge-switch.test.js`): off merges nothing; on merges a normal PR; a
risky one refused by day, merged in a night run; the mark lapses; red or unapproved never merges; a plain merge is as
today; a subagent cannot set a switch.

## Critique
- taken: the night mark is an owner-only switch with an end time; the work mode stays Normal (owner 17-12).
- taken: `merge <pr> --auto` checks switch, risky rule and approved fact.
- taken: by day risky waits by instruction only, no new refusal on a plain merge (owner 17-12).
- taken: `next` reports by route only.
- taken: no migration; update prints the switch command; all readers of the key go.
- taken: the missing Touches rows are added.
- taken: the test is auto-merge-switch.test.js.
- taken: a Threat model line.
Owner: agreed 17-12, values 9387cf51, main c1385babd

## Status
Draft, critic folded in. Tests first: the branch's "Tests first: auto-merge switch (#978, failing)" commit.
Build items: (1) the two switches and the update line, (2) `--auto` for merge and train, (3) readers and texts.

> Note (#1072, docs/specs/night-run.md): a night is a kind of Away with a longer timer (knob until, 12:00) and a weekly cap; the start asks "auto merge on?"; the typed autoMerge and nightRun words pass in Away; this spec's older text on night, 08:00 and holding every switch in Away is replaced by that spec.
