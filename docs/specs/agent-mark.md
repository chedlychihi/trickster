<!-- template: spec v4 -->
# No user blocked by the workflow itself (#756 parts 1 and 2)

Goal: a ready change and an owner command go through without hand repairs, retyped phrases or repeated merge runs.

## Problem
19-12 night: PR 526 took 5 merge runs, PR 529 (a 5-line test fix) 6 refusals and two owner hand repairs; `story sweep
apply` and a switch were refused for the main conversation while agents ran. Causes: owner verbs are matched by text
only for a few commands and `switch`/`profile` use an endless agent window; `merge` refuses on a held lock and when
behind main; the tests-first gate wants a `Tests first:` commit even when only tests change; `merge --auto` says
"PR head moved during the wait" when it did not; nothing names a stale verdict until merge refuses it.

## Threat model
A sloppy agent, not an attacker (trust model 05-12). The Allow tap stays the owner's proof; the call log tells who
called. No gate is removed: each change keeps its refusal for the real case. Bug classes tested: an agent's owner verb
in the window, a `$var` command, a held lock, a branch behind main with an overlapping file, a code change with no
tests-first commit, a real head move during `--auto`.

## Behaviour
1. Owner verbs (`switch`, `profile`, `work`, `set`, `story sweep apply`, `story fact --force`, `traps flush`) are
   logged by fact-guard with their text; `callerAgent` uses the 30 s window for all of them (the endless window goes).
2. An owner verb whose text holds `$` or `$env:` is refused before the window rule: `run it with the literal value`.
3. `trickster merge <pr>` on a held merge lock queues the PR and returns: `queued behind PR <n>`; the running merge
   takes the queue in order after its own PR.
4. A PR behind main on a branch trickster made: merge brings main in itself when the merge is clean, pushes, waits for
   CI; approvals carry by the existing rule (main's files do not overlap the PR's own); a conflict stops:
   `behind main with a conflict in <files>: the pr-shipper resolves it`.
5. The tests-first gate passes a branch whose changed files are all test files or docs (no hand fact).
6. `merge --auto` reads the PR head again after its wait; it refuses only when the sha changed.
7. `trickster next` names every stale verdict: `<role> approved at <sha>, head <sha>: re-review`.

## Use cases
- The main conversation runs `story sweep apply` while three agents work: applies → Spec value 1
- An agent runs `trickster switch autoMerge on`: refused, named → Spec value 1
- `trickster profile quick` with `$p` in it: refused with the literal-value line → Spec value 2
- Two PRs approved at once: the second merge queues, both merge → Spec value 3
- PR behind main, clean: merged with no re-ship by an agent → Spec value 4
- A test-only fix: merges with no hand fact → Spec value 5
- `--auto` after a CI wait, head unchanged: merges → Spec value 6
- A fix round moved the head: `next` names the stale security verdict → Spec value 7

## User journeys
First and daily:
- an approved PR merges in one `trickster merge` run, queued or behind main. → test: merge-pipeline
Failure and recovery:
- a conflict or a real head move stops with a line naming what to do. → test: merge-pipeline
Another person or machine:
- the queue and the log live in the clone's state folder; nothing shared. → test: owner-verbs
Leaving and off:
- no switch: these replace refusals; the gates' config keys stay as they are. → test: owner-verbs

## Spec values
1. Owner verbs logged, 30 s window. 2. `$` in an owner verb refused with a line. 3. Held lock queues. 4. Behind main
merged in when clean. 5. Tests-or-docs branch passes tests-first. 6. `--auto` refuses only a real sha change.
7. `next` names stale verdicts.

## Parts
| Part | One concern | Build items |
|---|---|---|
| 1 | Owner commands while agents run | 2 |
| 2 | Merge runs through | 3 |
| 3 | Gates name the real case | 2 |

## Touches
**Files and callers:** `scripts/hooks/fact-guard.js`, `scripts/story/call-log.js` (part 1); `scripts/ship/merge.js`
and its lock, `scripts/checks/feature-tests.js` (tests-first), the `trickster next` command (part 2).
**Old tests:** story-facts-by-tool, switch, profile, merge, merge-train, feature-tests. **Lanes:** a guard: risky.
**Reuse:** the approval carry rule, the existing merge lock, `storyText`.

## Alternatives and non-goals
A hook mark on agent calls (TRICKSTER_AGENT via updatedInput): dropped, a rewrite broke allow rules on 29-11. Chat
phrases per command: rejected, the owner retypes. Non-goals: the wider #756 audit of every refusal (later parts).

## Critique
- 1 taken: the agent-mark rewrite is dropped for the 29-11 finding; the log stays.
- 2 taken: no dormant agent branches are woken; nothing sets TRICKSTER_AGENT.
- 3 taken: callers keep `callerAgent`; only the logged verbs and the window change.
- 4 taken: no fallback needed; the log already works on every Claude Code.
- 5 declined: no mark to guard.
- 6 declined: no mark in shell text.
- 7 taken: Monitor calls are logged by fact-guard as today.
- 8 taken: every refusal line says how to go on.
Idea 1: owner verbs logged, the endless window goes → Spec value 1
Idea 2: the pipeline round, values 3 to 7 → Spec value 3
Idea 3: the owner answers of 19-12 02:45 → Spec value 1
Owner: agreed 19-12, values e657ea7e, main d7a087ff6

## Design probe
Uncovered: an owner verb reached through a script file (refused by fact-guard's runner rule today).
General form: one log of caller texts; one merge that brings a ready PR in.
Wins: no hand facts, no repeated merge runs, no retyped phrases.
Cost: two small parts on existing code.
Changeability: a new owner verb joins one list.

## Rollout
Next trickster version; no config or state format change.

## Contract
Lines `queued behind PR <n>`, `run it with the literal value`, `<role> approved at <sha>, head <sha>: re-review`.

## Test plan
Journey owner-verbs (`test/journeys/owner-verbs.test.js`): values 1-2 with fake hook payloads and a temp state folder
(spaces, non-ASCII).
Journey merge-pipeline (`test/journeys/merge-pipeline.test.js`): values 3-7 with the fake gh and
a temp origin.

## Status
19-12: owner Q&A done (lock queues; merge brings main in; tests or docs pass tests-first; --auto re-reads; next names
stale verdicts; owner verbs logged). Next: tests first.

19-12: tests first: 31cb1371
