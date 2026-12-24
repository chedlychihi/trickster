<!-- template: spec v4 -->
# First check green: nine of ten pull requests pass at the first try (#1282)

Feature: a builder sees the old tests a change breaks before the first push, and trickster shows how often the first check is green.
Targets: none (no screen changes).
Goal: the first check of a pull request can be trusted, and 90 % of them are green.
Who: any user whose project has tests and a GitHub check. Notifications: none. Settings: none new.
Reuse: the quick check (`check --mechanical`), the end check, the old-tests search of a spec, the rows in `runs.jsonl`, the recap.
Not included:
- Fewer or other tests on GitHub: the pull request still runs everything.
- A whole test run on the user's PC.
- Running a red check again until it is green.

**The user, 24-12**: "goal is opened prs first check are reliable and 90 percent should be green"; to the play-back: "yes, before release, first fix first"; then: "Those findings should go into trickster test maintenance and shipping".
**Concept**: first-pass yield (how much is right at the first try), reached by shifting left (the same check, earlier).

## Today, measured 24-12
The last 130 pull requests: 71 green at the first check (55 %), 59 red.

| Red because of | Pull requests |
|---|---|
| Only tests that read the whole project (a text twice, a size limit, a name in a list) | 21 |
| An old test of a part the change touches | 34 |
| The branch's own tests, or something else | 4 |

- In 55 of 59 the broken test was one the branch had not changed. The builder's own check counts new and changed tests; the quick check knows 4 project-wide rules by name.
- Twelve of the project-wide test files together take 14 s on this PC.
- Naming the old tests by file name or changed text, tried on 34 of the red ones: 37 of 71 broken test files found, by naming 200 of 785 each time. Not good enough to build.

## Use cases
- Changes a rule text and breaks a size limit three folders away → Spec value 1
- Adds a test that reads all files, wants it to run early for everybody → Spec value 2
- Has a project in another language or without such tests → Spec value 1
- Ships and wants to know whether the first check can be trusted → Spec value 3
- Sees a test fail and pass without a change → Spec value 4
- Changes a function that forty old tests go through → Spec value 5

## User journeys
First and daily:
- 1. A builder changes a skill text 2. the end check runs the project-wide tests first 3. it names the broken one and how to run it 4. nothing red is pushed. → test: early-tests
- 1. The user reads the recap 2. it says "First check green: 9 of the last 10". → test: first-pass-line
Failure and recovery:
- 1. An early test hangs 2. it is stopped, named and the push stops. → test: early-tests
- 1. The rate stays under 90 % 2. the retro names the tests behind it. → test: first-pass-line
Another person or machine: none: a mark stands in the test file, a teammate gets it with git
Leaving and off:
- 1. The mark is taken out of a file 2. it runs only with its group again. → test: early-tests

## Spec values
**Part A: project-wide tests run before every push**

1. **An early test runs before the push, on this PC, whatever the profile's end check is.** The end check and the ship run all of them when the branch changed any file but those of `docs/specs/`, `docs/changes/` and pictures.
   - Place: inside the quick check, after its own rows; in one run of `node --test`, with the project's own environment names, 60 s for all. No heavy-job slot is taken.
   - A red stops the push: `early: test/unit/budgets.test.js "<test name>"`, then `fix: trickster tests run test/unit/budgets.test.js`. At most 5 named, then `+n more`.
   - Over 60 s: `early: stopped after 60 s, still running: <file>`, a red too.
   - A green result counts for the same commit: the ship after a green end check does not repeat it.
   - Red on the base as well (same test, checked once per base commit): a note, no stop.
   - A project without marked files: one word in no output, nothing runs.
2. **A mark makes a test early**: a comment line in its first 5 lines that starts with `early:` and says why (`// early: reads every skill`). The mark is for a test that reads the project itself, starts no server and takes under 5 s.
   - Trickster's own: the test files that were such a red in the last 130 pull requests, and those that read every file of a folder and hold the limits.
   - A test checks it: a marked file that takes over 5 s on GitHub, or an unmarked one that lists the files of `skills/`, `rules/`, `agents/`, `docs/` or `scripts/`, is named with its fix.

**Part B: the number, and what is not reliable**

3. **The recap has one line**: `First check green: 18 of the last 20 pull requests (90 %)`. Counted is the first GitHub check of a story's branch once no part is open; a draft counts, a check for one part does not. Fewer than 5: no line.
   - Under 90 % of the last 20 the weekly retro gets one finding: the rate and the 3 test files that broke most, with the pull requests.
4. **A shaky test is known.** A test that was red and then green on the same commit, or after a commit that changed neither a script nor a test, is written down with both runs. The retro names it from the second time on; the ship and `trickster next` never offer to run a check again for it.

**Part C: the old tests a change goes through, first a trial**

5. **A trial decides whether it is built.** On GitHub each test file runs once with Node's own coverage record; from it a table is made: which test file ran which function. Then the 34 pull requests are asked: which tests would it have named for their changed functions?

   | Result | Then |
   |---|---|
   | At least 3 of 4 broken test files named, at most 60 named in the middle case | its own spec: the end check runs the named ones first, on GitHub |
   | Less | the table is dropped, the numbers stand here, and part D's rules stay the way |

**Part D: the rules of the product**

6. **Test upkeep** (rule `test-quality`, agents test-writer and builder): a test that reads the whole project carries the mark; one text or number has one test that checks it, others read it from the source; a change that breaks an old test decides update, merge or drop by the spec's `**Old tests**` table, never by loosening the check.
7. **Shipping** (skill `ship-a-branch`, `ci-failure`): the first check is meant to be green; a red one names its class (project-wide, old test, own test, shaky) in the hand-off, so that the retro can count it. A project-wide red after a push means a missing mark: the ci-fixer adds it in the same round.

## Touches
**Files and callers**:
- A: new `scripts/checks/early-tests.js`; `scripts/checks/mechanical.js`; `scripts/lanes/end-check.js`; the marked test files (one comment line each)
- B: new `scripts/story/first-pass.js`; `scripts/story/recap.js`; `scripts/story/retro-lenses.js`; `scripts/lanes/check-github.js`
- C: a trial script in the hand-off folder, nothing shipped
- D: `rules/test-quality.md`, skills/ship-a-branch/SKILL.md, skills/ci-failure/SKILL.md, agents/test-writer.md, agents/builder.md, agents/ci-fixer.md

**Texts**: docs/checks.md; new `docs/changes/1282-first-check-green.md`.
**Gone or changed**: none: the quick check and the recap keep their lines and get one more
**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|

**Lanes**: unit, story, docs. **Build items**: 5. **Route**: normal (runs the project's own tests, as the end check does today).

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Project-wide tests run before every push (values 1, 2) | 2 |
| B | The number and the shaky tests (values 3, 4) | 1 |
| C | The trial (value 5) | 1 |
| D | The rules of the product (values 6, 7) | 1 |

Order: A, D, B, C.

Loop: a push opens it; a green first check closes it; the recap's number and the retro's finding show when it does not work.

## Alternatives and non-goals

| Question | Tune | Another way | Drop it | Taken |
|---|---|---|---|---|
| Project-wide reds | more rows by name in the quick check | a group of its own in the config | leave them to GitHub | a mark in the test file: the next one is covered without a change to trickster |
| Old tests | search by file and text: half found | every group on this PC: load, refused by the user | leave them to GitHub | a trial of a better source, then decide |
| The number | count only after the draft | count every run | no number | the first whole check, a draft too: else the reds are only hidden |

## Design probe
Relies on it: Yes: every builder's last check.
Uncovered: An old test that breaks and reads neither the whole project nor a changed function, for example a time limit → value 4.
General form: A check whose result can be known earlier runs earlier.
Wins: No waiting for GitHub to learn about a text that stands twice.
Cost: about 15 s before each push of trickster itself; nothing in a project without marks.
Changeability: The mark stands in each test; the limits in one file.

## Rollout
- No setting, no migration. Nothing changes in a project until a test carries the mark; `/trickster:setup` does not add marks.

## Contract
- New mark `early:` in a test file. New lines: `early: …` of the end check and the ship, `First check green: …` of the recap. New finding of the retro.

## Test plan
Journey early-tests (`test/unit/early-tests.test.js`):
  1. a marked red file → the push stops, the test and its fix are named; green, or the mark gone → it goes on
  2. a hanging one → stopped at the limit and named; red on the base too → a note
Journey first-pass-line (`test/story/first-pass-line.test.js`):
  3. 20 stories with first checks, drafts and parts among them → the line; 4 → none; 17 of 20 → the retro's finding with the 3 files
  4. red then green on one commit → shaky, named from the second time
Rule (`test/unit/early-marks.test.js`): an unmarked test that reads a whole folder → named
First real run: this branch's own end check, then the rate over the next 10 pull requests against the 55 % of today.

## Status
- 24-12: written after the user's yes; next: its critic.

## Critique
