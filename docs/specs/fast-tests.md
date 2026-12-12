<!-- template: spec v4 -->
# Fast tests by design: fewer program starts, split lanes in CI, and slow tests that name their cause (story #909)

Feature: trickster asks git far fewer times per command, CI runs a long lane in several parts at once, and a test file that is found slow comes with its likely cause and a proposed fix, in every project.
Goal: the owner, 12-12: one more speed round on Windows, and what we learned becomes part of trickster's core. Measured 12-12 (run 49016123066): Windows takes 47 min, its longest lane; merge 46.6, unit 27.6,
  install 14.7, story 13.8, ship 10.3 min. Ubuntu takes about 7. One merge test file (35 tests) starts git 5,819 times, 789 of its 1,329 s on a busy PC; 1,182 of the starts read one git setting, 859 resolve one name.
  The owner's goal: Windows in 15 min, trickster itself first, then the split.
Who: everyone who runs a trickster command or waits for CI; an agent that writes tests; the owner, who gets the proposal.
Flow:
  1. A command starts (merge, ship, check, the story list) → it reads git's settings and branch names once and reuses them until something it did changes them.
  2. CI plans its lanes → a lane with parts becomes several jobs at once; the result is green only when every part is.
  3. A check finds a test file slow three times in a row, as today → at Batch done that file runs once more and is measured.
  4. The note on the punch list names the cause and one fix → the owner takes it into a batch, or not.
Who can do what: anyone reads the measure; a project's parts and limits are in its config.
Created / changed: one cache in memory per command; `lanes[].parts` in the config; one line per slow file on the story `Punch list: tests`.
Ends / cleanup: the cache ends with the command; the measure's trace folder is removed at its end.
Settings: `lanes[].parts` (value 4), `tests.slowFileSeconds` and `tests.onFinding` (today's).
Notifications: the punch list's line, as today.
Reuse: `holdSource` in `scripts/lib/source.js` (one git read held for a check), `scripts/lanes/history.js` (slow and flaky findings, #704), the skill `test-audit`, `test/helpers/fixture-budget.js` (#711), the CI workflow made by `scripts/install/ci-workflow.js`.
Not included: dropping tests because they are slow; running the whole suite on Windows for each pull request; a check that turns red for a slow test.
Open questions: none from the scope round.

## Use cases

- The owner wants a Windows result within a quarter of an hour when a merge reaches main → Spec value 4
- The owner wants the story list and a merge to answer quickly when the PC is busy → Spec value 1
- A project's owner wants to know why a test file is slow when trickster reports it → Spec value 5
- An agent wants to write a test that stays fast on Windows when it tests git work → Spec value 7
- The owner wants old one-time tests gone when the change they proved is long done → Spec value 8

## User journeys

First and daily:
- 1. a merge runs 2. git's settings are read once 3. the result is the same as before → test: git-reads
- 1. CI plans a lane with 4 parts 2. four jobs run 3. every test file ran in exactly one 4. the result is green → test: lane-parts
- 1. a file is slow three times 2. Batch done measures it 3. the punch list names cause and fix → test: slow-cause
Failure and recovery:
- 1. a command changes a setting or a branch 2. the next read sees the new value → test: git-reads
- 1. one part is red or never ran 2. the lane and the result are red, the part is named → test: lane-parts
- 1. the measuring run fails or passes its time limit 2. the note says so and keeps today's line → test: slow-cause
Another person or machine:
- 1. another program moves a branch while a command runs 2. each safety read asks git again, as today → test: git-reads
Leaving and off:
- 1. `parts` is removed 2. the lane runs as one job → test: lane-parts

## Spec values

1. Git reads: one module, `scripts/lib/git-facts.js`, answers within one command, per repository folder: all settings from one `git config --list -z`, names to commits from one `for-each-ref`, and the top folder, git folder and current branch from one `rev-parse`.
   The story list takes every branch's commit and its distance to the base from one `for-each-ref` instead of two calls per branch.
2. What is never reused: a read that guards a change (the head before a merge or push, the state before a verdict counts, the source after a lane ran), and anything after a git command of the same process that writes (commit, merge, fetch,
   switch, branch, update-ref, config, worktree): that write empties the module's memory for its repository. A child process starts with none. In doubt a read asks git.
3. The target: `test/ci-route-merge.test.js` starts git at most 2,900 times (half of today), and no other test file starts it more often than today. A test counts the starts of one merge and refuses more than its budget; the budget is the measured number
   plus 10%, with the number and its date beside it.
4. Parts: `lanes[].parts: <n>` or `{ "windows": <n>, "ubuntu": <n> }`, 1 to 8, default 1. The CI plan makes one job per part (`lane merge 2/4 (windows-latest)`), each runs `trickster check --lane merge --part 2/4`. A lane run by Node's runner gets `--test-shard=2/4`; another runner
   names its own form in `lanes[].partArgs` (`["--shard={part}/{parts}"]`); without it `parts` is refused by the config check. The lane's result is green only when every planned part ran and is green. Locally a lane runs whole.
   This repository: merge 4 and unit 2 on Windows, set from the first measured run so that every job ends within 15 min.
5. The cause: `trickster tests why <file>` runs the file once, alone, and prints its time, its tests, its 3 slowest tests, the git starts and their share of the time, and one cause with one fix:
   - git over 40% of the time: the most frequent git commands, and "build the sample repository once per file and copy it" when `init` or `clone` runs more than twice, else "ask git less often";
   - no test over a quarter of the time and more than 10 tests: "split the file";
   - one test over half of the time: its name, "look at this test first";
   - else "no clear cause", with the numbers.
   It changes nothing and works for Node's runner; another runner gets the time and the git numbers from the lane's command with that file, when the lane names files.
6. When: at Batch done, for each new slow finding, at most 3 files a time, the longest first, in the background with the lane's time limit. The cause goes on the finding's line of the punch list. `tests.onFinding: "off"` or `"report"`: no run by itself.
7. The rules for every project, in `rules/test-quality.md`, one line each: a sample repository is built once per file and copied; a test starts no program it does not need, and asks git in one call for what one call can tell;
   a file that comes near its time limit is split before it meets it; a limit comes from a measured run on the slowest system; a child runs outside the checkout. The test-writer and the card-reviewer read that rule today.
8. One-time tests: a test that only proves a migration or one merge is marked in the spec's Test plan with `(one-time)` and in the test file with `// one-time: #<story>`. Batch done lists the marked tests whose story was merged at least 14 days ago; on the owner's yes one chore PR
   deletes them. Nothing is deleted by itself.
9. Order: part 1 values 1 to 3; part 2 value 4; part 3 values 5 to 8. Each is its own PR. After part 2 the Windows run on main is measured; over 15 min, the slowest job gets one more part or its slowest file is split.

## Touches

**Files and callers**: part 1: new `scripts/lib/git-facts.js`; `scripts/lib/workflow-mode.js`, `scripts/lib/source.js`, `scripts/ship/context.js`, `scripts/ship/story-branch.js`, `scripts/story/view.js` and the other readers by grep. Part 2: `scripts/install/ci-workflow.js`, `.github/workflows/trickster-ci.yml`,
  `scripts/lanes/plan.js`, `scripts/lanes/check.js`, the command `ci-verdict`, `scripts/ship/pr-checks.js`, `scripts/lib/config.js`, `trickster.config.json`. Part 3: new `scripts/lanes/why.js`, `scripts/lanes/history.js`, `bin/trickster.js`, `skills/test-audit/SKILL.md`, `skills/orchestrate/batch.md`, `rules/test-quality.md`, `rules/feature-spec.md`.
**Old tests**: the tests that hold the workflow's text, the lane names in pull request checks, and fake git scripts that count calls, by grep at build time.
**Lanes**: merge, ship, story, lib, unit, install, docs.
**Build items**: 3 in part 1, 4 in part 2, 4 in part 3.
**In flight**: after #900; #894, #855 and #892 change `scripts/story` files and skill texts, not the git readers.

## Alternatives and non-goals

Only splitting: quicker to do, but daily commands stay slow and CI uses more machines (the owner chose trickster first, 12-12). A check that refuses slow new tests: declined by the owner 12-12. A git library instead of the program: a dependency, and it behaves differently from the git people have.
A cache on disk between commands: it can be wrong after any git command somebody types.

## Design probe

Uncovered: a project whose slow tests start a database or a browser → the cause says "no clear cause" with the numbers
General form: the measure takes a list of programs to count; git is the first
Wins: Windows from 47 to about 15 min; every merge, ship and story list starts about half as many programs.
Cost: one extra run of at most 3 slow files per batch; up to 5 more CI jobs on Windows, on main and nightly only.
Changeability: parts are one number per lane; a cause is one line in a table.

## Rollout

`lanes[].parts` is optional, no format step. A project gets the new workflow text with its next update, as today. Stories #740, #709 and #869 are closed as parts of this one; the first candidate on #709, the story list, is in value 1.

## Contract

New: `lanes[].parts`, `lanes[].partArgs`, `check --part`, `trickster tests why`, the marks `(one-time)` and `// one-time: #<id>`. Kept: the names of the two result checks `check (ubuntu-latest)` and `check (windows-latest)`, today's findings and their limits.

## Test plan

Journey git-reads (`test/journeys/git-reads.test.js`):
  1. One merge in a sample repository → the same result and log as before, git started at most the budget
  2. A setting is changed, a branch is made, a fetch moves the base inside one command → the next read is new
  3. Another program moves the base between the review check and the merge → refused as today
Journey lane-parts (`test/journeys/lane-parts.test.js`):
  1. A lane with 3 parts → the plan names three jobs, every file runs in exactly one
  2. One part red, one part missing → the result check is red and names it
  3. `parts` without `partArgs` for another runner, 0 and 9 → refused naming the key; no `parts` → one job with today's name
Journey slow-cause (`test/journeys/slow-cause.test.js`):
  1. A file with many `git init`, one with a single long test, one with many even tests → the cause and fix of value 5
  2. Batch done with 4 new findings → the 3 longest are measured, one line each; a run over its limit → the line says so
  3. `onFinding` `report` and `off` → nothing runs by itself
Rules (unit tests): a write empties the memory of its own repository only; a setting with several values or a line break is read right; `// one-time` is listed after 14 days, not before.
First real run: part 1, three merges of this repository compared with the old version's log; part 2, the Windows run on main after the merge; part 3, `tests why` on the two slowest files.

## Critique

Scope round 12-12: 15 minutes; trickster itself first; measure and propose, never refuse; #740, #709 and #869 join.

Owner 12-12, after the first numbers: split `install` too. Merge 5 parts, unit 3, install 2.
Critic: spec-reviewer 12-12 at 2ef113af, 8 findings; not yet worked into the values above:
- a config key older copies do not know → code first, the numbers in a second PR
- the split clashes with lane approval and the plan's output → a part is a lane name the plan prints (`merge.2of5`), the paths are cut in `expandLane`; no `partArgs`, no new workflow text
- value 2 cannot be enforced by a list of writers → only named display reads may reuse an answer
- nothing shows who starts git → measured: `dev-pin-rewrite` has 294 starts by trickster in 33 processes, 4 of them repeated in one process; `ci-route-merge` follows, then values 1 to 3 are rewritten
- `gather` in `scripts/story/orchestrate.js` asks git per branch → reuse `readRefs`
- deleting one-time tests is risky → value 8 goes; the skill `test-audit` does not exist yet

## Status
draft 12-12, critic done. Next: the second measurement, values 1 to 8 rewritten, the owner's round.
