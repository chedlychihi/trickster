<!-- template: spec v4 -->
# One hotfix way, and test first read from git (#1467)
Feature: one way for every small fix
Targets: none (no screen changes).
Goal: a small fix stops at a missing record, a missing story or the story limit.
Concepts: design single source of truth; code merge gate.
What it is: a fix ships with no spec and no planned story, and git alone shows that the test came first.
Why: a separate record must say today what git already shows.
How it works for you: commit the test, commit the fix, ship.
What changes: merge and ship no longer require the record, and no size rule stays in code; the card and Codex gates still read the test-writer's.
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
| 1 | git order is the proof, ship makes the story | 3 |
## Touches
**Files and callers** (paths under `scripts/` unless they start with another folder):
1. Git order at the gate:
   - `checks/feature-tests.js`: the record, hotfix and end-check branches go; `testsFirst` is called by file names only (`{ runtime: config.runtime }`, as `exempt` does), so a lane pattern makes no file a test. A project whose tests are known only by a lane pattern needs test-like file names.
   - `recordTestsWritten` (`checks/tool-facts.js`) and `testsLineAsk` (`hooks/fact-refusals.js`) go; Light's "spec not ready" warning moves to `checks/cheap-gates.js`.
   - `agents/builder.md`, `rules/agent-reports.md:25-26`, `skills/feature-build/SKILL.md:48`, `rules/feature-spec.md:44-45` stop asking for the removed record.
   - `agents/card-reviewer.md`: "Run or read the test at the tests-first commit and say that it failed."
2. Size rule gone: delete `checks/hotfix.js`; its two lines in `story/overlap.js` go (a fix already passes a clean trial merge there).
3. Ship's story:
   - `ship/story.js` makes it (kind `fix` whatever the title, `by: "ship"`), called from `ship/ship.js`.
   - Limit: `story/one-list.js` `inFlight` skips `by: "ship"`; `story/stories.js` `BY` gains `ship`.
   - `skills/orchestrate/notice.md` holds value 3; `CLAUDE.md` and the owner playbook point to it (gaps: accepted and moved up at once).

**Gone or changed**: gone `missing tests-written fact` (1); gone `Not a hotfix` (1). **Lanes**: not tried. **Build items**: 3. **In flight**: not checked.
**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/ship/hotfix.test.js` | drop | the deleted size rule (line 149) | |
| `test/unit/hotfix.test.js` | drop | the deleted size rule | |
| `test/unit/hotfix-guard.test.js` | drop | the deleted size rule | |
| `test/helpers/hotfix-scene.js` | drop | helper of the dropped tests | |
| `test/story/overlap-draft.test.js` | update | line 176: the `hotfixOf` stub goes | |
| `test/unit/end-check-tests-fact.test.js` | drop | lines 21-90: only the record | |
| `test/story/story-facts-by-check.test.js` | update | lines 25-59: no tests-written recorded; test first passes in every mode | |
| `test/story/spec-ready-light.test.js` | update | lines 17-18: the recorded line goes, the warning stays | |
| `test/merge/ship-merge-test-only.test.js` | update | lines 61, 75: new wording; 46, 68, 85, 94: code before the test; 51, 56: no `Tests first:` label | |
| `test/story/extensions-review.test.js` | update | line 205: new refusal wording | |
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
  1. No story, three files, a title without "fix": ship makes a story of kind `fix`; merge passes after review; it holds no start.
  2. Refused: code before the test; a test known only by a lane pattern; a risky file without the security approval.

Test files: `test/ship/one-hotfix-way.test.js`.
## Critique
Critic: spec-reviewer 27-12 at 6acfd3cf4, 5 findings
- 1: the card and Codex gates must keep the record → Spec value 2
- 2: a lane pattern could pass a docs file as a test → Spec value 2
- 3: the made story's kind must not depend on the title → Spec value 1
- 4: old tests and Light's warning were missing → Spec value 2
- 5: texts still ask for the removed record → Spec value 2
Owner: agreed 27-12, values b4911ca7, main 1ab181092
## Status
Draft, not tried. Tests first: 8fb0ef66e. The build changes the merge gate: security review.
