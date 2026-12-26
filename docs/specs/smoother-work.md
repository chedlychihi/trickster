<!-- template: spec v4 -->
# Smoother work: a refusal that helps, numbers that are true (#1223, #1246)

Feature: smoother work
Goal: agents find the way out of a refusal at once, and the numbers trickster shows are true.
Concepts: problem false positive; design actionable error message; implementation none known; code none known
What it is: A refused agent is told what to do instead, and the numbers you read say what they measure.
Why: Many refusals said only what cannot be checked, so agents tried again in other forms.
How it works for you: You do nothing, because the refusal line itself names the way out, such as the Write tool.
What changes: Agents find the way out of a refusal at once, and the shell guard refuses and lets through the same commands.
Who: every agent run; the user who reads the recap, the retro and the check.
Targets: none (no screen change).
Flow:
  1. An agent is refused by `git-flags` → the line names the way out first.
  2. A check ends → its last line says green, red with the files, or stopped with the reason.
  3. A user reads a number → its name says what was measured.
Who can do what: unchanged; no guard passes or refuses anything else than today.
Created / changed: none.
Ends / cleanup: none.
Settings: none.
Notifications: none.
Reuse: `findingsOf` (`fact-lines.js`), `readAgentRuns` (`agent-runs.js`), `measure` (`first-try.js`), `main` (`check.js`), `message` (`git-flags.js`), `partsOf` (`ready-check.js`).
Not included: a looser guard; the second identical refusal; a story for the 12 real runs that have none; the other cases of #1223 (not looked at); red pull requests; the known-error false alarm (not reproduced).
Open questions: whether to loosen the guard, see "For the owner" (recommended: no).

## Use cases
- A refused agent wants to know what to do → Spec value 6
- An agent wants to know why `spec-ready` refused its spec → Spec value 7
- An agent wants to see at the end whether a check is red, and where → Spec value 5
- The user wants true counts and names → Spec value 1

## User journeys
First and daily:
- 1. agent is refused 2. reads the way out 3. uses it → test: refusal-line
Failure and recovery: 1. a check is red 2. the last line names the files → test: check-last-line
Another person or machine: none: same as First and daily above
Leaving and off: none: nothing is created or switched on

## Parts

| Part | One concern | Build items |
|---|---|---|
| Numbers | counts and names say what was measured; no guard | 4 |
| The last line | `trickster check` ends with one result line | 1 |
| The refusal line | refusal texts say the way out; decide nothing; security-reviewer | 4 |

## Spec values

1. `findingsOf` also reads `file:line: text`, `file:line:column`, numbered lines and a path in backticks or bold. Old forms and the `Later:` block read as before.
2. A run with role `unknown`, no tokens and no time is the host's helper, not an agent. `readAgentRuns` leaves it out.
3. The first-check number reads `Right at the first full check: …`. A check before the last part was built is not counted, as today (`first-check-green.md` value 4).
4. The retro's `leadMedian` is named "pull request open to merge".
5. `trickster check` prints one last line, after the log and the `cause:` line: `Check GREEN`, `Check RED: <files>` (lane names when no file is known) or `Check stopped: <reason>`.
6. `git-flags` refusals, one line. No text advises a script file, because the guard never reads one:
   - a protected file (`approvals.json`, `profile.json`), in every reading: `git-flags: a line with "<word>" and "<runner>" can't be checked. trickster's own <word> changes only through its own command or by the user. Another file of that name: the Write or Edit tool. Reading: the Read tool.`
   - from the substitution backstop: `git-flags: $( ) or a backtick with "<runner>" and "<word>" can't be checked. A guarded command: run it plainly, on its own, without them. Text that only names it: use the Write tool.`
   - from the per-command reading of an interpreter: `git-flags: a <runner> call naming "<word>" can't be checked. A guarded command: run it plainly, on its own. Code or text that only names it: use the Write tool.`
   - from the per-command reading of another runner: as today.
7. `spec-ready` reads only the first table of `## Parts` and names the row that does not fit. A later row in the section with three or more cells and a digit in its last cell is named and stops, never dropped.
8. When the branch's only new spec does not name the story, `spec-ready` says `docs/specs/<file>.md does not name #<id> in its first heading` instead of "no spec found".
9. A merge refused for being behind its base adds why `behindOk` said no: `behind main: merge it in, CI runs again (<why>)`. Without a reason the line stays as today.

## Measured

| What | Number | Source |
|---|---|---|
| "reached through" refusals since 24-12 | 270, of them 251 from the backstop | spec-writer, replayed |
| The same, later, main conversation included | 325, of them 299 from the backstop | critic, replayed |
| Change-request notes "without a finding" | 266, 85 since 23-12 | story log; not traced to their reports |
| Runs without role, tokens and time | 281 | critic |
| Real runs without a story | 12 | critic |

## Touches

**Files and callers**

| File | Value | Callers |
|---|---|---|
| `scripts/story/fact-lines.js` | 1 | stop, hand-back, verdict, refact, Codex review; `agent-gates.js:168` |
| `scripts/lib/agent-runs.js` | 2 | dashboard, night status, doctor, learn |
| `scripts/story/first-try.js`, `docs/specs/first-check-green.md` | 3 | recap, retro |
| `scripts/story/retro.js:137`, `skills/retro/SKILL.md:17` (the key stays) | 4 | retro |
| `scripts/lanes/check.js` (249 of 260 lines) | 5 | `bin/trickster.js` |
| `scripts/hooks/git-flags.js` (259 of 260 lines), `git-flags-flat.js` (marks its refusals) | 6 | `git-flags-nest.js`, `shell-gates.js` |
| `scripts/story/ready-check.js` | 7 | `spec-ready.js` |
| `scripts/story/spec-ready.js` (185 lines) | 8 | `story spec-ready` |
| `scripts/ship/ci-merge.js` (`acceptBehind`, `upToDate`) | 9 | `trickster merge` |

**Gone or changed**: changed `Right at the first check` (Numbers).

**Old tests**

| Test file | Do | What | Part |
|---|---|---|---|
| `test/story/first-try-line.test.js` | update | the line's words | Numbers |
| `test/install/git-flags-nested.test.js`, `test/helpers/git-flags.js` | update | an interpreter's code gets the second text of value 6 | The refusal line |
| `test/unit/guard-message.test.js` | update | backstop and interpreter texts; a shell runner keeps both sentences | The refusal line |
| `test/ship/behind-ok-merge.test.js` | update | the overlap refusal names why (value 9) | The refusal line |
| `test/ship/one-check-merge.test.js` | update | behindOk off: the line ends without a reason | The refusal line |

**Lanes**: not tried.
**Build items**: 9; Numbers and The last line are merged (pull request 684), The refusal line is #1223.
**In flight**: #1223 joined this story. #1314 and #1318 are in tests and touch `overlap.js` and `guided-collab.js`, none of the files above.

## Alternatives and non-goals

| Rejected | Why |
|---|---|
| Loosen the backstop now | declined by the user before; see "For the owner" |
| Second identical refusal now | small gain (18 cases); measure the new line first |
| Lead time from the story entering `doing` | no history ever holds `doing`; `gatherLifecycle` `medianTotal` already gives work start to done |

## Design probe
Uncovered: repeats of one refusal → Not included.
General form: every refusal names its way out first.
Wins: less retrying now; a measured basis for the guard question.
Cost: one security review.
Changeability: each text is in one function.
Loop: a refusal opens it; a week of refusal counts after the merge answers the guard question; the retro shows the repeats.

## Rollout
No format change, no migration. Reverting undoes it.

## Contract
- Changed: the texts of values 3, 5, 6, 7, 8, 9.
- Kept: exit codes, what the shell guard refuses, the `runs.jsonl` rows, the `leadMedian` key.

## Test plan
Journey refusal-line (`test/install/git-flags-nested.test.js`):
  1. A backstop line → exit 2, the first text of value 6
  2. `node -e` with a trigger word → the second text
  3. Every line refused today → still refused

Journey check-last-line (`test/unit/check-last-line.test.js`):
  1. Green, red with files, red without a file, stopped → the matching last line, after `cause:`

Rules (unit tests): each finding form, the old ones and a `Later:` block; empty rows left out; the recap words; two tables in `## Parts`; a bad row named; a new spec without the story number; a behind merge that names its reason, and one without a reason.

Test files: `test/install/git-flags-nested.test.js`, `test/unit/check-last-line.test.js`, `test/story/story-fact-lines.test.js`, `test/lib/switch-part-d-log.test.js`, `test/story/first-try-line.test.js`, `test/story/ready-check.test.js`, `test/story/spec-ready-facts.test.js`

## For the owner

Not built: loosening `git-flags`. **Recommendation: no. Measure the new line for a week first.**

You declined skipping heredoc text three times:

| Date | Where |
|---|---|
| 01-12 | `git-flags-nested.md:195` (heredoc bodies never stripped) |
| 12-12 | `guard-message.md`, "Decision (owner, 12-12)" |
| 23-12 | `safety-before-release.md:115,169` (recommended answer, unattended) |

The critic's replay of 325 refusals (its prototype, about ±10):

| Variant | Still refused |
|---|---|
| Today | 325 |
| `find` and `env` count only with their run options | 311 |
| `.` only at command position | 301 |
| Both | 284 |
| Skip bodies written to a file | 143 |
| All | 128 |

- With bodies skipped, a written script holding a push could pass on the same line that runs it: `node a.js`, `python a.py`, `sh < a.txt`, `cat a.txt | sh`, `cp a.txt b.sh && sh b.sh`, `npm run x`, a copied git hook.
- Most of these already pass today without `$(…)` or in two calls; the merge gate is the real gate.

Later, not now: the second identical refusal, after the new line is measured.

| Point | Definition when built |
|---|---|
| Identical | same agent, same gate and rule, no passing shell call or Write/Edit in between |
| Text | `Second identical refusal: do what the line says; if you cannot, stop and report it.` |
| Gain | small (18 cases) |

## Critique
Critic: spec-reviewer 26-12 at 30aff354, 8 findings
- 1: declined: nothing is loosened; the three dates, the table and the passing lines are under "For the owner"
- 2: → Spec value 6: text only; no heredoc rule is built
- 3: → Spec value 6: the Write tool first; the pinned words stay
- 4: declined: not built now; its definition is under "For the owner"
- 5: → Spec value 4: the lead time rework is dropped
- 6: → Spec value 5: one last line
- 7: → Spec value 1: values 1 to 5 are one small pull request
- 8: → Spec value 3: rule home, #1223, in-flight stories and line limits corrected
Owner: recommended answers, unattended 26-12, values 5aebad74, main b2be4152c
Values 6 to 8 changed after both reviews of 26-12, stricter than the agreed wording.

## Status
- Numbers and The last line: merged in pull request 684. "The refusal line" (#1223): built on its branch.
