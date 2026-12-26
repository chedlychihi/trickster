<!-- template: spec v4 -->
# Hotfix suggestion (#1314, #1315)

Feature: trickster offers a short way for a small proven bug
Targets: none (no screen changes).
Goal: a one-line bug costs a written plan, and stops at a folder another story claims.
Concepts: problem standard change; design merge gate.
Who: every user of trickster, per small bug.
Flow:
  1. The user reports a bug; trickster finds the cause → one line: `Found it: <cause in plain words>. This is small: I can do it as a hotfix with cause, fix and a test, OK? Or say "plan first" and we agree a written plan before I change anything.`
  2. The user says OK → a failing test, the fix, the check, the pull request with cause, fix and test, one review, merge as usual.
  3. Anything else, or nobody there (unattended) → the full way; unattended asks nothing.
Who can do what: only the main conversation asks, never an agent; only the user says yes.
Created / changed: nothing before the yes. After it: a story of kind `fix`, a branch from the base, the yes as a decision in the story's log.
Ends / cleanup: nothing new to clean.
Settings: none new. The size limit is `prGate.router.tinyMaxLines` (20); 0, or `prGate.router` false, means no hotfix.
Notifications: the question and a refusal, in the chat.
Reuse: see the table.

| Piece | Extends |
|---|---|
| Fit rule | new: `scripts/checks/hotfix.js`, one function; calls `riskyHit` (`scripts/story/route.js`), `steeringSet` (`scripts/checks/short-path.js`) and `testsFirst` (`scripts/checks/feature-tests.js`), all with the base's config. Not `pathOf`: it names a path, not the file, and lifts the settings file |
| Claimed folder | `scripts/story/overlap.js:undeclaredChanges`: the clean-trial-merge warning a short change gets |
| Tests-first gate | `inspectFeatureTests` (`scripts/checks/feature-tests.js`): no stored fact; a missing one passes only while the diff at the judged ref fits, so check, ship and merge each judge the current head |
| Way and review | the direct path, `skills/orchestrate/notice.md` |

Not included: hotfixes without asking (a later setting); new features; the `/hotfix` skill for live bugs; reading `Hotfix` lines from the pull request; a merge check of its own.
Open questions: tips (see "Open questions, decided").

## Use cases

- A user wants a one-line bug fixed now, when the cause is proven → Spec value 1
- A user does not want the short way → Spec value 2
- A user wants it shipped while another story claims that folder → Spec value 4
- An agent calls a big change a hotfix → Spec value 5
- A user wants a tip when leaving or annoyed → Spec value 7
- A live emergency → Not included

## User journeys

First and daily:
- 1. report a bug 2. read the one line 3. say OK 4. the pull request is reviewed and merged → test: hotfix
Failure and recovery:
- 1. the fix grows to two files 2. the refusal says why it is no hotfix 3. trickster takes the full way → test: not a hotfix
Another person or machine:
- 1. a story in progress claims the folder 2. ship warns and goes on when both merge cleanly, else refuses → test: claimed folder
Leaving and off:
- 1. `tinyMaxLines` 0 → no question, no claimed-folder warning → test: not a hotfix

## Parts
| Part | One concern | Build items |
|---|---|---|
| 1 Ship accepts (safety gate code) | a diff that fits passes a claimed folder and the tests-first gate | 3 |
| 2 The question | trickster offers the way | 4 |

- Tips are not in this build: they wait for the owner.

- Part 1: the fit function; its call in `overlap.js`; its call in `inspectFeatureTests`. It also refuses a story on the risky route, a link or submodule, a rule, skill, agent or project instruction text, and a file outside `prGate.hotfixPaths` where a project sets it
- Part 2: `guided-collab.js`; `workflow-map-print.js` with `rules/workflow.md`; `notice.md`; the three "a fix gets a spec" texts

Part 1 ships alone; part 2 needs it merged.

## Threat model
Threat model: a sloppy agent, not a hostile one; bug classes: a risky file not recognised, the head's config used instead of the base's, a claimed file overwritten, a test that never failed.

| Part 1 abuse | What stops it |
|---|---|
| A big change called a hotfix | value 5, decided from the diff; no label or text counts |
| The branch loosens its own limit | the base's config decides |
| Money or data loss in a few lines | only the never-rule and the reviewer; the script cannot see it |
| A test that never failed | the card review |
| One bug cut into several hotfixes | each needs its own test and review; not counted |

## Spec values

1. The question is the one line of Flow 1, in the user's language, before any change.
2. It is asked every time. A no covers that bug only.
3. It is asked only when all hold: cause proven in the code, one place, a failing test first, nothing agreed changes. Never for safety gate code, secrets, permissions, data loss or money. A project whose gate code no name tells apart lists where a hotfix may be (`prGate.hotfixPaths`).
4. The ship accepts a hotfix without a spec when the pull request holds cause, fix and test, also when a story in progress claims a folder it touches. Review, green check and merge rules stay.
5. One function decides from the diff, every row holding:

   | Row | Refusal sentence |
   |---|---|
   | a story of kind `fix`, or a project kind like it | `this story is a feature; a hotfix is a fix` |
   | exactly one changed file beside tests and change notes (`CHANGELOG.md`, `docs/changes/`), and it existed before | `2 code files changed (a.js, b.js); a hotfix changes one` |
   | at most `tinyMaxLines` lines added plus removed in it | `31 lines changed in a.js; a hotfix changes at most 20` |
   | a test file gains lines, in a `Tests first:` commit before the fix | `no failing test was committed before the fix` |
   | no existing test loses a line | `a.test.js loses a line; a hotfix changes nothing agreed` |
   | not risky, and no folder of the path matches auth, secret or permission | `src/auth/login.js is guarded; a hotfix never changes it` |
   | the diff and the base's config can be read | `the change could not be read: <why>` |

6. No spec, job card or builder. The main conversation builds it in every mode; the card review checks cause, fix and test in the pull request text, value 3, and that the test failed first.
7. Tips at the right moment (leaving, too slow, stop asking): held for the owner.
8. A suggested hotfix is a story of kind `fix`, never kind `hotfix`; it branches from the base and is not the `/hotfix` skill.

## Touches

**Files and callers** (read):

| File | Change | Callers | Part |
|---|---|---|---|
| `scripts/checks/hotfix.js` (new) | value 5 | overlap, feature-tests | 1 |
| `scripts/story/overlap.js` (`undeclaredChanges`) | a fit warns where `short` does; a refusal adds the row's sentence | `ship.js`, `scripts/lanes/end-check.js` | 1 |
| `scripts/checks/feature-tests.js` (`inspectFeatureTests`) | a missing tests-written fact passes while the diff fits | `cheap-gates.js`, `merge.js` | 1 |
| `trickster.config.json` | later, after the pinned copy knows the key: `hotfixPaths` = `dashboard-src/{board,checks,inbox,story}/**`, one line each | the fit rule | 1 |
| `scripts/hooks/guided-collab.js` (`CHANGE_REQUEST`, `QA_CONTEXT`) | today says spec Q&A for every fix; allows the question first | the prompt hook | 2 |
| `scripts/story/workflow-map-print.js`, `rules/workflow.md` (generated) | the hotfix exception | `test/unit/workflow-map.test.js` | 2 |
| `skills/orchestrate/notice.md` | the question; the direct path for a hotfix | skill orchestrate | 2 |
| `rules/feature-spec.md`, `rules/no-shortcuts.md`, `skills/feature-build/SKILL.md` | name the exception | agents, skills | 2 |

`ship.js` and `merge.js` stay untouched.

**Gone or changed**: changed `undeclared change refusal` (1); changed `a fix gets a short spec` (2).

**Old tests**: none read that must change; `test/ship/ship-undeclared-touches.test.js` stays green.

**Lanes**: of each new test file's folder; not tried.

**Build items**: 7.

**In flight**: PR 681 changes `rules/feature-spec.md`; it lands first.

## Alternatives and non-goals

| Option | Verdict |
|---|---|
| The diff decides, on the direct path | taken: no card, no label, no new merge gate |
| `Hotfix` lines in the pull request, checked at ship and merge | left: parsing and a second gate for what the diff already says |
| A new story kind `hotfix` | left: that kind jumps the line and holds Away merges |

## Design probe

Uncovered: a fix needing one line in two files → the full way (value 3); a test file with an unusual name → the full way (value 5).
General form: the diff decides the way, as for short text changes.
Wins: a small bug ships with one review; a later without-asking setting reads the same function.
Cost: one more read of the diff at ship; no new agent or CI run.
Changeability: the rows live in `scripts/checks/hotfix.js`; the size is config.
Loop: opens at the question, closes at the merge; a refused hotfix shows on the story like any pull request.

## Rollout

No config or state format change. An older pinned copy behaves as before. Undo: revert the part.

## Contract

| Item | State |
|---|---|
| The question line (value 1) | new |
| The row sentences (value 5), added to a fix story's `Undeclared change:` refusal | new |
| `Undeclared change:` warning and refusal lines | kept |
| `tests-written` fact | none for a hotfix; `check` records it in Light mode only, as before |
| `prGate.hotfixPaths` (new, optional globs) | set: a hotfix fits only when its one code file matches one, on top of every other check; empty: no hotfix; not set: the guard list decides. This repository adds its list (the dashboard's screen folders) after its pinned copy knows the key: an older copy refuses the unknown key |
| Refusals without a table row | `the story is on the risky route; a hotfix never is`, `<file> is a link or a submodule; a hotfix changes a file`, `<file> is not on this project's hotfix list (prGate.hotfixPaths)` |

## Test plan

Journey hotfix (`test/ship/hotfix.test.js`):
  1. In Normal mode, a fix story with one small code change and a test first ships with no spec and merges after the review.

Journey not a hotfix (`test/ship/hotfix.test.js`):
  1. Refused: a claimed file and a diff that breaks a row → the undeclared refusal with that row's sentence.
  2. Refused: the branch raises `tinyMaxLines` in its own config → the base's value counts.

Journey claimed folder (`test/ship/hotfix.test.js`):
  1. Another story claims the folder, the trial merge is clean → ship and the end check warn and go on.
  2. Refused: a conflict → the undeclared refusal of today.

Rules (unit tests, `test/unit/hotfix.test.js`): each row and its edge (20 lines passes); `src/auth/login.ts`, `src/permissions/check.ts`, `src/secrets/load.ts` refused; router false; `blockerFix` ignores the story.

Part 2 (`test/unit/short-messages-hooks.test.js`, `test/unit/workflow-map.test.js`): the session text allows the question, and unattended takes the full way.

Test files: `test/ship/hotfix.test.js`, `test/unit/hotfix.test.js`, `test/unit/short-messages-hooks.test.js`, `test/unit/workflow-map.test.js`.

## Critique
Critic: spec-reviewer 26-12 at 95dcd74d, 8 findings
- 1: → Spec value 6: Tests-first fact missing outside Light
- 2: → Spec value 3: The session hook and `rules/workflow.md` say the opposite
- 3: → Spec value 5: Line parsing and a merge check are not needed
- 4: → Spec value 5: Auth, permission and secret folders not flagged
- 5: declined for this build: the owner asked for tips, so part 3 stays an owner question
- 6: → Spec value 1: The question must name the cause
- 7: → Spec value 5: One sentence per refusal, reuse `testsFirst`
- 8: → Spec value 8: Never kind `hotfix`, not skill `hotfix`
Owner: recommended answers, unattended 26-12, values 450817be, main 9fc70490c

## Open questions, decided

The owner answered none tonight.

| Question | Taken or recommended |
|---|---|
| **For the morning, built by nobody tonight:** tips. Leaving and "too slow / stop asking" are answered today (the leaving hook, skill settings, the two offers). Keep those and add nothing, or add second-time tips? | Recommended: keep |
| Size of "one place"? | one code file, `tinyMaxLines` lines |
| Who builds it? | the main conversation, no card |
| Should ship demand a spec from other fixes? | no, not asked for |
| Name clash with `/hotfix`? | keep the agreed word, leave the skill |

## Status

- Done: draft, critique taken in.
- Tests first: 8a3b57e0d (parts 1 and 2, failing).
- Part 1 (the ship accepts a hotfix) built, review round 1 taken in; part 2 (the question and the texts) is open, its tests come back with it.
- Tried: the part 1 tests of the Test plan.
