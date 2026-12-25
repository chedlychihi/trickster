<!-- template: spec v4 -->
# Hotfix suggestion and tips at the right moment (#1314, #1315)

Feature: trickster offers a short way for a small proven bug, and one tip at the moment a setting would help
Targets: none (no screen changes).
Goal: a one-line bug costs a written plan, and a user does not learn which setting would help.
Concepts: problem standard change; design merge gate.
Who: every user of trickster; the question per small bug, each tip at most once.
Flow:
  1. The user reports a bug; trickster finds the cause in the code → one line: `This is small: I can do it as a hotfix with cause, fix and a test, without a written plan (spec). OK, or the full way?`
  2. The user says OK → a failing test first, the fix, the check, the pull request with three `Hotfix` lines, one review, merge as usual.
  3. The user says no, or says nothing clear → the full way.
  4. The user says for the second time that they are leaving, or that trickster is too slow or asks too much → one tip line after the answer.
Who can do what: the question is asked by the main conversation only, never an agent. Only the user says yes and only the user changes a setting.
Created / changed: nothing before the yes. After it: a fix story, a branch, the yes as a decision in the story's log, three lines in the pull request.
Ends / cleanup: nothing new to clean; a tip leaves one record that it was seen.
Settings: none new. The size limit is the existing `prGate.router.tinyMaxLines` (20; 0 turns the hotfix way off).
Notifications: the question, the tip and a refusal, in the chat.
Reuse: see the table.

| Piece | Extends |
|---|---|
| Fit rule | new: `scripts/checks/hotfix.js`; calls `pathOf` (risky), `isTestFile`, `isScreenChange` |
| Claimed folder | `scripts/story/overlap.js:undeclaredChanges`: the clean-trial-merge warning a short change already gets |
| Review and no card | the direct path, `skills/orchestrate/notice.md` |
| Tests first | `recordTestsWritten` (`scripts/checks/tool-facts.js`), run by `check --light`; merge gate unchanged |
| Tips | `scripts/lib/offers.js`: `TIPS`, `offer`, the `offered` record |

Not included: doing hotfixes without asking (a later setting); hotfix for new features; a change to the `/hotfix` command for live bugs; a list of words that detects a moment.
Open questions: none open; decided ones are below.

## Use cases

- A user wants a one-line bug fixed now, when the cause is proven → Spec value 1
- A user wants it shipped while another story in progress claims that folder → Spec value 4
- A user does not want the short way → Spec value 2
- An agent calls a big change a hotfix → Spec value 5
- A user leaving for the night does not know work can go on → Spec value 7
- A user who finds it slow or too full of questions does not know the setting → Spec value 8
- A live emergency → Not included

## User journeys

First and daily:
- 1. report a bug 2. read the one line 3. say OK 4. the pull request with cause, fix and test is reviewed and merged → test: hotfix
Failure and recovery:
- 1. the fix grows to two files 2. ship says why it is no hotfix 3. trickster asks to take the full way → test: not a hotfix
Another person or machine:
- 1. a story in progress claims the folder 2. ship warns and goes on when both merge cleanly, else refuses → test: claimed folder
Leaving and off:
- 1. `tinyMaxLines` 0 → no hotfix question, ship refuses `Hotfix` lines 2. a tip seen once never returns → test: tips

## Parts

| Part | One concern | Build items |
|---|---|---|
| 1 Ship accepts (safety gate code) | a pull request that says hotfix is checked, and passes a claimed folder | 3 |
| 2 The question | trickster offers the way | 2 |
| 3 Tips | one tip at the right moment | 2 |

Each ships alone. Part 1 works with the three lines written by hand. Part 2 needs part 1 merged. Part 3 needs neither.

Part 1 is what an agent could abuse:

| Abuse | What stops it | What does not |
|---|---|---|
| A big change called a hotfix | value 5, checked at ship and again at merge from the base's config | |
| Commits added after the ship | the merge checks the new head; a new head needs its review by today's rules | |
| Lines removed so it is no "hotfix" | it loses the claimed-folder warning at the next ship | it ships as any fix does today: ship asks no spec |
| One bug cut into several hotfixes | each needs its own test and review | the script does not count them |
| Very long lines, or logic moved into a test folder | the reviewer | the line count |
| Data loss or money in a few lines | the never-rule, the reviewer, the project's `prGate.router.riskyPaths` | the script cannot see it |

## Spec values

1. The question, one line: `This is small: I can do it as a hotfix with cause, fix and a test, without a written plan (spec). OK, or the full way?` It comes before any change, in the user's language.
2. It is asked every time. A no covers that bug only.
3. It is asked only when all hold: the cause is proven in the code (file and line named), one place, a failing test comes first, nothing agreed changes. Never for safety gate code, secrets, permissions, data loss or money.
4. The ship accepts a hotfix without a spec when the pull request holds cause, fix and test, also when a story in progress claims a folder it touches. Review, green check and merge rules stay.
5. A pull request with any `Hotfix` line is a hotfix only when every row holds; else ship and merge refuse with the failing row.

   | Row | Rule |
   |---|---|
   | three lines | `Hotfix cause: <file>:<line> <why>`, `Hotfix fix: <what>`, `Hotfix test: <test file> <case>` |
   | a fix | the story's kind is `fix`, or a project kind like it |
   | one place | exactly one changed file that is not a test or a change note (`CHANGELOG.md`, `docs/changes/`); it existed before, and the cause line names it |
   | small | at most `tinyMaxLines` lines added plus removed in that file |
   | a test | the named test file gains lines, in a `Tests first:` commit before the fix |
   | nothing agreed changes | no existing test loses a line; no spec, config, screen file, rename, delete or file mode change |
   | not guarded | the change is not on the risky route (safety gate code, secrets, permissions, installers, the project's own guarded paths) |
   | unreadable | a diff or base that cannot be read refuses |

6. The way itself: no spec, no job card, no builder agent. The main conversation builds it in every mode; one card review reads it against the story and value 3.
7. Leaving: the second time the user says they are leaving or going to bed, and no night run was ever set: `Tip: say "night" before you leave and I keep working until a time you choose, deciding open questions by my own recommendation; with "auto merge on" I also add checked work, risky work too, without asking you.`
8. Too long, too slow, stop asking: the second such message gets the one setting that changes that thing, or nothing.

   | The complaint | Tip |
   |---|---|
   | slow, takes too long | `Tip: say "turbo mode" and I run more jobs at once. It uses your plan's allowance faster and you see less of each step. Tests and reviews stay.` |
   | stop asking before adding work | the existing auto merge tip |
   | stop asking to look at screens | the existing auto look tip |
   | any other question | none: no setting is invented |

9. Tips: one sentence, after the answer, never a question. Each says what gets looser. Shown once per copy of the project, so a no is remembered. None when the setting is already on or was ever set. Only the user switches.

## Touches

**Files and callers** (read; `map touches` run for `overlap.js`, `ship.js`, `offers.js`, `merge-gate.js`):

| File | Change | Callers | Part |
|---|---|---|---|
| `scripts/checks/hotfix.js` (new) | the rows of value 5 | ship, merge | 1 |
| `scripts/ship/ship.js` | call it on the body; pass the result to `undeclaredChanges`. The file is at 260 lines: no net growth | `bin/trickster.js` | 1 |
| `scripts/ship/merge.js` (`ready`) | same check on `pr.body` at the fetched head | merge, train | 1 |
| `scripts/story/overlap.js` (`undeclaredChanges`) | hotfix warns where short does | ship | 1 |
| `scripts/checks/short-path.js` (`baseOf`) | export, for the base's limit | itself | 1 |
| `skills/orchestrate/notice.md`, `rules/workflow.md` | the question, the direct path for a hotfix | session start, skill orchestrate | 2 |
| `rules/feature-spec.md`, `rules/no-shortcuts.md`, `skills/feature-build/SKILL.md` | "a fix gets a spec" names the hotfix as the exception | agents, skills | 2 |
| `scripts/lib/offers.js` | rows with a second-time moment; a row without a switch | merge, look-shown | 3 |
| `scripts/story/cli.js` | `story tip <name>` | main conversation | 3 |
| `skills/orchestrate/modes.md` | when to run it | skill orchestrate | 3 |

**Gone or changed**: changed `undeclared change refusal` (1): a fitting hotfix gets a warning when the trial merge is clean; changed `a fix gets a short spec` (2).

**Old tests**: none read that must change; `test/ship/ship-undeclared-touches.test.js` stays green unchanged.

**Lanes**: the lane of each new test file's folder; not tried.

**Build items**: 7.

**In flight**: PR 681 changes `rules/feature-spec.md`; it lands first.

## Alternatives and non-goals

| Option | Verdict |
|---|---|
| The direct path, for one small code fix | taken: no new route, no card, no start refusal on a claimed folder |
| A tiny-route card with a new "files" line | left: the card save still refuses a claimed folder and needs its own exception |
| A new `hotfix` story kind or command to mark it | left: the pull request lines already name cause and file |
| A stored proof of the user's yes (a permission prompt) | left: the diff limit is the gate; the yes is logged |

## Design probe

Uncovered: a bug whose fix needs one line in two files → the full way (value 3); a project whose test files match no usual name → the full way, the ship says so.
General form: the diff decides the way, as for short text changes; a later "without asking" setting would read the same rows.
Wins: a small bug ships with one review; later, the without-asking setting is one row in `switches.js`.
Cost: one extra read of the diff at ship and merge; no new agent or CI run.
Changeability: the rows live in `scripts/checks/hotfix.js`; the size is config; each tip is one row in `offers.js`.
Loop: opens at the question, closes at the merge; a red or refused hotfix shows on the story like any pull request.

## Rollout

No config or state format change. An older pinned copy ignores the `Hotfix` lines and behaves as before. Undo: revert the part.

## Contract

| Item | State |
|---|---|
| Pull request lines `Hotfix cause:`, `Hotfix fix:`, `Hotfix test:` | new |
| `Not a hotfix: <row>. Remove the Hotfix lines and take the full way.` | new, ship and merge |
| `trickster story tip nightRun\|speed\|autoMerge\|autoLook` | new; prints the tip or nothing, never fails; an agent gets nothing |
| `offered` record with `{ moment: <name> }` for a first time | new data, same kind |
| `Undeclared change:` warning and refusal lines | kept |

## Test plan

Journey hotfix (`test/ship/hotfix.test.js`):
  1. A fix story with one small code change, a test first and three lines ships with no spec → pull request opened; merge passes with the review.

Journey not a hotfix (`test/ship/hotfix.test.js`):
  1. Refused: two code files; 21 lines; a removed test line; a guarded path; a secret or permission file name; a new file; a missing line; a cause naming another file; `tinyMaxLines` 0 → the row is named, nothing pushed.
  2. Refused at merge: a commit that breaks a row is added after the ship → merge names it.
  3. Refused: the branch raises `tinyMaxLines` in its own config → the base's value counts.

Journey claimed folder (`test/ship/hotfix.test.js`):
  1. Another story claims the folder and the trial merge is clean → warning, ships.
  2. Refused: a conflict, or the same diff without the lines → the undeclared refusal of today.

Journey tips (`test/unit/offers.test.js`):
  1. The first `story tip nightRun` prints nothing; the second prints the text; the third nothing.
  2. No tip once the setting is on or was ever set; `speed` none when already turbo; an agent gets none.

Rules (unit tests, `test/unit/hotfix.test.js`): each row of value 5, its edge (exactly 20 lines passes), a renamed file, an unread base.

Part 2 is rule text: no test; `trickster doctor --audit` clean, and one real run of the question in a fresh project.

Test files: `test/ship/hotfix.test.js`, `test/unit/hotfix.test.js`, `test/unit/offers.test.js`.

## Open questions, decided

The owner answered none tonight; each took the recommended option.

| Question | Taken | Why |
|---|---|---|
| Size of "one place"? | one code file, `tinyMaxLines` lines | the existing limit for tiny changes, no new setting |
| Who builds it? | main conversation, no card | smallest way; no card save that asks for a spec |
| How is the file declared (#1315)? | the `Hotfix cause:` line | one line, checked against the diff |
| Should ship also demand a spec from other fixes? | no | not asked for; a later story if wanted |
| Data loss and money? | rule and reviewer | no script reads that from a diff |
| Hotfix question only from the second time, like tips? | no, every time | "It asks each time at first" |
| How is a moment noticed? | trickster judges the message | works in any language; a word list does not |
| "Stop asking" about work questions? | no tip | no one setting answers it |
| Name clash with the `/hotfix` command for live bugs? | keep the agreed word, leave the command | renaming was not asked |

## Status

- Done: draft spec, from reading the code.
- Next: critic, then the owner's yes; then part 1's failing tests.
- Not tried: no command of this spec was run; `trickster work turbo` from the words "turbo mode"; `check --light` recording the test-first fact for a main-conversation fix outside Light (read in `scripts/checks/cheap-gates.js`).
