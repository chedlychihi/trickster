<!-- template: spec v4 -->
# First check green: nine of ten pull requests pass at the first try (#1282)

Feature: a pull request opens only when its check is green, and tests that read the whole project run before the push.
Targets: none (no screen changes).
Goal: an opened pull request is green, at least 9 of 10 times; and more builders are right at their first check, from 55 % to about 67 %.
Who: any user whose project has tests and a GitHub check. Notifications: none. Settings: none new.
Reuse: the draft check on GitHub (`check-github.js`), the quick check (`check --mechanical`), `testLane` and `runLane` as `runRows` uses them, the rows in `runs.jsonl`, the recap.
Not included:
- Fewer or other tests on GitHub: the pull request still runs everything.
- A whole test run on the user's PC.
- Running a red check again until it is green.
- Projects whose tests are not `.test.js` files run by `node --test`: they get part B, not part A.
- Naming the old tests a change breaks (34 of the 59 reds): a story after the release, see Alternatives.
Grouped in: #1259 (tests that count or list things run only with their own group): part A answers it.

**The user, 24-12**: "goal is opened prs first check are reliable and 90 percent should be green"; to the play-back: "yes, before release, first fix first"; then: "Those findings should go into trickster test maintenance and shipping".
**Concept**: first-pass yield (how much is right at the first try), reached by shifting left (the same check, earlier).

## Today, measured 24-12
| The last 130 pull requests | Green at the first check |
|---|---|
| All, a draft's check counted too | 71 of 130 (55 %) |
| First checked as a draft, then opened | 8 of 8 |
| Opened directly | 69 of 120 |

- The draft came for builders on 24-12 (#1260). The ship still opens directly when the head has no green check, and takes a red draft out of draft.
- In 55 of the 59 reds a test broke that the branch had not changed: 21 times only tests that read the whole project, 34 times an old test of a touched part.
- Twelve such tests together take 17 s on this PC. They would have stopped 15 of the 59 whole, and made 16 more less red.

## Use cases
- Opens a pull request and trusts that it is green → Spec value 3
- Ships a branch no builder checked, for example a text by hand → Spec value 3
- Has checks that GitHub cannot run right now → Spec value 3
- Changes a rule text and breaks a size limit three folders away → Spec value 1
- Adds a test that reads all files, wants it early for everybody → Spec value 2
- Wants to know whether builders get better → Spec value 4

## User journeys
First and daily:
- 1. A builder changes a skill text 2. the end check runs the early tests 3. it names the broken one and how to run it 4. nothing red is pushed. → test: early-tests
- 1. A branch without a check is shipped 2. its pull request appears as a draft, reviews start as today 3. the check is green and it opens by itself. → test: opens-green
- 1. The user reads the recap 2. it says how many were right at the first check. → test: first-try-line
Failure and recovery:
- 1. The check is red 2. the pull request stays a draft, the ci-fixer is called as today 3. the repaired commit is green and it opens. → test: opens-green
- 1. The PC is busy, the early tests do not finish 2. a note says GitHub runs them, the push goes on. → test: early-tests
Another person or machine: none: a mark stands in the test file, a teammate gets it with git
Leaving and off:
- 1. The mark is taken out of a file 2. it runs only with its group again. → test: early-tests

## Spec values
**Part A: tests that read the whole project run before every push**

1. **Early tests run on this PC before the push**, in the end check and in a ship without a green check at the head; also when the end check runs on GitHub. That is the one exception to "no test runs here" (#1260), about 20 s for trickster itself.
   - When: the branch changed any file. After the quick check's own rows, through `testLane` and `runLane` as `runRows` does: the approved runner, `maxMemory`, no heavy-job slot.
   - A red stops the push: `early: test/unit/budgets.test.js "<test name>"`, then `fix: trickster tests run test/unit/budgets.test.js`. At most 5 named, then `+n more`.
   - Red on the base too: a note, no stop; the base is looked at only after a red, once per base commit.
   - `timeoutMinutes: 1`. Ended by `timeout` or `memory`, or no approved runner: `early: not finished here, GitHub runs them`, no stop.
   - Once per commit: the ship after a green end check does not repeat it, they run again after a base merge that changed any file.
   - A project without marked files: no line, nothing runs.
2. **A mark makes a test early**: a comment in its first 5 lines that starts with `early:` and says why (`// early: reads every skill`). For a test that reads the project itself.
   - The first marks: `budgets`, `lane-folders`, `workflow-map`, `docs-neutral`, `lanes-fixture-cleanup`, `helper-reach`, `git-starts-rules` (all `test/unit/`), `phase4b-docs`, `phase4b-docs-targets`, `phase1-neutral`, `fewer-tokens` (`test/docs/`), `story-outside-writers` (`test/lib/`), `slim-package` (`test/install/`).
   - All together stay under 30 s on a quiet PC, measured when a mark is added; `update-own-migration` (130 s) stays with its group.

**Part B: a pull request opens green**

3. **A pull request is a draft until its check is green** (`prGate.ci: github`). The ship does not wait: it ends as fast as today and links the draft to its story.

   | When | What happens |
   |---|---|
   | The ship, a green GitHub check at the pushed commit | opens it, as today |
   | The ship, no such check, or a red one | makes or keeps the draft; last line `draft until its check is green` |
   | Whoever reads that commit's run as green first (the watch, `next`, `merge`, `merge --auto`) | opens it: `PR 660 opened: its check is green` |
   | The run is red | stays a draft; ci-fixer as today, its push starts the next run |

   - A draft waits for its check only when its last green ship row says `draft` and nothing saw it open since; any other draft is left alone until a new ship. A waiting one is named by `next` and the train; it ends no watch and the watch does not print it (#1375). A moved branch (ship again) the watch does name.
   - Green: a row with `on: github` and `status: green` at that commit (one with `part` counts, one from this PC never does), or the green required checks of that commit on GitHub.
   - A project that asks for more systems on an open pull request than on a draft: the ship sets the full-check label on the draft at once, so nothing runs a second time after the opening.
   - Reviews, the merge gates and the steps treat a shipped draft like an open pull request. A draft that was never shipped stays what it is today.
   - Stays open: a pull request that is already open, whatever its next commit does. As today: other routes, the first install (no config on the base), a hotfix into the live branch, the merge train's own draft.
   - Opening fails: one line, the next reader tries again. Opened already: no second call.

**Part C: the number**

4. **The recap has one line**: `Right at the first full check: 14 of the last 20 stories (70 %)`. Counted per branch: the first row with `on: github`, no part open at that moment (`openPart`), and a green or red answer from GitHub. Not counted: a stop before the push, no answer.
   - For that `check-github.js` also stores `partsOpen` and the red tests by name. The number starts with this version; fewer than 5: no line.
   - Under 60 % of the last 20 the weekly retro gets one finding: the rate and the 3 tests that broke most often, with their file where the log shows one.

**Part D: the rules of the product, only what is new**

5. **Test upkeep** (rule `test-quality`): a test that reads the whole project carries `early:`; one text or number has one test that checks it.
6. **Shipping** (skills `ship-a-branch`, `ci-failure`): a pull request opens green, never by hand around the ship, except a hotfix (skill `hotfix`); a whole-project test that was red after a push gets its mark in the same fix round.

## Touches
**Files and callers**:
- A: new `scripts/checks/early-tests.js`; `scripts/lanes/end-check.js`; `scripts/ship/ship.js`; one comment line in the 13 files of value 2, among them `test/docs/phase4b-docs.test.js` (held by #1273 too: the mark only)
- B: `scripts/ship/ship.js`, `scripts/ship/merge.js`; new `scripts/ship/opens-green.js`; `scripts/story/watch-results.js` (held by #1273 too: one call only), scripts/story/orchestrate.js, scripts/story/needs-you.js, `scripts/story/agents-cli.js` (held by #1273 too: one call, the watch names a waiting draft)
- C: new `scripts/story/first-try.js`; `scripts/lanes/check-github.js`, `scripts/lanes/check-github-wait.js`; scripts/story/recap.js, scripts/story/retro-lenses.js
- D: `rules/test-quality.md`, skills/ship-a-branch/SKILL.md, skills/ci-failure/SKILL.md

**Texts**: docs/checks.md; new `docs/changes/1282-first-check-green.md`.
**Gone or changed**: changed `is a draft: ship it first` (B)
**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/merge/builder-check-github.test.js` | update | a ship without a green check keeps the draft; merge refuses only a draft that was never shipped | B |

**Lanes**: unit, ship, merge, story, docs. **Build items**: 6. **Route**: risky (the ship decides when a pull request opens; tests start on the PC).
**Threat model**: a sloppy agent. Bug classes: opened on the check of another commit, a draft nobody opens, a red read as no answer, a push stopped by main's own red.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Tests that read the whole project run before every push (values 1, 2) | 2 |
| B | A pull request opens green (value 3): the ship, and the reader of the green run | 2 |
| C | The number (value 4) | 1 |
| D | The rules of the product (values 5, 6) | 1 |

## Alternatives and non-goals

| Question | Tune | Another way | Drop it | Taken |
|---|---|---|---|---|
| Opened green | ask builders to check first | mark a red pull request | count only, change nothing | draft until green, opened by whoever reads the green. The ship waiting for the check was tried on paper: new waits, retries and exit codes |
| Whole-project tests | more rows by name in the quick check | a group of its own in the config | leave them to GitHub | a mark in the test file: the next one needs no change to trickster |
| Old tests of a touched part | search by file and text, tried: 37 of 71 found, 200 of 785 named each time | every group on this PC: refused by the user | leave them to the draft's check | the draft's check; naming them is a story after the release |

- That later story first tries Node's coverage record on the broken tests of the 10 newest pull requests; under 3 of 4 named it stops there.
- Shaky tests: `scripts/lanes/history.js` already reports a test that is red and then green on the same content.

## Design probe
Relies on it: Yes: every builder's last check.
Uncovered: An old test of a touched part still costs its builder one round on the draft → Not included.
General form: A check whose result can be known earlier runs earlier.
Wins: An open pull request can be trusted; no round on GitHub for a text that stands twice.
Cost: about 20 s before each push of trickster itself; no wait is added.
Loop: a push opens it; a green check opens the pull request; a draft nobody opened is named by `next`, builders who do not get better by the recap's number and the retro's finding
Changeability: The mark stands in each test; the limits in one file.

## Rollout
- No setting, no migration. Nothing changes in a project until a test carries the mark; `/trickster:setup` does not add marks.

## Contract
- New mark `early:` in a test file. New lines: `early: …` of the end check and the ship, `Right at the first full check: …` of the recap. GitHub check rows add `partsOpen`, an `answer` only for an answered run, and `red` with test names and files when logged. New finding of the retro.

## Test plan
Journey early-tests (`test/unit/early-tests.test.js`):
  1. a marked red file → the push stops, the test and its fix are named; green, or the mark gone → it goes on; the same commit → not run again
  2. a hanging one, or no approved runner → the note, no stop
Journey opens-green (`test/ship/opens-green.test.js`, a stand-in for gh):
  3. no check at the commit → draft, linked, exit 0; the run read green, by the watch and by merge → opened once; a green one at the ship → opened at once
  4. red, or green at another commit or from this PC → stays a draft; an open one stays open; a draft never shipped is refused by merge; opening fails → the next reader opens it
Journey first-try-line (`test/story/first-try-line.test.js`):
  5. 20 stories, with stops before the push, open parts and no answers among them → the line; 4 → none; 11 of 20 → the finding with the 3 files
First real run: this branch's own ship. Then the next 10 pull requests: at least 9 opened green, 6 or 7 right at the first check; under 5, part A is looked at again.

## Status
- 24-12: written after the user's yes; critic at e997a31a, 8 findings; the ship's hole found after it by measuring the opened pull requests. Next: the builder's read, tests.
- 24-12: tests first: e847ceb62
- 24-12: built: Codex, then taken over by a builder; `slim-package` added as the 13th mark (13 together: 20 s); `docs/checks.md` left as is, it is over its size limit
- 24-12: implemented in the existing branch; local test execution is blocked by the clone's unapproved runner. The branch's real ship and the following ten PRs remain the rollout check.

## Critique
- 1 the 5 s limit drops the best tests: taken, 30 s together, any changed file
- 2 90 % not reachable with this: taken; part B reaches it for opened pull requests, the goal names both numbers
- 3 how an early test runs: taken, the exception to #1260 is named
- 4 the number is not in the rows: taken, two new fields
- 5 shaky tests: taken, dropped
- 6 the trial: taken, after the release
- 7 a search for unmarked tests: taken, a list instead
- 8 repeated rules, #1259: taken
- Builder's read at 9de4cf83, 5 findings on a ship that waits for the check: 1 (branches without a story), 2 (a red draft nobody opens) and 4 (who waits) fall away, the ship no longer waits
- Builder's read 3, what green means: taken
- Builder's read 5, small points in A and C, threat model, old tests: taken
Owner: recommended answers, unattended 24-12, values 72498483, main c45075bbb
