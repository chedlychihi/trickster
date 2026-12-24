<!-- template: spec v4 -->
# GitHub test groups split themselves by measured time (#1269)

Feature: On GitHub, each run decides from the last measured times how many jobs a test group gets. Nobody sets or updates a number.
Targets: none (no screen change).
Threat model: a sloppy agent. Bug classes: a test file that runs in no job or in two; two jobs of one run that disagree on the split; a missing answer from GitHub that makes a run red.
Goal: a pull request waits about 5 minutes for its tests instead of 7.6, and stays there when tests are added.
Who: everyone who waits for a pull request, several times a day. Notifications: value 6. Settings: `lanes[].parts` stays, for a project that wants its own number.
Reuse: `partNames`, `readPart`, `partFiles` in `scripts/lanes/lane-parts.js` (names and split, unchanged); `ghJson` in `scripts/lib/gh.js`; the way `scripts/lanes/version-proof.js` reads an earlier run. New: none exists for reading job times, `scripts/lanes/lane-times.js`.
Not included:
- Sharing the files of a group out by their own time: see Alternatives, way 1.
- Local runs, the serial label and the one-job form: a group runs whole, as today.
- A project whose runs on main are serial (check profile `quick`, an own local check, a screenshot lane): there are no times per group, so it keeps today's jobs.

**Root cause**: `lanes[].parts` is a guess written into the config once (495cd5d2, #915). Tests are added every day, and nothing compares the guess with the times GitHub already keeps for every job.

| Measured 24-12 (GitHub's job times, full runs) | Number |
|---|---|
| A full run, 11 green ones since 23-12 22:50 | 6.6 to 9.1 min, middle 7.6 |
| Job `story`, the slowest, in the full run of 24-12 00:06 | 439 s of the run's 493 s |
| Set-up per job (check out, Node, trickster) | 7 to 14 s |
| Slowest single test file seen | 84 s |
| `merge`, 5 parts of 98 to 124 KB of tests each, same run | 77 to 186 s |

## Use cases
- Waits for a pull request that touches the slowest group → Spec value 1
- Adds tests for weeks and changes no config → Spec value 1
- Installs trickster today, with no earlier run → Spec value 3
- Sends a pull request from a fork → Spec value 3
- Starts one red job again → Spec value 4
- Has set `parts` and wants to keep it → Spec value 5
- Asks why a run was slow or has many jobs → Spec value 6
- Updates a project that has the workflow file of today → Spec value 7
- Wants the files of a group shared out by their own time → Not included

## User journeys
First and daily:
- 1. A run on main ends 2. the next pull request reads its times 3. `story` runs as three jobs, `docs` as one 4. every test file ran once. → test: even-groups
Failure and recovery:
- 1. GitHub does not give the times 2. the run goes on with today's jobs and says why. → test: even-groups
- 1. One part is red 2. the user starts it again 3. it runs the same files. → test: even-groups
Another person or machine:
- 1. A fork's pull request, or a project with the workflow file of today 2. its pull requests are split the same way. → test: even-groups
Leaving and off:
- 1. A project sets `parts: 1` on a group 2. that group is one job again. → test: even-groups

## Spec values
1. **How many jobs.** The plan job starts with one job per group. While a job would take over 3 minutes, the group with the longest one gets one more. It stops at 8 jobs per group (today's limit), at as many jobs as the group has files, and at 20 test jobs per system. 20 is what GitHub runs at once on its free plan; with two systems the rest waits its turn, far below the 256 jobs GitHub allows.
2. **Which times.** From the last 5 finished runs on main (event `push`) and the last 2 nightly runs, newest first: for each group and system, the first run in which all its jobs are green counts, also when another group was red there. The time is the length of the step `Check one lane`, added up over the group's parts. Of the systems this run uses, the slowest known one counts. Reading ends when every group has a time.
3. **No times, no change.** No earlier run, a new group, no answer within 15 seconds a call, an answer that cannot be read, no token: that group gets the jobs it has today. A missing time never makes a run red. A fork's pull request reads the same runs and cannot change them, since only runs of the repository itself count.
4. **A file is never lost.** Which files a part holds stays as today: every n-th file of the sorted list, computed in the job from the commit and the job's name (`story.2of3`) alone. The times decide only the n, once, in the plan job. A job that is started again keeps its name, so also its files. "Re-run all jobs" plans again and may choose another n, for all its jobs together.
5. **A set `parts` is kept, exactly**: also 1, and also when it is slower. Its jobs count toward the 20. `trickster check --lane story.2of3` now also works for a group without `parts`.
6. **What it says.** The plan job prints one line per split group: `story: 3 jobs, 428 s in run 51469719722`. With a token but no readable answer, the run's page shows one yellow notice: `Test times not read (<why>): today's jobs`. A group still over 3 minutes a job at 8 jobs gets one too: `<group>: 8 jobs are not enough, look at its slowest tests`. A first run shows no notice.
7. **The workflow file** gets one line: the token for the plan step of runs on main and at night. Pull requests have it already.
   - An existing project gets it with `trickster update --workflow`; the plain update names that command, as today.
   - Until then its pull requests are split and its runs on main are not. Their times are read all the same. Merge accepts the old text.
8. **The check a merge waits for keeps its name**, `check (ubuntu-latest)`; it is green only when every part is.
9. **This repository** removes its three numbers (`merge` 5, `install` 2, `unit` 4), after the version with values 1 to 8 is installed, together with the new workflow file.
10. **The older design is replaced.** Value 7 of `docs/specs/faster-changes.md` (`trickster tests balance` and the setting `laneMinutes`, never built) is not built any more: it printed advice, and someone still had to change a number. That spec and `docs/specs/fast-tests.md`, value 2, get one line that points here.

## Touches
**Files and callers**: new `scripts/lanes/lane-times.js` (called by `planLine`); `scripts/lanes/plan-line.js:planLine` (called by `scripts/lanes/check.js`); `scripts/lanes/plan.js:partLane` (called by `makePlan`), which today refuses a part of a group without `parts`; `scripts/install/trickster-ci-parallel.template.yml`; a frozen copy of its text of today and its entry in `scripts/install/ci-workflow.js:historical` (called by `ci-file.js` and `scripts/ship/ci-workflow.js`).
**Texts**: `docs/checks.md` ("lanes[].parts"), the two older specs, `docs/changes/1269-even-groups.md`. Part B: `trickster.config.json`, `.github/workflows/trickster-ci.yml`.
**Gone or changed**: changed `lanes[].parts` (A); changed `trickster check --plan` (A)
**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/unit/lane-parts.test.js` | keep | no times there, so today's names; set numbers stay exact | A |
| `test/install/parallel-ci-jobs-plan.test.js` | keep | the plan without a token | A |
| `test/merge/one-proof-version.test.js` | keep | a version commit still plans no jobs, before any time is read | A |
| `test/unit/one-proof-ci.test.js` | update | the token is in both plan steps; today's text stays accepted | A |
| `test/unit/ci-systems.test.js` | keep | accepts this repository's file as the newest or the one before | A |
| `test/merge/profile-proof-compare.test.js` | update | today's text is one of the accepted older ones | A |

**Lanes**: unit, install, merge, ship, lib, docs. **Build items**: 5. **Route**: risky (the workflow file, and which tests run).
**In flight**: "A finished step starts the next one" (#1256, PR #642) changes `docs/checks.md` and `scripts/lanes/check.js`; "An update leaves the shared settings file alone" (#1253, PR #643) shares no file. Both merge first.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The plan reads the times and chooses the jobs; the workflow line; the texts | 4 |
| B | This repository drops its numbers and takes the new workflow file (small second pull request) | 1 |

## Alternatives and non-goals

| Way | Works from day one, on a fork | Same split in every job | Jobs and minutes | Code | Verdict |
|---|---|---|---|---|---|
| **2. The plan reads job times, chooses only the number** | yes: GitHub keeps the times anyway | yes: the name holds it | 17 to 19 jobs, 18 today | one new file, one workflow line | **taken** |
| 1. Times per file, kept between runs | no: needs a first run that saves them; a fork only reads | only when the plan hands every job its file list, and all jobs use the same version | same number; the slowest job up to 80 s shorter | a save step in each job, merging, clean-up, a list handed over, a new split | later, if the parts turn out too uneven |
| 3. A weight without storage | yes | yes | no better than today | small | does not hold: see below |
| 4. Fewer or quicker tests | yes | yes | saves minutes | work on 208 files, and again with each new test | helps, does not replace it: `story` would have to lose half its work |
| New numbers by hand | yes | yes | right today | none | the user declined it: the same cause again |

- **Way 3 in numbers**: 91 files with a known time (the five slowest that each job prints, four runs). Agreement with the time, where 1 is perfect: file size 0.13, number of tests 0.31. The sample holds only slow files, so it says little about quick ones. The `merge` parts show the same: nearly equal size, times from 77 to 186 s.
- **Way 1 in numbers**: today's parts differ; the slowest takes 1.3 to 1.5 times the average. An even share would bring the slowest job from about 245 s to 166 s.

## Design probe
Relies on it: Yes: every pull request of every project on the GitHub route.
Uncovered: A group's first slow day is split only after the next run on main.
General form: A number that a machine can measure is measured, not configured.
Wins: About 2 to 3 minutes less per pull request; three hand-set numbers go.
Loop: A finished run on main opens it, the next plan closes it by reading the times. When times cannot be read, the notice on the run's page says so to whoever waits; the run itself is only slower.
Cost: 2 to 9 short questions to GitHub per plan. Paid minutes of a full run here: 52 before, 52 after (24-12 00:06, each job rounded up, parts taken as even).
Changeability: The 3 minutes, the 20 jobs and the choice of runs sit at the top of one file, `scripts/lanes/lane-times.js`.

## Rollout
- Part A with the next version. The plan and the test jobs each fetch the newest allowed version. If a new one appears between them, the split is still the same, because value 4 changes no file list.
- Part B after that version is installed: the installed copy judges the workflow text at the merge.
- No format step. Undo: set `parts` on the groups.

| Time of a full run here | Before | After (calculated, not run) |
|---|---|---|
| Slowest job, tests only | 330 to 430 s | 200 to 260 s |
| Whole run | 6.6 to 9.1 min | 4.3 to 5.3 min |

How it was calculated: the times of 24-12 00:06 give `story` 3, `ship` 3, `merge` 4, `unit` 3 and one job for each other group; the slowest part is taken as 1.3 to 1.5 times the average, as measured on today's parts; plus the 54 to 60 s a run spends around its slowest job.

## Contract
- Changed: which part names `trickster check --plan` prints on GitHub; `check --lane <group>.<i>of<n>` without `parts`; `lanes[].parts` goes from "the number, else 1" to "the number, else measured".
- Unchanged: the plan's output form, the names of the required checks, approval of a whole group, a part's green never counts for the group, local runs.

## Test plan
Journey even-groups (`test/unit/even-groups.test.js`, a fake GitHub with recorded job times):
  1. A group of 428 s and one of 3 s → `T.1of3` to `T.3of3` and the other's plain name; the three jobs together run every file once.
  2. The next run on main holds three parts → their times are added up, again 3 jobs.
  3. The newest run has a red part of the group → the run before it counts; all red → today's name.
  4. No token, no runs, an error, a broken answer, a call over its limit → today's names, exit code 0; the notice only where value 6 says so.
  5. `parts: 1` and `parts: 5` with measured times → 1 and 5. A pull request run from a branch called `main` is never read.
  6. A part started again → the same files. `check --lane T.2of3` without `parts` → runs; `T.2of9` → refused.
Rules (`test/unit/lane-times.test.js`): 180 s stays one job, 181 s gets two; never over 8, over the number of files or over 20 names in all, also with two systems; more than 20 groups → none is split; set numbers count toward the 20; the slower system counts.
Workflow (`test/unit/one-proof-ci.test.js`, `test/merge/profile-proof-compare.test.js`): both plan steps have the token; today's text is still accepted, and `trickster update --workflow` rewrites it.
First real run: the first pull request after the installed version touches `story`: count its jobs, add up its test files, compare its time with the table above.

## Open questions
| Question | Recommended |
|---|---|
| The 3 minutes: fixed, or a setting? | Fixed. The plan runs on GitHub and cannot see one clone's settings, and a number in the config is what this story removes. |
| Is "about even" enough, with the slowest part up to 1.5 times the average? | Yes, for the release. Way 1 comes only if the first two weeks show a part over 5 minutes. |
| Does a set `parts` stay exact, or count as "at least"? | Exact. It is the only way to say "one job", for example to save paid minutes. |

## Status
- 24-12: drafted from the code at 9a98e5dd and four run logs. Not tried: any code, the token on a fork's pull request, the fake GitHub's filter by event. Next: critic, then the questions above.
