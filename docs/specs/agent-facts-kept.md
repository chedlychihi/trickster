<!-- template: spec v4 -->
# An agent's fact lines are never lost (#984)

Goal: a fact line an agent reports is recorded on its story, even when its start was not.

## Root cause
On 16-12 the `agents-status` hook on an `Agent` start timed out (47.5 s of its 60 s; #980's test-writer, and again on a
later start). A timed-out hook lets the agent run: no list entry, no `agent-started` fact. At its stop,
`scripts/hooks/agents-status.js` finds no story and returns (`if (!id) return 0`), so its `fact:` lines are dropped
without a word. The ship gate then refuses and the fact is forced by hand.
`#979` is a second, separate case: a `ci-fixer` may not write `tests-written` (decided: a red CI run is the proof).

## Behaviour
1. At the stop, or a hand-back, with no story from the list entry or the facts, the hook takes the story from the
   agent's own brief, with the same rule the start uses (`storyIn`: one open leaf story, never a guess among several).
2. The facts are then recorded as usual. The brief comes from the agent's transcript, which the stop input names.
3. A report with fact lines and still no story: the main conversation is told which lines were not recorded and the
   command that records them. Never silent.
4. Gates do not change: a late story pick records facts only; it never passes a start the gate would have refused,
   and author rules (`authorProblem`) still apply.
5. Improve: the start hook writes the list entry and `agent-started` before any slow gate read, so a timeout cannot
   lose them.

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
1. A report with fact lines and no story found: the main conversation is told.
2. The story of an agent with no recorded start comes from its own brief.

## Touches
scripts/hooks/agents-status.js, scripts/hooks/agents-status-lib.js, test/

## Alternatives and non-goals
Raising the hook time limit alone: a slower machine loses facts again. Non-goal: `ci-fixer` writing `tests-written`.

## Design probe
Uncovered: an unreadable transcript; then the told message speaks.
General form: any hook that loses its start recovers at its end.
Wins: no forced facts, no silent loss.
Cost: one transcript read, only when no story was found.
Changeability: the story pick stays in `storyIn`.

## Rollout
Next trickster version; no config or state change.

## Contract
No new command or file.

## Test plan
Journey facts-kept (`test/journeys/facts-kept.test.js`): a fake stop with no recorded start takes the story from the transcript and records the fact.
Rule tests: behaviour 1, 3 and 4 in a temp project.

## Status
Draft. Next: critic, then Q&A.
