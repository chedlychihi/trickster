<!-- template: spec v4 -->
# A fact line is checked against its own branch, and a refusal says why (#997)

Goal: a builder's or test-writer's `fact:` line is recorded when it is true, and when it is not, the agent reads why in
its own hand-back, not the main conversation afterwards.

## Root cause
Seen 17-12 night: `built: commit 5ca2ee293 is not the branch head` was refused 7 times for #981 (its report line named
`feature/a-981-plan-computed`), then 4708f31af 5 times on another story (causes 1797470577066 to 1797475220881);
builders then sent no `built` line; #966's test-writer fact was never recorded so `trickster:builder` start gave "#966
has no tests-written fact" (1797479367820, 391954, 532764). In code (`scripts/hooks/built-gate.js` `proofOf`,
`agents-status.js`, `agents-status-lib.js`):
1. Likely: `proofOf` ignores the `branch=` of the fact line. It judges the story's `link.branch` (`headOf(link.branch)`,
   the check row `row.branch === link.branch`). A link on another branch (a spec branch, docs/night-specs) makes every
   right commit "not the branch head". #981's `link.branch` is not in the kept logs: "likely" until the Part A test.
2. The hand-back (PreToolUse `SubagentHandback`) checks only `built`. `tests-written` is judged only at the stop, which
   exits 0: a refusal is a finding plus a queue line for the main conversation; the agent is gone.
3. `testsProblem` has one text for five causes (branch unreadable, commit not the first non-merge commit, first commit
   not `Tests first:`, failing=0; the risky route is `authorProblem`). `catch { certified = false }` swallows the cause.
   Which one hit #966 is not provable from the logs (no refusal text kept).
4. A test-writer's `tests-written` is never run through `testsProblem` (`role === "builder"` only): the roles disagree.
5. Recovery is `story fact --force`: refused for a subagent, blocked by the auto-mode classifier in chat (#875).

## Behaviour
1. One validator `factProblem(ctx, id, role, fact)` (new `scripts/story/fact-check.js`) judges `tests-written` and
   `built` for both roles against the line's `branch=`: `refs/heads/<branch>` resolves from any checkout (refs are
   shared); `git worktree list` only names where an unpushed branch lives. `link.branch` is the fallback when the line
   names none. A line naming another branch than the brief's or the built fact's is refused with both names (the check
   `review-gate.js:35` `atStart` makes, reused).
2. It keeps what `proofOf` does today per value of `builderCheckOf` (related, none, new, touched, all), the tiny-route
   skip, light (no After picture), the no-link case that passes, and the Codex collect path. It returns one cause:
   `branch <b> not found`, `commit <c> is not the first commit (<f>) of <b>`, `first commit "<s>" is not Tests first:`,
   `failing=0`, `commit <c> is not the head <h> of <b>` (built), `no green check at <c>`, `risky route`.
3. The hand-back runs the validator for every fact line and refuses (exit 2) with the causes and the line to send. The
   stop runs the same function and only records. A stop refusal still queues for the main conversation, same text.
4. A test-writer's line is checked like a builder's.
5. `trickster story refact <id>` (main conversation only; `caller()` refuses a subagent; `TRICKSTER_AGENT` is read as
   `story fact` reads it, and a subagent with it unset is stopped by the hook text layer `fact-guard.js`) re-reads the
   evidence and records what passes `factProblem`. Evidence: the stop writes the report's last 8 lines (valid or
   refused, with the story id and agent id) to `<state>/report-lines.jsonl` under `.git/trickster`; kept 14 days, then
   pruned by the next stop. It takes `tests-written`; it refuses `built` when the branch head moved since the report. It
   uses its own write path (not `story fact`'s `--force`), `via: "refact"` set by code, never from `--data`, no
   `--data`; the story is the report's own id, never an argument; an agent cannot re-record its own line (agentId
   differs from the caller).
6. At most 2 hand-back refusals per agent; the third goes through, recorded as a finding with a queue line. Causes
   the agent cannot fix (`risky route`, `branch not found` after a force-push, a missing git) are not refused at the
   hand-back: they pass with the finding at once.
7. The last refusal cause per story is written to its log by `story log` (a note), so a builder start refused for "no
   tests-written fact" shows whether none was reported or one was refused. The text lives in a new file (`cards.js`
   is at its 260-line cap).

## Use cases
- Builder reports `built branch=feature/x commit=<sha>`; the story link is another branch. -> Spec value 1
- Test-writer's commit is the branch's 2nd commit; the hand-back names it and the agent corrects. -> Spec value 3
- The agent is gone; the main conversation runs `story refact 966`. -> Spec value 5
- A third refusal for a cause the agent cannot fix. -> Spec value 6

## User journeys
First and daily:
- the test-writer ends with its line; the hand-back passes; the stop records `tests-written`. -> test: fact-recording
Failure and recovery:
- the commit is not the first; refused with the cause, corrected, recorded. -> test: fact-recording
- no hand-back happened; `story refact <id>` records the valid line from the evidence file. -> test: fact-recording
Another person or machine:
- a builder in its worktree on another branch than the orchestrator's checkout. -> test: fact-recording
Leaving and off:
- a subagent calls `story refact` with `TRICKSTER_AGENT` unset: refused; no evidence: says so. -> test: fact-recording

## Spec values
1. `built`/`tests-written` are judged against the line's branch (Part A).
2. Every refusal states its one cause; each builderCheck profile keeps its result (Part A).
3. The hand-back refuses a bad `tests-written` line for both roles (Part B).
4. A test-writer's line is checked like a builder's (Part A).
5. `story refact` records only evidence lines that pass the validator (Part B).
6. Hand-back refusals are capped at 2 per agent (Part B).
7. The last refusal cause reaches the story log and the builder-start text (Part B).

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Validator checks the line's branch and names each cause | 3 |
| B | Hand-back refusal, evidence file and story refact | 4 |

## Touches
Part A: scripts/hooks/built-gate.js, scripts/hooks/agents-status-lib.js, a new scripts/story/fact-check.js.
Part B: scripts/hooks/agents-status.js (a thin call, 230 lines), a new scripts/hooks/fact-refusals.js,
scripts/hooks/agents-status-recover.js (`tell` text), scripts/hooks/fact-guard.js (text-layer rule), scripts/story/cli.js
(a thin call, 256 lines), scripts/story/call-log.js (`storyText`), a new scripts/story/refact.js, docs/ (COMMANDS entry
for `story refact`), test/ (new tests in their lane files and the lane command).

**Reuse:** `parseReport`, `branchCommits`/`testsFirst`, `headOf`, `atStart`, `entry.lines`, `caller()`.

## Alternatives and non-goals
`--force` allowed in chat: rejected (classifier, no check). `refact --data`: rejected, the `--force` hole again.
Non-goal: reviewers' `verdict:` lines, `critiqued`.
Threat model: a sloppy agent, not an attacker. Forged fact via refact or `--data` (no `--data`, evidence file only,
re-validated), stale input (head moved: `built` refused), the queue rename race (`deliver` rename is single-taker; refact
never reads the queue), a replayed old report line (the line's commit is re-checked; each evidence line records once).

## Design probe
Uncovered: a line for a merged branch; a force-pushed branch (the cause says the commit is gone).
General form: a fact is validated where its author can still fix it; recovery re-reads evidence, never accepts input.
Wins: no re-delivery rounds; one text for stop, hand-back and queue.
Cost: one git read per fact line at hand-back.
Changeability: the causes live in one function.

## Rollout
Next trickster version; no config or state migration (`via: refact` is a new value of an existing field; the evidence
file is new and optional).

## Contract
New verb `trickster story refact <id>`; the hand-back refusal text; no config key.

## Test plan
Journey fact-recording (`test/journeys/fact-recording.test.js`): fake hook inputs, a temp repo with a worktree.
Rule tests: each cause; the story link on another branch; one test per builderCheck profile, tiny, light, no link and the
Codex collect path; refusal cap; refact for a subagent (refused, TRICKSTER_AGENT unset), a valid line, a moved `built`,
an own-agent line; the log note. New tests go in their lane files and the lane command.

## Critique
- 1 taken: the evidence refact reads is `<state>/report-lines.jsonl`, last 8 lines per stop, kept 14 days.
- 2 taken: Touches lists `call-log.js`, `fact-guard.js` and `cli.js`; refact calls `caller()`; a subagent test.
- 3 taken: own write path, `via` set by code, no `--data`, story from the report, `built` refused when moved.
- 4 taken: every builderCheck value, tiny, light, no link and Codex collect are kept, one test each.
- 5 taken: claim 1 is marked likely; the brief-branch check is reused when the line differs.
- 6 taken: refusals capped at 2 per agent; unfixable causes pass with a finding.
- 7 taken: the cause goes to the log by `story log`; the text sits in a new file.
- 8 taken: new files for verb and handler, COMMANDS entry, a threat-model line, tests in lane files.
Owner: recommended answers, unattended 17-12, values 9df11d31, main f3365794e

## Status
Critic taken, decisions as recommended, 17-12. Parts A (3 items) and B (4 items). Part A merged. Part B built (#1001): refusal cap, evidence file, `story refact`, guards.
