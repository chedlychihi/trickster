<!-- template: spec v4 -->
# Agreed specs fill Done when, and small fixes (#1134, with #426, #879, #796, #816, #1162)

Goal: an agreed spec fills its story's Done when, and five small open faults go in the same PR.
Done when: An agreed spec fills an empty Done when; #426, #879, #1162 are fixed, #796 has its test, #816's free dead code is gone
Use case: the orchestrator agrees a spec and types its Done when by hand (#1134).
Who: orchestrator and builders. Settings, notifications, screens: none.

## Root causes (main 8a8e9647)
| Story | Where | Cause |
|---|---|---|
| #1134 | `scripts/story/spec-parts.js:82` | the agreeing run only refuses an empty Done when, nothing reads one from the spec |
| #426 | `scripts/ship/auto-ship.js:20,37,57` | the command lacks `--title` and `--body`, which `ship.js:33` requires |
| #879 | `scripts/lib/coordinator.js:24` | a live pid alone means held; reproduced with a lock older than its pid's process |
| #796 | `scripts/hooks/agents-status-lib.js:33` | matched by agent id today; no test with two agents of one role |
| #816 | five functions or files | no caller outside tests |
| #1162 | `scripts/audit/doc-sizes.js:15,51` | the text says shorten first, raise second |

## Use cases
- An orchestrator wants Done when filled when it agrees a spec → Spec value 1
- An owner wants a command that runs when auto-ship stops → Spec value 3
- An orchestrator wants a dead lock taken over when its pid was reused → Spec value 4
- A maintainer wants to keep a correction when the size gate is red → Spec value 8

## User journeys
First and daily:
- 1. Agree a spec with 2 parts and a Goal 2. Done when and both steps are there → test: done-when-from-spec
Failure and recovery:
- 1. A spec has neither line 2. Today's refusal, nothing written → test: done-when-from-spec
Another person or machine: none: same as First and daily above
Leaving and off: none: no setting and nothing new kept

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Agreed spec fills Done when (#1134) | 2 |
| B | Lock and messages (#879, #426, #1162) | 3 |
| C | Dead code and the agent test (#816, #796) | 2 |

## Spec values
1. `spec-ready --agreed` (with or without `--split`) and `--unattended` fill Done when when neither the story nor its parent has one, with one line: the spec's `Done when:` head paragraph, else the first sentence of `Goal:`. It is saved in the same list change as the steps or children; a one-part spec gets it too. A filled Done when is never changed. A sub-story whose parent has lines gets none: its part steps serve the parent's line 1, without today's refusal.
2. A head paragraph is its line plus the continuation lines, joined by a space, up to a blank line, the next `Word:` line or a `##`. A sentence ends at `.`, `!` or `?` followed by a space or the end (`0.1.4` does not end it). A `Done when:` text over 120 characters is refused, nothing written. A longer Goal sentence is cut at a word and ends in `…`. The run prints `done when: <line>`. Neither line: as today.
3. All three auto-ship lines name `trickster ship --title "<title>" --body "<file>" --story <id>`; `<file>` is the hand-off's body path when one is saved.
4. On win32 only, a coordinator lock is stale when its live pid's process started over 2 s after the lock's `at`. No readable start or `at`: held, as today. Linux and macOS: a live pid is held, as today (Linux derives the start from `btime`, which moves with the clock). `codex.lock` uses the same function and gets the same rule (`scripts/codex/jobs.js:66`, `collect.js:131`, `partial.js:26,57`). An unreadable lock stays held.
5. Value 4 uses `startedAtSync` (`scripts/lib/process-start.js`), not `tryMachineLock`: that one is async (its caller `scripts/codex/jobs.js` is taken) and frees unreadable locks. The lock format stays.
6. Deleted with their tests: `stopWatcher` (`launch.js` stops its own child), `baseBranch`, `tagCounts`, `scripts/lib/usage-limit.js`, `scripts/lib/story-id.js`.
7. `docs/parity.md` stays unchanged here: it is 502 lines, over `lint.maxLines` (260), so every commit on it is refused. Its rows for the usage limit and the story ids, and the count (200 of 279), follow with the line-limit fix in the workflow gaps run (#1172).
8. Over a baseline, the size text reads: `a correction: raise its number in .trickster-baselines/doc-sizes.json first and say why in the PR; else shorten it (…)`. The new-doc and `CLAUDE.md` texts stay.

## Touches
**Files and callers**: `scripts/story/spec-parts.js`, `scripts/story/spec-agree.js` (from `scripts/story/cli-more.js`); `scripts/ship/auto-ship.js`; `scripts/lib/coordinator.js` (callers unchanged); `scripts/audit/doc-sizes.js`; `scripts/story/watcher.js`; `scripts/lib/branches.js`; `scripts/story/stages.js`; `scripts/lib/usage-limit.js`; `scripts/lib/story-id.js`; `docs/changes/1134-small-fixes.md`
**Old tests**: `test/ship/risky-approval.test.js` (`AGENT` pins the old command); the `stopWatcher`, `baseBranch` and usage-limit tests go
**Lanes**: existing test files only, so `trickster.config.json` stays
**Build items**: 7
**In flight**: #934, #895, #1174, #1172, #1096: no shared file

## Alternatives and non-goals
- Spec values as Done when: too long for 120 characters.
- Windows limit left: the clock set back, between the holder's start and its lock write, by more than the holder's age then (over 2 s more) makes a live lock look reused.
- `startRule` (`scripts/ship/train.js`) and `ownerPlaybook` (`scripts/lib/workflow-mode.js`) have no caller either: wait for #934.
- #796 leaves a hole: two agents of one role that start in reverse order before their briefs are on disk swap stories. The fix is in `scripts/hooks/**`: wait for #1172, #796 stays open.
- #1167 is out: no test wrote it. Its builder ran `../edit1.js`, #1107's leftover script in the shared scratchpad, three times (21-12, 16:19): 3 × 4 lines, 255 to 267.

## Design probe
Uncovered: the spec template does not name `Done when:`; `rules/**` waits for #895: Not included
General form: one reader of the spec's head line, inside the existing list change
Wins: no hand-typed Done when; a dead lock frees itself
Cost: one process query, only when a live pid holds the lock
Changeability: the line's source is one function in `spec-parts.js`

## Rollout
No config or state change; an older copy reads the same lock. Undo: revert.

## Contract
Changed: the three auto-ship lines, the size text. New: the `done when:` output line, the optional `Done when:` spec line.

## Test plan
Journey done-when-from-spec (`test/story/spec-ready-agreed.test.js`):
  1. Goal and 2 parts, `--agreed` → Done when filled, both steps serve line 1; again → unchanged
  2. `Done when:` wins over Goal; one part, `--unattended` and `--agreed --split` fill it; a typed one stays; a sub-story keeps its parent's and its steps serve line 1
  3. Refused: 121 characters → nothing written; a long Goal → 120 at most, cut at a word; a wrapped Goal is joined; `0.1.4` ends no sentence
Rules (unit tests):
- `test/lib/stale-lock-lows.test.js`: win32: start after `at` → taken; linux and darwin: the same lock → held; start before, unreadable start, no `at` → held
- `test/ship/ship-gates.test.js`, `test/ship/risky-approval.test.js`: each line has title, body and story
- `test/docs/retro-intake-parity.test.js`: unchanged, stays green
- `test/story/phase4-audits.test.js`: raise comes before shorten; the other two texts unchanged
- `test/story/facts-kept-rules.test.js`: two card-reviewers on #1 and #2, started in reverse with briefs on disk, resumed together: every fact on its own story (a guard, green on main)
Test files: `test/story/spec-ready-agreed.test.js`, `test/lib/stale-lock-lows.test.js`, `test/ship/ship-gates.test.js`, `test/ship/risky-approval.test.js`, `test/story/phase4-audits.test.js`, `test/story/facts-kept-rules.test.js`, `test/docs/retro-intake-parity.test.js`

## Threat model
- Lock: only win32 and a readable start later than the lock free it; any other doubt keeps it held. The clock limit above is accepted.
- Spec text becomes story text: one line, through the same checks as `story set`; pages already escape it.
- No gate, hook or allow list changes.

## Critique

Critic: spec-reviewer 22-12 at f9621e4ca, 4 findings
- 1: a Linux clock step could free a live lock; the Windows limit and `codex.lock` were unsaid → Spec value 4
- 2: a sub-story uses its parent's Done when → Spec value 1
- 3: wrapped head lines and the end of a sentence were undefined → Spec value 2
- 4: the parity rows, the counts line and its test were missing → Spec value 7
Owner: recommended answers, unattended 22-12, values d2d2f607, main 003dfb69b

## Status
Built 22-12: Parts A–C; all 11 regressions pass, 203/204 affected checks pass, and the audit names none of the removed helpers. The hook-install assertion with workspace-local temp folders and nine audit findings also reproduce on the starting tree; the next-spec board run remains pending, #796's hook fix waits for #1172, and the train and workflow-mode removals wait for #934.
