<!-- template: spec v3 -->
# A stop without a verdict line is not final (#876)

Goal: a reviewer that stops while waiting on background work no longer costs a fix round. Evidence 06-12 to 10-12: several
reviewers stopped with "waiting on background work"; the agent-stop hook wrote a CHANGES fact "no valid verdict line" each
time and the stops counted toward `review.fixRounds`. Also 10-12, story #883: a security-reviewer handed back through
`SubagentHandback` a report ending `verdict: APPROVED sha=9f00ffb84987ace80b0a1dd673ef227840a7b03d`; the hook wrote
`agent-stopped` and no verdict fact, so `trickster merge` refused.

## Problem

`scripts/hooks/agent-gates.js` (`verdictOf`, `judge`) treats every SubagentStop of a reviewer as its final report: no valid
verdict line becomes a CHANGES fact on the head (`WHY`), and `rounds()` counts it. A stop is not always final.

Where the hook reads the report (`scripts/hooks/agents-status.js`): the PostToolUse of `SubagentHandback` keeps the
hand-back's trailing fact/verdict block on the agent's entry (`mine.lines`, at most 8 lines, `tool()`); the stop parses
`mine.lines` when present, else `last_assistant_message` (`stopped()`, line ~205). So a hand-back's verdict is read only
when that PostToolUse matched the agent's entry; a stop whose last message is only an acknowledgement and whose entry
lost the lines has no verdict to read. For a story at Waiting merge an APPROVED with gh down returns no fact by design
(#854), leaving a finding.

## Decision (owner, 10-12)

1. A reviewer stop with no verdict line at all (none among the trailing lines, none malformed, none stray) is "no verdict
   yet": no verdict fact, no CHANGES, no round counted, no finding. It writes one story log note `no verdict yet: <role>
   stopped without a verdict line`.
2. The next stop, or the hand-back text, carries the verdict; it is judged as today and counts as one round.
3. A reviewer that ends for good without a verdict shows under Needs you: the second stop of the same role on the story
   with no verdict line at all, and no verdict fact of that role in between, writes a `question` step `No verdict: #<id>
   <role> stopped twice without a verdict line` (the same step kind as the round-cap question, so it lists in `needs`).
4. Unchanged: a malformed verdict line, a wrong or short sha, a wrong lens, a repeated class, an empty CHANGES, a stop on
   a branch that does not resolve: still the fail-closed CHANGES fact and a round. Gh down at Waiting merge: still no
   approval and one finding. A non-reviewer's stop: unchanged.
5. The hand-back's verdict is read from the hand-back text first: a PostToolUse `SubagentHandback` message ending in the
   verdict line is recorded at the stop even when the stop's last message is only an acknowledgement.

## Spec values

- No verdict line at all: no verdict fact, no round, one `no verdict yet` note.
- Second such stop of the same role (no verdict fact of the role between): one `question` step `No verdict: #<id> <role> ...`.
- Malformed line, wrong or short sha, wrong lens, repeated class, empty CHANGES, unresolved branch: still CHANGES and a round.
- Gh down at Waiting merge: no approval, one finding. A non-reviewer's stop: unchanged. No new key.

## Touches

`scripts/hooks/agent-gates.js`, `scripts/hooks/agents-status.js`, `scripts/story/round-cap.js`; tests named in the Test plan.

## Alternatives and non-goals

Reading a verdict from anywhere but the report's last lines: refused. A new config key for the second-stop count: not needed.

## Reuse

Extends `agent-gates.js` `verdictOf`/`judge` and the story store's `question` step (`scripts/story/round-cap.js` `ask`) and
the `logReport` note; no new file. Tests extend `dropped-verdicts.test.js` and the `rounding`/`gating` helpers. new: none exists
(searched: "no verdict", `WHY`, `question` steps, `logReport`). If test 6 or 7 passes today, the hand-back read is already
right and the reported #883 loss came from the gh-down path or a lost `mine.lines`; the builder finds which with the
fake-gh and entry cases and fixes that root.

## Design probe

Uncovered: a reviewer that never stops again (killed): no second stop, no question; the merge gate still refuses and names
the reviewer to run.
General form: every reviewer stop ends with a verdict fact, a fail-closed CHANGES fact, or a visible no-verdict state.
Changeability: one place (`judge`), no new key.
Wins: one visible state per stop; no waiting reviewer costs a round.
Cost: a reviewer that never answers shows only at its second stop.

## Rollout

No config or state format change.


## Contract

`judge` (agent-gates.js): a reviewer stop with no verdict line makes no verdict fact; `RC.askNoVerdict` (round-cap.js) adds the question once per role while one is open.

## Test plan

In `test/journeys/dropped-verdicts.test.js` (extended; rewrites in `guardrails-rounds.test.js` and
`guardrails-counting.test.js`), real stop hook, fake gh:
1. An empty-report stop: no verdict fact, one `no verdict yet` note, no finding, no question.
2. Two rounds, a fix, two stops with no verdict line: still two verdict facts, no question; then a CHANGES verdict is the
   third round and asks.
3. A no-verdict stop, then a valid APPROVED: one APPROVED fact, no CHANGES.
4. The same role stopping twice with no verdict line: one `No verdict` question step in `needs`.
5. A malformed verdict line: still one CHANGES fact, no note.
6. A hand-back with 12 lines before the verdict, then a stop with last message "Report handed back.": the APPROVED is recorded.
7. A last message shaped like a hand-back (opening line, blank lines around the verdict line): the verdict is recorded.
Rewritten old tests (their rule changed, same behaviours checked): the "no verdict line" row of `failsClosed` and the bare
APPROVED test in `guardrails-rounds.test.js` (now: no fact), the empty-report test in `dropped-verdicts.test.js`, the
ux/isolation row in `guardrails-counting.test.js` (now a malformed line). Every other old test stays.

## Status

Spec written 10-12. Built 10-12: a reviewer stop with no verdict line is a "no verdict yet" note (a role's second one a "No verdict" question); a hand-back keeps its last 8 lines (it kept the first 8); the verdict write waits up to 40 s for the story store (a 10 s timeout lost the #883 verdict silently, most likely cause).
