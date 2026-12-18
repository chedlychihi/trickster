<!-- template: spec v4 -->
# An agent's fact lines are never lost (#984)

Goal: a fact line an agent reports is recorded on its story, even when its start was not.

## Root cause
On 16-12 the `agents-status` hook on an `Agent` start timed out (47.5 s of its 60 s; #980's test-writer, and again on a
later start). A timed-out hook lets the agent run: no list entry, no `agent-started` fact. At its stop,
`scripts/hooks/agents-status.js` finds no story and returns (`if (!id) return 0`), so its `fact:` lines are dropped
without a word. The ship gate then refuses and the fact is forced by hand. Why the hook takes over 40 s is not proven.
`#979` is a second, separate case: a `ci-fixer` may not write `tests-written` (decided: a red CI run is the proof).

## Behaviour
1. An agent with no recorded start gets its story, branch and lens from its own brief, on resume (before its first
   `trickster verdict`) and at its stop. The brief is read before any guess by role, with the start's own rule
   (`storyIn`: one open leaf story, never a guess among several). The brief is the first user entry of the agent's
   transcript, read only from a trusted transcript path.
2. Before a fact is recorded that way, the start's gates run again (`gateRefusal`, `atStart`). A start the gates would
   have refused records nothing.
3. A report with fact lines that are not recorded (no story, or refused): the main conversation is told each line and,
   for a line that parses, the repair command (`--force "<reason>"`, its own decision). Never silent. A `SubagentStop`'s
   added context reaches the subagent, so the stop queues the lines in the state folder and the next `PostToolUse` of
   that session's main conversation hands them out, once.
4. The start hook logs how long each of its steps took when it runs over 20 s, to prove why it times out.

Threat model: a sloppy agent or a slow machine. A brief cannot widen a gate: rule 2 applies.

## Use cases
- A start hook times out under load and the test-writer reports its tests. → Spec value 2
- A brief names two stories. → Spec value 1

## User journeys
First and daily:
- a test-writer reports `fact: tests-written`; the fact is on the story and ship passes. → test: facts-kept
Failure and recovery:
- the start hook is killed; the stop records the fact from the brief. → test: facts-kept
Another person or machine:
- a slow machine times out more often; the same recovery applies. → test: facts-kept
Leaving and off:
- with agent hooks off, nothing is recorded, as today. → test: facts-kept

## Spec values
1. A report with fact lines that are not recorded: the main conversation is told.
2. An agent with no recorded start gets its story from its own brief, under the start's gates.

## Touches
scripts/hooks/agents-status.js, scripts/hooks/agents-status-lib.js, a new file under scripts/hooks/ (agents-status.js
is at the 260-line limit), test/

## Alternatives and non-goals
Writing the list entry before the gates: rejected, it would pass the in-flight cap and the tests-first chain.
Raising the hook time limit alone: a slower machine loses facts again. Non-goal: `ci-fixer` writing `tests-written`.

## Design probe
Uncovered: an unreadable transcript; then the told message speaks.
General form: any agent that loses its start recovers from its brief.
Wins: no forced facts, no silent loss.
Cost: one transcript read and a gate run, only when the start was lost.
Changeability: the story pick stays in `storyIn`.

## Rollout
Next trickster version; no config or state change.

## Contract
No new command or file.

## Test plan
Journey facts-kept (`test/journeys/facts-kept.test.js`): a fake stop with no recorded start takes the story from the transcript and records the fact.
Rule tests: another open story of the same role is not guessed; a gated start records nothing and is told; two ids in a brief are told.

## Critique
- 1 taken: the brief is read before the role guess.
- 2 taken: no early `agent-started`.
- 3 taken: branch and lens are recovered on resume.
- 4 taken: the start's gates run again; threat model line added.
- 5 taken: the told channel and text.
- 6 taken: the brief is the first user entry of a trusted transcript.
- 7 taken: a new file for the line limit; Touches lists it.
Owner: agreed 17-12, values 27627d0f, main 77966d4c8

## Status
built: the fix is on fix/a-984-agent-facts; next: review.
