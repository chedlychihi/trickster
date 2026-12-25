<!-- template: spec v4 -->
# GitHub test groups split themselves by measured time (#1269)

Feature: On GitHub, each run decides from the last measured times how many jobs a test group gets. Nobody has to update a number.
Targets: none (no screen change).
Threat model: a sloppy agent. Bug classes: a test file that runs in no job or in two; two jobs of one run that disagree on the split; a missing answer from GitHub that makes a run red.
Goal: a pull request waits about 5 minutes for its tests instead of 7.6, also when tests are added.
Who: everyone who waits for a pull request, several times a day. Notifications: value 6.
Settings: new `prGate.profiles.<name>.ci.partMinutes`, default 3 (value 1); `lanes[].parts` stays, for a project that wants its own number.
Reuse: `partNames`, `readPart`, `partFiles` in `scripts/lanes/lane-parts.js` (names and split, unchanged); `ghJson` in `scripts/lib/gh.js`; `scripts/lanes/version-proof.js` as the example of reading a run. New: none exists for job times, `scripts/lanes/lane-times.js`.
Not included:
- Sharing the files of a group out by their own time: Alternatives, ways 1 and 1b.
- Local runs, the serial label and the one-job form: a group runs whole, as today.
- Measured times where runs on main are serial (check profile `quick`): value 3 applies to its pull requests.

**Root cause**: `lanes[].parts` is a guess written into the config once (495cd5d2, #915). Tests are added every day, and nothing compares it with the times GitHub keeps for every job.

| Measured 24-12 (GitHub's job times, full runs) | Number |
|---|---|
| A full run, 11 green ones since 23-12 22:50 | 6.6 to 9.1 min, middle 7.6 |
| `story`, one job, last three runs on main | 328, 428, 421 s |
| `merge`, 5 parts of nearly equal size, one run | 77 to 186 s |

## Use cases
- Waits for a pull request that touches the slowest group → Spec value 1
- Adds tests for weeks and changes no config → Spec value 2
- Installs trickster today, with no earlier run → Spec value 3
- Sends a pull request from a fork → Spec value 3
- Starts one red job again → Spec value 4
- Has set `parts` and wants to keep it → Spec value 5
- Asks why a run was slow → Spec value 6
- Updates a project that has the workflow file of today → Spec value 7
- Wants fewer jobs, to save paid minutes → Spec value 1

## User journeys
First and daily:
- 1. Runs on main end 2. the next pull request reads their times 3. `story` runs as three jobs, `ship` as two, `docs` as one 4. every test file ran once. → test: even-groups
Failure and recovery:
- 1. GitHub does not give the times 2. it is asked once more 3. big groups still get up to 4 jobs, and the run says why. → test: even-groups
- 1. One part is red 2. the user starts it again 3. it runs the same files. → test: even-groups
Another person or machine:
- 1. A fork's pull request, or a project with the workflow file of today 2. its pull requests are split the same way. → test: even-groups
Leaving and off:
- 1. A project sets `parts: 1` on a group, or `partMinutes: 0` for all 2. that group, or each group without `parts`, is one job. → test: even-groups

## Spec values
1. **How many jobs.** The plan job starts with one job per group. While a job would take over `partMinutes`, the group with the longest one gets one more. It stops at 8 jobs per group (today's limit), at as many as the group has files, and at 20 test jobs per system; 8 and 20 are fixed.
   - `partMinutes`: whole minutes, default 3, `0` = never split. It stands beside `ci.minutes` in the base branch's default check profile; a pull request cannot change its own.
   - 20 is what a free account may run at once ("Total concurrent jobs", docs.github.com/en/actions/reference/limits). It counts over all runs of the account, so two runs at the same time wait for each other, as today.
2. **Which times.** The runs on main (event `push`, then nightly) are read, newest first. For each group and system, the last 3 runs in which all its jobs are green count, also when another group was red there: the middle one, with two the longer, with one that one; with none the newest red one, a stopped job left out (#1276). A system that three pushes in a row did not run is looked for in the nightly runs. The time is the length of the step `Check one lane`, added up over the parts. Of the systems this run uses, the slowest known one counts.
3. **No times.** A failed question is asked once more. Reading stops 30 seconds after it began; a group without a time by then counts as not read.
   - A group without `parts`, without a time and with more than 20 test files gets up to 4 jobs, a smaller one gets 1. These come first inside the 20: the next job always goes to the group with the most files per job. So a project's first run splits too.
   - A missing time never fails the plan. One job would not do: on Windows `merge` needs 68 minutes (limit 60), `install` 33 (limit 30).
   - A fork's pull request reads the same runs and cannot change them: only runs of the repository itself count.
4. **A file is never lost.** Which files a part holds stays as today: every n-th file of the sorted list, computed in the job from the commit and its name (`story.2of3`) alone. The times decide only the n, once, in the plan job. A job started again keeps its name, so also its files. "Re-run all jobs" plans again and may choose another n, for all jobs together. A part above the number of files is refused: `T has 5 test files, no part 8 of 8`.
5. **A set `parts` is kept, exactly**: also 1, and also when it is slower. Its jobs count toward the 20. `trickster check --lane story.2of3` now also works for a group without `parts`.
6. **What it says.** The plan job prints per split group: `story: 3 jobs, 421 s, slowest part 190 s (run <id>)`. Two yellow notices can stand on the run's page:
   - on pull requests only: "`<group>`: its slowest part took over 5 minutes (<n> jobs)"; with a higher `partMinutes`, over that; with `0`, none;
   - with a token but no answer: `Test times not read (<why>)`. A first run shows none.
7. **The workflow file** gets one line: the token for the plan step of runs on main and at night. Pull requests have it already.
   - An existing project gets it with `trickster update --workflow`; the plain update names that command, as today.
   - Until then its pull requests are split by time, its runs on main by value 3. Their times are read all the same. Merge accepts the old text.
8. **The check a merge waits for keeps its name**, `check (ubuntu-latest)`; it is green only when every part is.
9. **This repository** removes its three numbers (`merge` 5, `install` 2, `unit` 4) after the version with values 1 to 8 is installed, together with the new workflow file.
10. **The older designs are replaced**: the numbers of `docs/specs/fast-tests.md`, value 2, and value 7 of `docs/specs/faster-changes.md` (`trickster tests balance`, `laneMinutes`; never built). It only printed advice; someone still had to change a number. Both specs get a line that points here.

## Touches
**Files and callers**: new `scripts/lanes/lane-times.js` (called by `planLine`); `scripts/lanes/plan-line.js:planLine` (called by `scripts/lanes/check.js`); `scripts/lanes/plan.js:partLane` (called by `makePlan`), which today refuses a part of a group without `parts`; `scripts/lanes/globs.js:expandLane` (the refusal of value 4); `scripts/lib/config-profiles.js` (`partMinutes`); `scripts/install/trickster-ci-parallel.template.yml`; a frozen copy of its text of today and its entry in `scripts/install/ci-workflow.js:historical` (called by `ci-file.js` and `scripts/ship/ci-workflow.js`).
**Texts**: `docs/checks.md`, the two older specs, `docs/changes/1269-even-groups.md`. Part B: `trickster.config.json`, `.github/workflows/trickster-ci.yml`.
**Gone or changed**: changed `lanes[].parts` (A); changed `trickster check --plan` (A)
**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/unit/lane-parts.test.js` | keep | small groups, no times: today's names; set numbers stay exact | A |
| `test/install/parallel-ci-jobs-plan.test.js` | keep | no token | A |
| `test/merge/one-proof-version.test.js` | keep | a version commit plans no jobs, before any time is read | A |
| `test/merge/no-lanes.test.js` | keep | a project without groups is still refused | A |
| `test/unit/config-base-fallback.test.js` | keep | the plan reads the base's config as before | A |
| `test/merge/ci-job-minutes.test.js` | update | `partMinutes` beside `ci.minutes`: accepted and refused values | A |
| `test/unit/one-proof-ci.test.js` | update | the token is in both plan steps; today's text stays accepted | A |
| `test/unit/ci-systems.test.js` | keep | accepts this repository's file as the newest or the one before | A |
| `test/merge/profile-proof-compare.test.js` | update | today's text is one of the accepted older ones | A |

**Lanes**: unit, install, merge, ship, lib, docs. **Build items**: 5. **Route**: risky (the workflow file, and which tests run).
**In flight**: "A finished step starts the next one" (#1256, PR #642) changes `docs/checks.md` and `scripts/lanes/check.js`; it merges first.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The plan reads the times and chooses the jobs; the setting; the workflow line; the texts | 4 |
| B | This repository drops its numbers and takes the new workflow file (small second pull request) | 1 |

## Alternatives and non-goals

| Way | From day one, on a fork | Same split in every job | Gain and code | Verdict |
|---|---|---|---|---|
| **2. The plan reads job times, chooses only the number** | yes: GitHub keeps them anyway | yes: the name holds it | 18 jobs, as today; one new file, one workflow line | **taken** |
| 1. Times of all files | no: needs storage | only if the plan hands out file lists | slowest job up to 80 s shorter; much code | no |
| 1b. The slowest files from main's logs, spread by the plan | yes, no storage | only if the plan hands out the list | up to about 55 s less; one more output and a workflow line | next step when the notice of value 6 shows |
| 3. A weight without storage | yes | yes | no better than today: agreement with the time (1 is perfect) 0.13 for file size, 0.31 for number of tests, over 91 slow files | no |
| 4. Fewer or quicker tests | yes | yes | `story` would have to lose half its work, and again with new tests | helps, does not replace it |

New numbers by hand: declined by the user, the same cause.

## Design probe
Relies on it: Yes: every pull request of every project on the GitHub route.
Uncovered: A group that grows at once is split only after two runs on main show it.
General form: A number that a machine can measure is measured, not configured.
Wins: About 2.5 minutes less per pull request; three hand-set numbers go.
Loop: Runs on main open it, the next plan closes it by reading their times. The notice "slowest part took over 5 minutes" on the pull request's page tells whoever waits that splitting is no longer enough.
Cost: 5 to 9 short questions to GitHub per plan, up to 18 when a group is new or a system runs only at night, at most 30 seconds. Paid minutes of a full run here: 52 before, 51 after (each job rounded up, parts taken as even).
Changeability: The length is a setting; 20, 8, 4 and the choice of runs sit at the top of `scripts/lanes/lane-times.js`.

## Rollout
- Part A with the next version. The plan and the test jobs each fetch the newest allowed version; if one appears between them, the split is the same, because value 4 changes no file list.
- Part B after that version is installed: the installed copy judges the workflow text at the merge.
- No format step: `partMinutes` is optional, as `ci.minutes` is. Once a project sets it, an older trickster refuses the config and names the key.

| Full run here | Before | After (calculated, not run) |
|---|---|---|
| Slowest job, tests only | 333 to 428 s | 225 to 245 s |
| Whole run | middle 7.6 min | about 5.1 min (4.8 to 5.3) |

Calculated from the last three runs on main: `story` 3 jobs (421 s), `ship` 2 (333 s), `merge` 4 (645 s), `unit` 3 (499 s), one for each other group. The slowest part is estimated from the known slow files and today's parts (up to 1.5 times the average); 65 to 70 s of a run lie around its slowest job's tests.

## Contract
- New: `prGate.profiles.<name>.ci.partMinutes`; the notices of value 6; the refusal of value 4.
- Changed: which part names `trickster check --plan` prints; `check --lane <group>.<i>of<n>` without `parts`; `lanes[].parts` goes from "the number, else 1" to "the number, else measured".
- Unchanged: the plan's output form, the names of the required checks, approval of a whole group, a part's green never counts for the group, local runs.

## Test plan
Journey even-groups (`test/unit/even-groups.test.js`, a fake GitHub with recorded job times):
  1. Runs of 328, 428 and 421 s → 421 counts, `T.1of3` to `T.3of3`; the three jobs together run every file once; a group of 3 s keeps its plain name.
  2. A run that already holds three parts → their times are added up, again 3 jobs, and the line names the slowest.
  3. A red part of the group → that run does not count for it, the one before does; two green runs → the longer; one → that one.
  4. No token, no runs, an error twice, a broken answer, answers that take over 30 seconds → exit code 0, 21 files get 4 jobs, 20 files get 1; an error once → the times count. The notice only where value 6 says so.
  5. `parts: 1` and `parts: 5` with measured times → 1 and 5. A pull request from a branch called `main` is never read as a run on main; its own `partMinutes` is not used.
  6. A part started again → the same files. `check --lane T.2of3` without `parts` → runs; `T.2of9` → refused; `T.8of8` with 5 files → `T has 5 test files, no part 8 of 8`.
Rules (`test/unit/lane-times.test.js`): 180 s stays one job, 181 s gets two; `partMinutes` 0 and 10; never over 8, over the number of files or over 20 names in all; more than 20 groups → none is split; set numbers count toward the 20; the slower system counts; the 5-minute notice only on a pull request.
Workflow (`test/unit/one-proof-ci.test.js`, `test/merge/profile-proof-compare.test.js`): both plan steps have the token; today's text is accepted, and `trickster update --workflow` rewrites it.
First real run: the first pull request after the installed version that touches `story`: count its jobs and test files, compare its time with the table above.

## Open questions
- Does a set `parts` stay exact, or count as "at least"? Recommended: exact. It is the only way to say "one job" for one group.

## Critique
Critic: spec-reviewer 24-12 at 25aff1fe, 8 findings, all taken
- 1: the middle one of three runs (value 2, "After" table, test 1)
- 2: a big group is split without times too (value 3)
- 3: the length is a setting, `partMinutes` (value 1, Contract)
- 4: the notice names a slowest part over 5 minutes (value 6, Loop)
- 5: way 1b added, way 1 corrected (Alternatives)
- 6: the 20 is cited and counts over all runs of an account (value 1)
- 7: reading stops after 30 seconds (value 3, test 4)
- 8: a part above the number of files is refused (value 4, test 6)
Owner: agreed 24-12, values 4625b16d, main 9a98e5dd7

## Status
- 24-12: drafted at 9a98e5dd, reworked after the critic. Not tried: any code, the token on a fork's pull request, the fake GitHub's filter by event. That the 20 counts per account comes from a GitHub community answer, not from its limits page. Next: the open question and the user's yes.
- 24-12: tests first: the commit "Tests first: GitHub test groups split themselves (failing)" (`test/unit/even-groups.test.js`, `test/unit/lane-times.test.js`, the old tests marked update).
