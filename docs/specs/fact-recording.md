<!-- template: spec v4 -->
# A fact line is checked against its own branch, and a refusal says why (#997)

Goal: a builder's or test-writer's `fact:` line is recorded when it is true, and when it is not, the agent reads why in
its own hand-back, not the main conversation afterwards.

## Root cause
Seen 17-12 night: `built: commit 5ca2ee293 is not the branch head` was refused 7 times for #981, then 4708f31af 5 times
(causes 1797470577066 to 1797475220881); builders then sent no `built` line; #966's test-writer fact was never recorded
(two re-deliveries) so `trickster:builder` start gave "#966 has no tests-written fact" (1797479367820, 391954, 532764).
In code (`scripts/hooks/built-gate.js` `proofOf`, `scripts/hooks/agents-status.js`, `agents-status-lib.js`):
1. `proofOf` ignores the `branch=` of the fact line. It judges the story's `link.branch` (`headOf(ctx, link.branch)`,
   the check row `row.branch === link.branch`). A story whose link is another branch (an orchestrator's
   `docs/night-specs`, a spec branch) makes every right commit "not the branch head". The line's branch is never read.
2. Only the stop and the hand-back for role `builder` and fact `built` are checked at the hand-back
   (`handBack` -> `built-gate.refusal`). A `tests-written` line is judged only at the stop (`testsProblem`), where the
   hook exits 0 and a refusal is a finding plus a queue line for the main conversation. The agent has already left.
3. `testsProblem` has one text for five causes (the branch is unreadable, the commit is not the branch's first
   non-merge commit, the first commit is not a `Tests first:` one, `failing` is 0, the story is on the risky route:
   `authorProblem`). The cause is swallowed by `catch { certified = false }`. Which of them hit #966 is not provable
   from the logs (no refusal text was kept); the fix names the cause for each, so the next case is.
4. A test-writer's `tests-written` is not run through `testsProblem` at all (`role === "builder"` only): never checked
   against the branch, yet recorded. A builder's is. The two roles disagree on one line.
5. The recovery is `story fact --force`, refused for a subagent and blocked by the auto-mode classifier in the main
   conversation (#875 filed this: "needs story fact --force").

## Behaviour
1. One validator `factProblem(ctx, id, role, fact)` (new, `scripts/story/fact-check.js`) judges `tests-written` and
   `built` for both roles, against the line's `branch=` (a worktree is its checkout: refs are shared, so
   `refs/heads/<branch>` resolves from any checkout; `git worktree list` is read only to name where an unpushed branch
   lives). The story's `link.branch` is a fallback only when the line names none and a line naming another branch than
   `link.branch` or the brief's branch is refused with both names.
2. The validator returns a cause, never a bare boolean: `branch <b> not found`, `commit <c> is not the first commit
   (<f>) of <b>`, `first commit "<subject>" is not a Tests first: commit`, `failing=0`, `commit <c> is not the head <h>
   of <b>` (built only), `no green check at <c>`, `risky route: the test-writer records it`.
3. The hand-back (PreToolUse `SubagentHandback`) runs the validator for every fact line in the report and refuses
   (exit 2) with those causes and the corrected line to send. The agent fixes the line and hands back again. The stop
   runs the same validator (one rule, one text) and only records.
4. A refusal at the stop (agent gone) still queues the lines for the main conversation, now with the same cause text.
5. `trickster story refact <id> [--agent <name>]` (new verb, main conversation only; `TRICKSTER_AGENT` set: refused):
   reads the story's last report from the log (the stored `lines`), re-parses the fact lines, runs the validator, and
   records each valid one (`via: refact`, no `--force`, the fact's own `by`). An invalid one is listed with its cause and
   records nothing. It never accepts a value from its arguments: only a report line the hook already read. The queued
   text names it instead of the `--force` command.
6. The `--force` path stays for what a report never held (owner's call); no gate is widened: the validator is strictly
   the stop's check, only reachable by a verified re-read.
7. A story with no tests-written fact at a builder start: the refusal text adds the last refusal cause for that story
   (the story's log keeps it), so "has no tests-written fact" says whether none was reported or one was refused.

## Use cases
- Builder reports `built branch=feature/x commit=<sha>`; the story link is `docs/night-specs` -> recorded. -> Spec value 1
- Test-writer commit is the 2nd commit of the branch -> hand-back refused naming it. -> Spec value 3
- Report lines were queued, main conversation runs `story refact 966`. -> Spec value 5

## User journeys
First and daily:
- test-writer ends with its line; the hand-back passes, the stop records `tests-written`. -> test: fact-recording
Failure and recovery:
- the commit is not the first; the hand-back is refused with the cause, the agent corrects, hands back, recorded. -> test: fact-recording
- the agent was gone (no hand-back); `story refact <id>` records the valid line from the log. -> test: fact-recording
Another person or machine:
- a builder in its own worktree on another branch than the orchestrator's checkout; the fact checks `branch=`. -> test: fact-recording
Leaving and off:
- a subagent calls `story refact`: refused; no report lines: it says so and records nothing. -> test: fact-recording

## Spec values
1. `built`/`tests-written` are judged against the line's branch, not the story link or the orchestrator's checkout.
2. Every refusal states its one cause.
3. The hand-back refuses a bad `tests-written` line like a bad `built` one, for both roles.
4. A test-writer's line is checked like a builder's.
5. `story refact` records only report lines that pass the validator; main conversation only.

## Touches
scripts/hooks/built-gate.js, scripts/hooks/agents-status.js, scripts/hooks/agents-status-lib.js (`testsProblem`),
scripts/hooks/agents-status-recover.js (`tell` text), scripts/story/cards.js (refusal text), scripts/story/cli.js,
a new scripts/story/fact-check.js and scripts/story/refact.js, scripts/story/facts.js (`WRITERS`, `via`), docs/, test/.

**Reuse:** `parseReport`, `branchCommits`/`testsFirst` (feature-tests.js), `headOf`, `entry.lines`, `story fact` plumbing.

## Alternatives and non-goals
`--force` allowed in chat: rejected (classifier; no check). A refact taking `--data`: rejected, same hole as `--force`.
Non-goal: reviewers' `verdict:` lines, `critiqued`.

## Design probe
Uncovered: a line for a branch already merged; a force-pushed branch (commit gone: the cause says so).
General form: a fact is validated where its author can still fix it; recovery re-reads evidence, never accepts input.
Wins: no re-delivery rounds; one text for stop, hand-back and queue.
Cost: one git read per fact line at hand-back.
Changeability: causes live in one function.

## Rollout
Next trickster version; no config or state migration (`via: refact` is a new value of an existing field).

## Contract
New verb `trickster story refact <id>`; the hand-back refusal text; no config key.

## Test plan
Journey fact-recording (`test/journeys/fact-recording.test.js`): fake hook inputs with a temp repo and a worktree.
Rule tests: validator causes; story link on another branch; test-writer not-first commit; refact refused for an agent,
records a valid line, lists an invalid one; builder-start text carries the last cause.

## Status
Draft, 17-12. Root cause proven for built (value 1) and the roles mismatch; #966 own trigger not provable from logs.
Open: 1 verb `story refact` (Recommended) or `--verified` flag; 2 hand-back refuses tests-written (Recommended) or
finding only; 3 last refusal in the builder-start text (Recommended).
Next: critic, Q&A, tests first.
