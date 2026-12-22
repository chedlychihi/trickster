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
- A maintainer wants to keep a correction when the size gate is red → Spec value 7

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
1. `spec-ready --agreed` and `--unattended`, with or without `--split`, fill an empty Done when with one line: the spec's `Done when:` head line, else the first sentence of `Goal:`. It is saved in the same list change as the steps or children; a one-part spec gets it too. A filled Done when is never changed.
2. A `Done when:` line over 120 characters is refused, nothing written. A longer Goal sentence is cut at a word and ends in `…`. The run prints `done when: <line>`. Neither line: as today.
3. All three auto-ship lines name `trickster ship --title "<title>" --body "<file>" --story <id>`; `<file>` is the hand-off's body path when one is saved.
4. A coordinator lock is stale when its live pid's process started over 2 s after the lock's `at`. No readable start or `at`: held, as today. An unreadable lock stays held.
5. Value 4 uses `startedAtSync` (`scripts/lib/process-start.js`), not `tryMachineLock`: that one is async (its caller `scripts/codex/jobs.js` is taken) and frees unreadable locks. The lock format stays.
6. Deleted with their tests: `stopWatcher` (`launch.js` stops its own child), `baseBranch`, `tagCounts`, `scripts/lib/usage-limit.js`, `scripts/lib/story-id.js`.
7. Over a baseline, the size text reads: `a correction: raise its number in .trickster-baselines/doc-sizes.json first and say why in the PR; else shorten it (…)`. The new-doc and `CLAUDE.md` texts stay.

## Touches
**Files and callers**: `scripts/story/spec-parts.js`, `scripts/story/spec-agree.js` (from `scripts/story/cli-more.js`); `scripts/ship/auto-ship.js`; `scripts/lib/coordinator.js` (callers unchanged); `scripts/audit/doc-sizes.js`; `scripts/story/watcher.js`; `scripts/lib/branches.js`; `scripts/story/stages.js`; `scripts/lib/usage-limit.js`; `scripts/lib/story-id.js`; `docs/parity.md` (rows 438, 452); `docs/changes/1134-small-fixes.md`
**Old tests**: `test/ship/risky-approval.test.js` (`AGENT` pins the old command); the `stopWatcher`, `baseBranch` and usage-limit tests go
**Lanes**: existing test files only, so `trickster.config.json` stays
**Build items**: 7
**In flight**: #934, #895, #1174, #1172, #1096: no shared file

## Alternatives and non-goals
- Spec values as Done when: too long for 120 characters.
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
  2. `Done when:` wins over Goal; one part, `--unattended` and `--split` fill it; a typed one stays
  3. Refused: 121 characters → nothing written; a long Goal → 120 at most, cut at a word
Rules (unit tests):
- `test/lib/stale-lock-lows.test.js`: start after `at` → taken; start before, unreadable start, no `at` → held
- `test/ship/ship-gates.test.js`, `test/ship/risky-approval.test.js`: each line has title, body and story
- `test/story/phase4-audits.test.js`: raise comes before shorten; the other two texts unchanged
- `test/story/facts-kept-rules.test.js`: two card-reviewers on #1 and #2, started in reverse with briefs on disk, resumed together: every fact on its own story (a guard, green on main)
Test files: `test/story/spec-ready-agreed.test.js`, `test/lib/stale-lock-lows.test.js`, `test/ship/ship-gates.test.js`, `test/ship/risky-approval.test.js`, `test/story/phase4-audits.test.js`, `test/story/facts-kept-rules.test.js`

## Threat model
- Lock: only a readable start later than the lock frees it, so doubt never lets a second coordinator in.
- Spec text becomes story text: one line, through the same checks as `story set`; pages already escape it.
- No gate, hook or allow list changes.

## Critique

## Status
Drafted 22-12; next: the critic, then one Q&A round.
