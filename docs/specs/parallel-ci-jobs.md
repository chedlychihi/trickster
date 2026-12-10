<!-- template: spec v3 -->
# Lanes as parallel CI jobs (#705)
The profile setting and one workflow text are defined by [profile-proof.md](profile-proof.md) (#870).

Goal: a CI result takes about as long as the longest lane, not the sum of all lanes: Windows under the job timeout,
Ubuntu about 7 min (merge lane, 380 s) instead of about 17 min (ship 112 s, merge 380 s, unit 280 s, install 76 s,
lib 76 s run in a row).
Who: any project on `prGate.ci: "github"`; the merge gate and the train read the result; this repository after the
follow-up PR (value 9).
Replaces: `parallel-ci-lanes.md` (parked draft on `feature/a-705-parallel-ci-lanes`, 5 review findings; this spec applies all
five, owner 09-12: all recommended yes).
Reuse: `checkPlan` (`scripts/lanes/plan.js`), `check --lane <name> --no-post`, `approve --all`, `kindOf` and `NAMES`
(`config-ci.js`), `waitChecks` (`pr-checks.js`), the generated-file compare of `ci-file.js`.
Not included: one lane split over several jobs; parallel lanes on this PC (#706); macOS.
Open questions: none (owner decisions 09-12; see Status).

## Order with the other stories

Both landed before this build (09-12): #846 (one fixed text, `generate` takes no commit) and #865 (a pull request runs Ubuntu
only; Windows runs on push to main, nightly and by hand). The text below keeps the plan; the Status says what the build did.

- #846 (updates without a chore PR) lands FIRST. It makes the workflow one fixed text that fetches the tag at run time
  and reads `channel` and `minVersion` from the config. This story is built on that shape: the parallel form is a
  second fixed text with the same fetch, verify-commit and version-print steps in every job, and no commit in it.
  `generate()` takes no commit then; this story adds the form as data (`{ parallel }`), never a commit argument.
- The second to land rebases on the first: this branch rebases on #846's `ci-workflow.js`, `ci-file.js` and
  `migrations.js` (format step 14); if #846 is not merged when this is built, the build waits.
- PR 348 (the merge gate's required runs) also edits `pr-checks.js` and `config-ci.js`: whichever lands second rebases by
  hand; both edits (`kindOf` lane names here, its list there) must stay.

## Spec values

1. Setting `prGate.ciParallel`, boolean, default `false` (owner 09-12). Optional key, so no format step. Anything but a
   boolean is refused by the config check naming the key. Off: the workflow is the one fixed text of #846, byte for byte.
2. On, the generated workflow has these jobs, all fetching the tag as the thin file does and printing version and commit:
   - `plan` (Ubuntu): runs `trickster check --plan` (value 3) and publishes its one output line as the job output
     `lanes` (a JSON array of lane names). It is the only place the lane list exists: the file holds no lane name.
   - `lanes-ubuntu` and `lanes-windows`: one matrix job per system, `matrix.lane: ${{ fromJSON(needs.plan.outputs.lanes) }}`,
     `fail-fast: false`, `needs: plan`, `runs-on` that system, job name `lane <name> (<system>)`, the system's time limit
     (`limitsOf`). Each runs `approve --all`, then `check --lane <name> --no-post` (nightly: the same, every lane is
     in the plan). A lane job never `needs` another lane job: no lane is skipped because another is red.
   - `check (ubuntu-latest)` and `check (windows-latest)` (the result jobs, same names as today, so `requiredChecks` and
     branch protection do not change): `needs: [plan, lanes-<system>]` of their own system only, `if: always()`, one step
     `trickster ci-verdict --plan ${{ needs.plan.result }} --lanes ${{ needs.lanes-<system>.result }}` (value 5).
3. `trickster check --plan [--all]`: prints exactly one line `lanes=["a","b"]` (the `$GITHUB_OUTPUT` format) for the
   lanes `checkPlan` selects with `noPost` (no `--all`: the changed files against the base; `--all`: every lane; the
   push and nightly runs use `--all`; a pull request and a by-hand run do not, as in the template and 8b), runs no lane,
   writes no state. It runs the cheap gates first (`cheapGates`: secret scan, tests-first, rule churn; its notes go to
   stderr, never into the output line) on the changed files against the base, as the one-job form's `check --no-post`
   does, and exits 1 when one is red, so a red gate makes `plan` red and every result job red (value 5). It exits 1,
   printing the reason, when: a cheap gate is red; the plan is empty (a config with no lane; today CI never has an empty plan, so empty is always red); the config
   has a custom `prGate.localCheck` or a screenshot lane (`ui.screenshotLane`), because `--lane` runs never run the local
   check: `this project needs the one-job workflow: run trickster update --workflow`; a lane name outside
   `[A-Za-z0-9._-]` (names reach a shell and a job name).
4. Lane jobs are non-required by name: `kindOf` returns `non-required` for a check named `lane <name> (<system>)` of
   workflow `trickster-ci` in this repository when `check (<system>)` is NOT in the base's `requiredChecks`, else
   `other`; `plan` is always `other` (a red `plan` blocks). So a red Windows lane job never blocks a merge where only
   `check (ubuntu-latest)` is required, and a red lane job of a required system blocks as itself and through its result job.
5. `trickster ci-verdict --plan <r> --lanes <r>` exits 0 only when both results are exactly `success`; anything else
   (`failure`, `cancelled`, `skipped`, empty, unknown text) exits 1 printing the first of plan, lanes that is not
   success, e.g. `check red: lanes cancelled`. Fail closed: a lane job skipped because `plan` failed, or cancelled by a
   newer push, makes the result job red. The result job always runs and reports its own result.
6. The merge wait counts a missing required name as pending while the `plan` job or a lane job of a `trickster-ci`
   pull_request run of this head is pending (narrowed in the build: a pending result job alone keeps today's refusal; a result job's check run may exist only after its `needs` are done); with no such check the 2 minute
   refusal `no CI run started` stays. The train's wait (`train-github.js`) uses the same function.
7. Each lane job runs `approve --all` as today (the runner is thrown away; approving one lane protects nothing, and
   `unapprovedLanes` lists every lane whose command differs from the base, so a one-lane approval would turn the other
   lane jobs red). Which gate runs where (never "every gate in every job"): see the table in the Design probe.
8. Rollout: `ci-file.js` `generatedFor` recognises both fixed texts, so `update` and `setup` never read a parallel file as
   hand-edited; the form is decided by `prGate.ciParallel`; flipping it changes config and workflow in one PR (the base
   compare and `headText` of `ship/ci-workflow.js` pass the form as data to `generate`). Off restores the one-job file.
9. This repository turns the setting on in a FOLLOW-UP PR after `trickster update` brings the feature into its pin (the
   pinned gate refuses an unknown key before). The "real run" check belongs to that PR.

8b. Pull requests (#865): `lanes-windows` and the Windows result job carry `if: github.event_name != 'pull_request'` (the result
   job `always() && ...`), so a PR run is `plan`, the Ubuntu lane jobs and `check (ubuntu-latest)`; push to main, nightly and
   by-hand runs have both systems. The plan step is `check --plan` for a PR and by hand, `check --plan --all` on push and
   nightly (as the one-job file's nightly steps). Lane names are `[A-Za-z0-9._-]` (plan refuses others), the only text a
   run step takes from the plan; the lane list is read from the checkout's config by the fetched version, never from the PR's generator.

## Edge cases

- Lane artifacts and `runs.jsonl`: each job has its own runner and state folder. `--lane ... --no-post` writes no
  certification, no reusable green and no runs record (as `--no-post` today); a red lane prints its log in its job's
  log. Nothing passes between jobs, so a lane needing another lane's output keeps the setting off (named in the design probe).
- The lock per lane: a lane lock is per machine; lane jobs sit on separate runners, so no two contend. The one-job form is
  unchanged.
- CI minutes: today per system one job, about 17 min Ubuntu (924 s of lanes plus about 1 min of checkout and setup). Parallel
  Ubuntu: plan about 1 min, five lane jobs about 3 + 7 + 5 + 2 + 2 min, result job about 0.3 min (billed as 1): about
  21 billed min instead of 17 (about 25 percent more), wall time about 8 min (plan 1 + longest lane 7). Windows runs
  about 3 times slower per lane: the longest lane about 20 min against a 60 min limit, where one job over all lanes
  does not fit. Windows minutes count double on private repositories; free on public ones. Estimates from the 09-12 runs;
  the follow-up PR's real run replaces them with measured numbers.
- A lane with `testGlob`: the lane job runs the lane as selected; `check --lane` keeps the narrowing of its own plan.
- Fork PRs: as today (read-only token, a run waits for approval by GitHub); every job waits the same, and value 6 keeps
  the merge from refusing `no CI run started` while they wait.
- Re-run of one failed job: GitHub re-runs that lane job and the result job (its `needs` changed); `plan` keeps its
  output, so the lane list does not change between runs of one head.
- Cancelled jobs: a newer push cancels the whole group (`concurrency`); the result job runs, goes red (`cancelled`), and
  belongs to a head that moved, which the merge refuses anyway.
- Form stale against the config (a PR adds a custom `localCheck` or empties the lanes): `plan` goes red (value 3).

### Gates per job

The one-job form runs `approve --all` and `check --no-post`, which holds the cheap gates and every lane.

| job | gates it runs |
|-----|---------------|
| every job | the fetch step: the tag's commit checked against `git ls-remote` before any trickster code runs (the one-job form has no pinned-copy SHA check either) |
| `plan` | `check --plan`: the cheap gates (secret scan, tests-first, rule churn), then the lane list; red gate or red plan: no lane runs |
| `lanes-*` | `approve --all`, then `check --lane <name> --no-post`: the unapproved-lane check and that lane's command; no cheap gate, no local check |
| result jobs | `ci-verdict`: green only when `plan` and the system's lane jobs are exactly `success` |

## Touches

**Files and callers**: new `docs/specs/parallel-ci-jobs.md`, `scripts/lib/ci-verdict.js`; changed
`scripts/install/ci-workflow.js` (`generate` with the form as data; callers `ci-file.js`, `ship/ci-workflow.js`),
`scripts/install/ci-file.js` (`generatedFor`), `scripts/ship/ci-workflow.js` (base compare, `headText`),
`scripts/lanes/check.js` (`--plan`), `scripts/lanes/plan.js`, `scripts/lib/config-ci.js` (`SCHEMA`, `kindOf`),
`scripts/ship/pr-checks.js` (`waitChecks`), `scripts/lib/config.js` (schema spread), `bin/trickster.js` (`ci-verdict`),
`docs/specs/ci-route.md`, `docs/specs/ci-job-minutes.md`, `CHANGELOG.md`; tests `test/install/parallel-ci-jobs-config.test.js`,
`test/install/parallel-ci-jobs-workflow.test.js`, `test/install/parallel-ci-jobs-plan.test.js`; also built:
`scripts/install/trickster-ci-parallel.template.yml`, `scripts/install/trickster-ci-steps.yml`,
`scripts/install/trickster-ci.template.yml` (unchanged text, shared steps), `scripts/lanes/plan-line.js` (`--plan` kept
out of `check.js`, which is at 260 lines), `test/required-ci-run.test.js` (the NAMES test reads the fromJSON matrix). Value 9 later:
`trickster.config.json`, `.github/workflows/trickster-ci.yml`.
**Old tests** (re-check, none rewritten unless they read the single-job text): `test/ci-job-minutes.test.js`,
`test/dev-pin-rewrite.test.js`, `test/helpers/ci-flow.js:97-98`, `test/required-ci-run.test.js:156`, `test/short-temp.test.js:59`,
`test/ci-route-setup.test.js`, `test/ci-route-review.test.js`, `test/tools/ci.test.js`.
**Lanes**: install (the new tests sit in `test/install/`, already in it), merge, docs.
**Build items**: 1 (`ci-verdict`, `check --plan`, config key), 2 (`generate`, `ci-file`, `ship/ci-workflow`), 3 (`kindOf`, `waitChecks`), 4 (docs).
**In flight**: #846 (lands first), PR 348.

## Alternatives and non-goals

A fixed matrix written from the config: the lane list would live in the file and change with every lane edit; refused.
One matrix over system and lane with one result job: a red lane of one system would redden the other system's required
name; refused (one lane job per system). Splitting one lane over several jobs: not built.

## Design probe

Gates per job: the table under "Gates per job" below the edge cases.
Uncovered: a lane that needs another lane's output (setting stays off); a form stale against the config (plan job, value 3);
the required result not yet reported (value 6); a non-required system's lane job (value 4).
General form: the plan is data (a JSON lane list from the config at run time), so other runners (#674) can read it.
Wins: results in about 8 min on Ubuntu and under the limit on Windows; the file never changes with a lane edit.
Cost: about 25 percent more billed Ubuntu minutes (repeated checkout and setup), more jobs in the UI.
Changeability: the job shape lives in `generate`; the verdict rule in `ci-verdict.js`; the lane list in the config only.

## Rollout

The form is off by default (`prGate.ciParallel`), so merging this changes no project. This repo turns it on in a later
PR (value 9) after `trickster update` pins the new tag; that PR regenerates `.github/workflows/trickster-ci.yml`. The
merge gate refuses a PR whose workflow differs from the installed generator, so the owner merges this PR on GitHub once
`check (ubuntu-latest)` is green. Rollback: set `ciParallel` off and regenerate; the one-job text is unchanged.

## Contract

Check names `check (ubuntu-latest)` and `check (windows-latest)` and their meaning stay: a green result job never covers
fewer lanes than today. New: config key `prGate.ciParallel`; commands `trickster check --plan [--all]`,
`trickster ci-verdict --plan <r> --lanes <r>`; job names `plan`, `lane <name> (<system>)`.
Threat model: a sloppy agent or a PR that edits files. Classes: result job green with a lane not run (empty or cut plan,
skipped matrix, cancelled job), lane names reaching a shell, a changed workflow passing the compare, form stale against
the config, required result not yet reported, a non-required system's lane job blocking.

## Test plan

`test/install/parallel-ci-jobs-config.test.js` (unit):
  1. config: `prGate.ciParallel` default false, a boolean only.
  2. `kindOf`: a lane job of a system outside `requiredChecks` is non-required; of a listed system, `plan`, a look-alike name
     and another workflow are other.
  3. `waitChecks`: a required result job missing while a lane job is pending keeps waiting; with nothing pending the 2
     minute refusal stays.
  4. `ci-verdict`: green only for success and success; failure, cancelled, skipped, empty each red, naming the job.
`test/install/parallel-ci-jobs-workflow.test.js` (journey through `trickster setup`):
  5. off: one `check` job, no plan (guard, passes today).
  6. on: a `plan` job, a lane matrix per system fed by `fromJSON(needs.plan.outputs.lanes)`, `fail-fast: false`.
  7. on: result jobs named `check (ubuntu-latest)` and `check (windows-latest)`, `if: always()`, each needing plan and its own system's lane job.
  8. on: no lane name of the config in the file; lane jobs hold approve, then `check --lane`, no `needs` on another lane job.
  9. on: the system time limits sit on the lane jobs; the nightly takes `--plan --all`.
`test/install/parallel-ci-jobs-plan.test.js` (journey, real CLI in a fixture project):
  10. `check --plan` prints the lanes of the changed files as one line, runs none; `--all` prints every lane.
  11. a custom `localCheck`, no lane, and a lane name with a space each exit 1 with their reason.
Not tested by a fixture (checked in the follow-up PR's real run): the matrix on a real runner, billed minutes, a re-run of one failed job.

## Status

09-12: spec written and failing tests committed (branch `feature/a-705-parallel-ci-jobs`, "Tests first").
09-12 build (on #846 and #865): `generate(_, minutes, { parallel })` fills `trickster-ci-parallel.template.yml`; the checkout,
setup and fetch steps are one shared `trickster-ci-steps.yml` used by both fixed texts (the one-job text is byte-equal to
before). `ci-file.js` `generatedFor` reads either text; `ship/ci-workflow.js` accepts either form for the BASE file and
compares the head to the form its own config names. New: `scripts/lanes/plan-line.js`, `scripts/lib/ci-verdict.js`, config
key, `kindOf`, `waitChecks`. The strict profile stays linux-only (`kindOf` marks the Windows lane jobs non-required).
Test fixes: the tests built regexes with unescaped `(`, `[` in template strings and expected an empty-plan or bad-name
refusal the config check makes first (the plan keeps its own refusals as a second belt); the Windows result job's `if` is
`always() && github.event_name != 'pull_request'`. Not done: this repository's own switch (value 9). The merge gate refuses
this PR (the installed generator is older); the owner merges it on GitHub.
