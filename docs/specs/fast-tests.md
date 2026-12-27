<!-- template: spec v4 -->
# Fast tests by design: split lanes in CI, fewer git starts, and slow tests that name their cause (story #916, part 3 of #909)

Replaced: value 2 (the hand-set numbers of parts) by [even-test-groups](even-test-groups.md) (#1269).

Feature: CI runs a long lane in several jobs at once, trickster's most frequent git questions are asked once instead of several times, and a test file found slow comes with its likely cause and a proposed fix, in every project.
Goal: the owner, 12-12: one more speed round on Windows (15 min), and what we learned becomes part of trickster's core. Measured 12-12, run 49016123066: the Windows run takes 47 min; merge 46.6, unit 27.6, install 14.7, story 13.8, ship 10.3.
  Who starts git in `test/ci-route-merge.test.js` (35 tests): the tests 1,251 times, trickster 3,404 times in 97 processes. 946 of those read the work mode one setting at a time, 430 fingerprint the source, 309 look up the main folder.
Who: everyone who waits for CI or runs a trickster command; an agent that writes tests; the owner, who gets the proposal.
Flow:
  1. CI plans its lanes → a lane with parts becomes several jobs; the result is green only when every one is.
  2. A command asks for the work mode, the main folder or the source → one git call answers what took several.
  3. A check finds a test file slow three times in a row, as today → at Batch done that file runs once more, alone, and is measured.
  4. The punch list's line names the cause and one fix → the owner takes it into a batch, or not.
Who can do what: anyone reads the measure; a project's parts are in its config, for CI and everybody the same.
Created / changed: `lanes[].parts` in the config; one line per slow file on the story `Punch list: tests`.
Ends / cleanup: the measure's trace folder is removed at its end, also when it fails.
Settings: `lanes[].parts` (value 1), `tests.slowFileSeconds` and `tests.onFinding` (today's).
Notifications: the punch list's line, as today.
Reuse: `expandLane` in `scripts/lanes/globs.js` (the lane's file list), the CI matrix over lane names, `readRefs` in `scripts/story/view.js` (all branches in one call, with its fallback before git 2.41), `scripts/lanes/history.js` (slow findings, #704).
Not included: a memory of git answers across questions (measured: little to gain outside the mode, and a risk for the merge checks); deleting one-time tests (#869 stays its own story); splitting a lane on a local run; a check that turns red for a slow test.
Open questions: none.

## Use cases

- The owner wants a Windows result within a quarter of an hour when a merge reaches main → Spec value 1
- The owner wants a merge and the batch's start to answer sooner when the PC is busy → Spec value 3
- A project's owner wants to know why a test file is slow when trickster reports it → Spec value 5
- An agent wants to write a test that stays fast on Windows when it tests git work → Spec value 7

## User journeys

First and daily:
- 1. CI plans a lane with 5 parts 2. five jobs run 3. every test file ran in exactly one 4. the result is green → test: lane-parts
- 1. a command reads the work mode 2. git is started once 3. the answer is the same as before → test: git-starts
- 1. a file is slow three times 2. Batch done measures it 3. the punch list names cause and fix → test: slow-cause
Failure and recovery:
- 1. one part is red 2. the result check is red and the job's name says which part → test: lane-parts
- 1. the measuring run fails or passes its limit 2. the line says so and keeps today's text → test: slow-cause
Another person or machine:
- 1. another session starts Away while a command runs 2. the next question about the mode sees it → test: git-starts
- 1. a teammate's older trickster meets the new key 2. it names the key and the update command, as for any new key → test: lane-parts
Leaving and off:
- 1. `parts` is removed 2. the lane is one job with today's name → test: lane-parts

## Spec values

1. `lanes[].parts: <n>`, 1 to 8, default 1, only for a lane with `testGlob`. The CI plan prints one name per part (`merge.1of5` to `merge.5of5`) in today's list, so the workflow file stays as it is and the job is called `lane merge.2of5 (windows-latest)`. Both systems get the same parts.
   `trickster check --lane merge.2of5` runs every fifth file of the sorted list, from the second on. More parts than files: as many parts as files. A lane that really has such a name wins over a part. Approval belongs to the whole lane, as today. A local `check` runs the lane whole.
2. This repository: merge 5, unit 3, install 2. Estimated longest Windows job: story with 14 min; the whole run just under 15. The code merges first; the numbers follow in a second PR once that version is installed, because the installed copy refuses an unknown key.
   After it the Windows run on main is measured: over 15 min, the longest lane gets one more part.
3. Fewer git starts, the same answers:
   - the work mode (`scripts/lib/workflow-mode.js`): each question reads all `trickster.*` settings with one call, and reads them anew for the next question; after a write of its own it reads again;
   - the main folder (`gitCommonDir`): once per process and folder, it cannot move while a command runs; a failed read is not kept;
   - the source's fingerprint (`gitRead`): commit, branch, untracked files and status from one `git status` call, the file list from a second, instead of five; the fingerprint keeps its value, so no saved green or approval is lost;
   - the batch's start (`gather` in `scripts/story/orchestrate.js`): all branches in one call through `readRefs` (61 branches here: about 3 s → 0.1 s), one by one when git is too old.
4. Target: in `test/ci-route-merge.test.js` trickster starts git at most 2,400 times instead of 3,404. A test counts the starts of one mode question (1) and one fingerprint (2) and refuses more.
5. The cause: `trickster tests why <file>` runs one test file alone and prints its time, its number of tests, its 3 slowest tests, the git starts ("at least <n>": a child with an emptied environment is not seen) and their time, then one cause with one fix, the first that fits:
   - one test over half of the time → its name, "look at this test first";
   - git over 40% of the time → the three most frequent git commands; with more than two `init` or `clone`: "build the sample repository once per file and copy it", else "ask git less often";
   - more than 10 tests, none over a quarter of the time → "split the file";
   - else "no clear cause". It works for lanes on Node's runner and says so for others. It changes nothing.
6. When: at Batch done, for each new slow finding, the 3 longest, one after the other, in the background, each taking a heavy slot and the lane's time limit. The cause goes on the finding's line. `tests.onFinding` `"report"` or `"off"`: nothing runs by itself.
7. The rules for every project, in `rules/test-quality.md`, one line each: a sample repository is built once per file and copied; a test asks git in one call for what one call can tell, and starts no program it does not need; a file near its time limit is split before it meets it;
   a limit comes from a measured run on the slowest system; a child runs outside the checkout. The test-writer and the card-reviewer read that rule today.
8. Order, each its own PR: part 1 values 1 and 2 (code, then the numbers), part 2 values 3 and 4, part 3 values 5 to 7.

## Touches

**Files and callers**: part 1: `scripts/lanes/globs.js`, `scripts/lanes/plan-line.js`, `scripts/lanes/plan.js` (`--lane`), `scripts/lib/config.js` (the key), then `trickster.config.json`. Part 2: `scripts/lib/workflow-mode.js` (its callers in scripts, hooks and bin keep their calls), `scripts/lib/main-checkout.js`, `scripts/lib/source.js`, `scripts/story/orchestrate.js`, `scripts/story/view.js` (export `readRefs`).
  Part 3: new `scripts/lanes/why.js`, `why-run.js`, `why-trace.js`, `why-reporter.js` and `why-cause.js` in `scripts/lanes/`, `scripts/lanes/history.js`, `scripts/lanes/globs.js`, `scripts/story/cli-cards.js` (Batch done), `bin/trickster.js`, `skills/orchestrate/batch.md`, `rules/test-quality.md`, `docs/checks.md`. `scripts/lib/config.js`, `scripts/lanes/check.js` and `bin/trickster.js` are near 260 lines: new code goes to its own file.
**Old tests**: the tests of the plan line, the lane globs, the work mode, the source fingerprint and the orchestrate view, by grep at build time.
**Lanes**: merge, ship, story, lib, unit, install, docs.
**Build items**: 3 in part 1, 4 in part 2, 3 in part 3.
**In flight**: after #900; #894, #855 and #892 touch other parts of `scripts/story`.

## Alternatives and non-goals

A memory of all git answers per command (the first draft): 803 of 3,404 starts repeat a question, but three quarters of them are the work mode, which value 3 solves without a memory; a merge check must ask again. A split by recorded times: a new file to keep current; by position the three slowest merge files already land in three different parts of five.
Parts as a flag and a new workflow text: every project would have to renew its workflow. Splitting the big test files first: more work for the same minutes. A check that refuses slow new tests: declined by the owner 12-12.

## Design probe

Uncovered: a new slow file lands beside another slow one → the measured run shows it; one more part, or the file is split
General form: a lane is a list of files; a part is every n-th of them
Wins: Windows from 47 to about 15 min, pull requests from about 7 to about 4; about a third fewer git starts by trickster in a merge.
Cost: 7 more CI jobs per system; at most 3 test files run again per batch.
Changeability: the parts are one number per lane; a cause is one line in a table.

## Rollout

`parts` is optional, no format step, no new workflow text. #740 and #709 close with part 2; #869 stays open.

## Contract

New: `lanes[].parts`, lane names with `.<i>of<n>` for `check --lane` and in the plan, `trickster tests why`. Kept: the two result checks' names, the plan line's form, the source fingerprint, today's findings.

## Test plan

Journey lane-parts (`test/journeys/lane-parts.test.js`):
  1. A lane with 3 parts and 7 files → the plan names three, the three runs together run every file once
  2. One part red → its exit code is red; an approval of the lane covers its parts, a changed lane command none
  3. `parts` 0, 9, or without `testGlob` → refused naming the key; 5 parts for 2 files → two; no `parts` → today's name; a lane really named `x.1of2` → that lane
Journey git-starts (`test/journeys/git-starts.test.js`):
  1. One question about the mode → one git start; Normal, Night, Away with and without an end → today's answers
  2. Away set by another process between two questions → the second sees it
  3. A fingerprint → two git starts, the same value as the old way for a clean, changed, renamed and untracked file and a detached head
  4. The batch's start with 30 branches → one call; a git without `ahead-behind` → the same numbers
Journey slow-cause (`test/journeys/slow-cause.test.js`):
  1. A file with many `git init`, one with a single long test, one with many even tests → cause and fix of value 5
  2. Four new findings at Batch done → the 3 longest measured, one line each; a run over its limit → the line says so; `report` and `off` → none
Rules (unit tests): an empty setting counts as present; a value with a line break is read right; a folder outside git is not remembered.
First real run: part 1, the Windows run on main after the numbers; part 2, one real merge and one batch start with the git starts counted; part 3, `tests why` on the two slowest files.

## Critique

Scope round 12-12: 15 minutes; trickster itself first; measure and propose, never refuse; #740, #709 and #869 join.
Owner 12-12, after the first numbers: split `install` too.
Critic: spec-reviewer 12-12 at 2ef113af, 8 findings:
- older copies refuse the new key → Spec value 2, two PRs
- the split's numbers did not add up → Spec value 2, 5, 3 and 2 parts, then measured
- the split clashes with approval and the workflow → Spec value 1, parts are names in the plan
- a memory with a list of writers cannot be enforced → removed; Spec value 3 instead
- nobody measured who starts git → Goal, Spec value 4
- counting misses some children → Spec value 5, "at least"
- deleting one-time tests is risky → Not included
- a missing skill, file size limits, vague wording → Reuse, Touches, Spec values 5 and 6
Owner: agreed 12-12, values 28ed7bd5
Checked: 13-12 at main ecede1505, Values 5 to 7 rest on scripts/lanes/history.js, which none of the three merges changes; #909 is this spec's own part 1, where a file's lane stays the whole lane; bin/trickster.js has 248 of 260 lines, enough for one command line; #894 touches only the batch start.

## Status
agreed 12-12. Parts 1 and 2 are stories #909, #915 and #914; part 3 (values 5 to 7) is #916: built on feature/a-916-slow-cause (`trickster tests why`, the Batch done background run, the rules). Git's share is taken from the tests' own time, without Node's start.
