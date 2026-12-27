<!-- template: spec v4 -->
# One hotfix way, and test first read from git (#1467)

Feature: one way for every small fix
Targets: none (no screen changes).
Goal: a small fix stops at a missing record, a missing story or the story limit.
Concepts: problem standard change; design single source of truth; code merge gate.
What it is: a small fix ships with no spec and no planned story, and git alone shows that the test came first.
Why: a separate record must say today what git already shows.
How it works for you: commit the test, commit the fix, ship.
What changes: no `tests-written` record is required anywhere.
Who: everyone who fixes a bug.
Use case: a small fix built without an agent ships.
Flow:
  1. `trickster ship` on a `fix/` branch with no story → it makes and links the story (kind fix) and prints `Job card on story #<id>, branch <branch>` for the reviewer.
Who can do what: as today. Created / changed: that story. Ends / cleanup: at merge. Settings: none new. Notifications: ship's lines.
Reuse: `hotfixOf`, `testsFirst`, `addStory`, `heldBy`. Not included: a risky file. Open questions: below.

## Use cases
- A small fix ships without a plan → Spec value 1

## User journeys
First and daily:
- 1. test 2. fix 3. ship 4. review 5. merge → test: small fix
Failure and recovery: none: a fix that does not fit says why
Another person or machine: none: git is the same everywhere
Leaving and off: none: nothing new to switch off

## Spec values
1. "One hotfix way for every small fix: no spec, no planned story, not counted in the limit. trickster keeps the number it needs in the background."
2. "Test first is read from git for everyone: the test commit must come before the code, with no separate record. We lose the noted proof that the test failed first, so the reviewer checks that instead."
3. "Only a big change or a safety check needs a story and a spec."

## Parts
| Part | One concern | Build items |
|---|---|---|
| 1 | git order replaces the record, then the small way | 5 |

## Touches
**Files and callers** (read, not run; paths under `scripts/`):
- `checks/feature-tests.js` (`checkFeatureTests`, `inspectFeatureTests`): delete the record, hotfix and end-check branches and `onlyUnrecorded`. This covers check, ship and merge (the special message in `ship/merge.js` goes).
- Delete `recordTestsWritten` (`checks/tool-facts.js`, its call in `checks/cheap-gates.js`) and `testsLineAsk` (`hooks/fact-refusals.js`).
- `story/cards.js` `testsRefusal` (builder start on a risky story) reads `testsFirst` instead of the record.
- Keep reading the record when present: `codex/collect.js`, next steps, board history, `story/fact-check.js`.
- `checks/hotfix.js` `NOTE` also allows `docs/specs/`.
- `ship/story.js`: about 15 lines make and link the story when the fix is small, else ship says `Not a small fix: <why>`; `ship/ship.js` calls it on an existing line.
- `story/one-list.js` `heldBy` skips a story that fits `hotfixOf`, as it skips short ones; no new mark.
- `agents/card-reviewer.md` gains: "Run or read the test at the tests-first commit and say that it failed." `agents/builder.md` drops the record line.
- `skills/orchestrate/notice.md` holds the small-fix rule; `CLAUDE.md` and the owner playbook only point to it. Playbook gap line: "a gap is accepted and moved up at once".

**Gone or changed**: gone `missing tests-written fact` (1). **Old tests**: the record-refusal tests are dropped. **Lanes**: not tried. **Build items**: 5. **In flight**: not checked.

## Alternatives and non-goals
Ship records the fact when no agent worked: rejected by the user as a special case.

## Design probe
Uncovered: a builder agent still needs a story to start, so a small fix with no story is built by the main conversation → Not included.
General form: git is the one proof of order.
Wins: less code, no forced record.
Cost: one git read at the limit, only when it is full.
Changeability: what is small lives in `checks/hotfix.js`.
Loop: opens at the fix branch, closes at the merge.

## Rollout
No format change; old records are ignored. Undo: revert.

## Contract
`tests-written` stays a known fact, never required.

## Test plan
Journey small fix (`test/ship/hotfix.test.js`):
  1. No story: ship makes one, merge passes after review, a full limit does not hold it.
  2. Refused: no test before the code; two code files → `Not a small fix: <why>`.

Test files: `test/ship/hotfix.test.js`, `test/story/phase4-tests-first.test.js`.

## Open questions
1. "A risky file fits, with a security reviewer" cannot hold: one list marks both risky files and safety checks. Recommendation: a risky file stays a story.
2. Here `prGate.hotfixPaths` allows only docs and dashboard styles, so a script bug is never small. Recommendation: leave it; widening loosens a check.

## Status
Draft, not tried. Needs a security review: the merge gate changes.
