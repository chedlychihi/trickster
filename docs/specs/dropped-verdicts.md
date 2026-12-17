<!-- template: spec v3 -->
# Dropped reviewer verdicts (#854)

Goal: a reviewer's stop that ends with no recorded verdict says so at once, as a story finding, instead of leaving the
merge gate to refuse later with "run the security-reviewer". Evidence 09-12, story #837 (PR 374): two resumed reviewers
reported `verdict: APPROVED sha=333416e4...` (the PR head) at 15:57 UTC; the run log parsed the verdict (outcome
APPROVED), the facts hold `agent-resumed` and `agent-stopped` for both, and no verdict fact, report or finding. A fresh
reviewer at the same head recorded fine. A story at Waiting merge judges a verdict against the PR head read live from
GitHub (`gh pr view`, #410); when that read fails an APPROVED returns no fact, and the only trace is one stderr line
no one reads. A stop with an empty report and no verdict line writes a CHANGES fact but nothing on the story log.
Resuming is not the cause: a resumed agent is matched to its story by its id (`storyOfAgent`) and its stop is
handled like any other.

## Spec values

1. A reviewer role's stop that leaves no verdict from its own line writes one finding on the story:
   `verdict line not recorded: <why>`, where why is one of: `no valid verdict line` (none, or not the last lines),
   `GitHub could not be read for PR #<n>: no approval recorded, report again when gh answers` (gh down at Waiting merge).
   A refusal that already wrote its finding (wrong sha, lens, class, short sha, empty CHANGES) writes no second one.
2. No safety gate changes: a verdict counts only at the head sha it names, which equals the head of the branch (the
   PR head live at Waiting merge); gh down still approves nothing; a non-reviewer's verdict line is never a verdict.
3. The harness neutralising a report ("instruction-shaped pattern", e.g. a quoted settings path, #813) happens before
   the hook sees the text and is outside trickster; the hook reports the missing line (value 1).

## Touches

`scripts/hooks/agent-gates.js` (`verdictOf`, `judge`). Tests: `test/journeys/dropped-verdicts.test.js` (new lane
file entry in `trickster.config.json`), existing `hook-timeouts-late.test.js` C5 and R1 stay as they are.

## Alternatives and non-goals

- Approve at the local head when gh is down: breaks "the sha is the PR head live" (#410); not done.
- Retry gh inside the hook: more wait in a stop hook (8 s bound, B2); not done.
- Recovering the lost text from the harness: not in trickster's hands.

## Design probe

Uncovered: any later reviewer stop path that returns without a fact or log line.
General form: every reviewer stop ends with a verdict fact or a finding saying why not.
Wins: the main conversation sees a dropped verdict at once; no wasted merge round.
Cost: one finding line per dropped verdict.
Changeability: one place (`judge`), no new key.

## Rollout

No config or state format change.

## Contract

A reviewer stop leaves a valid verdict fact, a fail-closed CHANGES fact with a finding, or a finding for the dropped
verdict. Threat model: a sloppy agent. Bug classes: a verdict recorded at a stale sha; a non-reviewer's verdict;
a second finding for a refusal already reported.

## Test plan

Fake `gh` and the real stop hook: (1) gh down at Waiting merge, APPROVED at the PR head: no approved fact and a
finding `verdict line not recorded` naming GitHub; (2) a reviewer stop with an empty report: the CHANGES fact and a
finding `verdict line not recorded: no valid verdict line`; (3) a resumed reviewer (start event, stop, then
`SubagentStart` and stop with the same agent id) records both verdicts and no such finding; (4) a refused verdict (wrong sha)
writes exactly one finding.

## Status

Spec written 09-12 with the fix. Tests first: see the branch's first commit.
