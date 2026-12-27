<!-- template: spec v4 -->
# One hotfix way, and test first read from git (#1467)
Feature: one way for every small fix
Targets: none (no screen changes).
Goal: a small fix stops at a missing record, a missing story or the story limit.
Concepts: design single source of truth; code merge gate.
What it is: a fix ships with no spec and no planned story, and git alone shows that the test came first.
Why: a separate record must say today what git already shows.
How it works for you: commit the test, commit the fix, ship.
What changes: no record and no size rule in code.
Who: everyone who fixes a bug.
Use case: a fix built without an agent ships.
Flow:
  1. `trickster ship` on a `fix/` branch with no story → it makes and links the story, whatever its size or files, and prints `Job card on story #<id>, branch <branch>`.
Who can do what: as today. Created / changed: that story. Ends / cleanup: at merge. Settings: `prGate.hotfixPaths` stays accepted and unused. Notifications: ship's lines.
Reuse: `testsFirst`, `addStory`, `inFlight`. Not included: a size rule. Open questions: none.
## Use cases
- A fix ships without a plan → Spec value 1
## User journeys
First and daily:
- 1. test 2. fix 3. ship 4. review 5. merge → test: small fix
Failure and recovery: none: today's ship refusals stay unchanged
Another person or machine: none: git is the same everywhere
Leaving and off: none: nothing new to switch off
## Spec values
1. "One hotfix way for every small fix: no spec, no planned story, not counted in the limit. trickster keeps the number it needs in the background."
2. "Test first is read from git for everyone: the test commit must come before the code, with no separate record. We lose the noted proof that the test failed first, so the reviewer checks that instead."
3. "Only a big change or a safety check needs a story and a spec."
## Parts
| Part | One concern | Build items |
|---|---|---|
| 1 | git order is the proof, ship makes the story | 5 |
## Touches
**Files and callers** (paths under `scripts/`):
- Record gone: its checks in `checks/feature-tests.js`, `recordTestsWritten` (`checks/tool-facts.js`, `checks/cheap-gates.js`), `testsLineAsk` (`hooks/fact-refusals.js`), the builder's record line; `story/cards.js` `testsRefusal` reads `testsFirst`. Codex, next steps and history still read an old record.
- Delete `checks/hotfix.js`, its tests and helper; in `story/overlap.js` its two lines go (a fix already passes a clean trial merge there, so only the refusal's "Not a hotfix" words are lost).
- `ship/story.js` makes the story (`by: "ship"`), called from `ship/ship.js`.
- Limit: asked only at an agent's start and for `next`'s places, so the made story never meets it; it would count against others while its PR is open. Fix: `story/one-list.js` `inFlight` skips `by: "ship"`; `story/stories.js` `BY` gains `ship`.
- Texts: `skills/orchestrate/notice.md` holds value 3; `CLAUDE.md` and the owner playbook point to it (gaps: accepted and moved up at once); `agents/card-reviewer.md`: "Run or read the test at the tests-first commit and say that it failed."

**Gone or changed**: gone `missing tests-written fact` (1); gone `Not a hotfix` (1). **Lanes**: not tried. **Build items**: 5. **In flight**: not checked.
**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/ship/hotfix.test.js` | drop | the deleted size rule (line 149) | |
| `test/unit/hotfix.test.js` | drop | the deleted size rule | |
| `test/unit/hotfix-guard.test.js` | drop | the deleted size rule | |
| `test/helpers/hotfix-scene.js` | drop | helper of the dropped tests | |
| `test/story/overlap-draft.test.js` | update | line 176: the `hotfixOf` stub goes | |
| `test/unit/end-check-tests-fact.test.js` | drop | lines 21-90: only the record | |
| `test/story/story-facts-by-check.test.js` | update | line 49: Normal mode passes with test first | |
| `test/unit/tests-first-test-only-security.test.js` | update | line 94: drop the record assertions | |
| `test/unit/tests-first-test-only.test.js` | update | lines 100, 173: drop the record assertions | |
| `test/merge/gates-read-profile-line.test.js` | update | line 92: another red tests-first line | |
| `test/merge/train-skips-green-lanes.test.js` | update | line 122: another red tests-first line | |
## Alternatives and non-goals
A size rule in code (one file, 20 lines, not guarded): removed; it only excused the missing record.
## Design probe
Uncovered: an agent's builder still needs a story to start → Not included.
General form: git is the one proof of order.
Wins: less code, one way.
Cost: nothing new at ship.
Changeability: what needs a spec is one sentence in `notice.md`.
Loop: opens at the fix branch, closes at the merge.
## Rollout
No format change. Undo: revert.
## Contract
No mechanical small-fix limit remains; what guards (paths under `scripts/`):
- Test before code: `ship/merge.js:70`, for the kinds in `prGate.testsFirst` (fix by default).
- Security review from the diff, not only the route: `lib/profile.js:87-88`, `ship/review-refusal.js:15,45`; needs the strict profile's review `risky` (the default).
- Card review: `ship/review-refusal.js:62`; not asked under a profile with review `none` (quick) when the diff is not risky.
- Green checks: `ship/merge.js:66`.
## Test plan
Journey small fix (`test/ship/one-hotfix-way.test.js`):
  1. No story, three files: ship makes one; merge passes after review; it holds no start.
  2. Refused: code before the test; a risky file without the security approval.

Test files: `test/ship/one-hotfix-way.test.js`.
## Status
Draft, not tried. The build changes the merge gate: security review.
