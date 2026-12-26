<!-- template: spec v4 -->
Feature: every test that reads a changed file runs (#1400)
Goal: a green pull request does not leave main red because a test reading a changed file was not planned.
Concepts: problem missed test dependency; design none known; implementation test impact analysis; code plan input, narrowed lane
What it is: the plan also runs each test file that names a changed file, without its whole lane.
Why: lanes are picked by globs; PR 718 (`skills/orchestrate/modes.md`, lane lib not planned) and PR 716 (`trickster.config.json`, lane codex not planned) turned main red.
How it works for you: one extra CI job `reads` appears when needed; the plan lists its files and what it could not judge.
What changes: both cases are red before the merge.
Who: every project with `testGlob` lanes, on each pull request.
Use case: a changed file is read by a test of a lane the globs do not select.

## Use cases
- An author changes a text or config and the tests that read it run → Spec value 1
- The scan is unsure and the plan says so → Spec value 2

## User journeys
First and daily:
- 1. change a sentence a test of another lane reads 2. the plan lists that test under `reads` and runs it → test: lane-reads
Failure and recovery:
- the scan fails or is unsure; the plan prints why and keeps today's lanes. → test: lane-reads
Another person or machine: none: same plan from the same tree
Leaving and off: none: no setting, `check --all` unchanged

## Spec values
1. A test file that names a changed file runs before the merge, alone, not its whole lane.
2. An uncertain read is printed in the plan, never dropped silently.

## Behaviour
New `scripts/lanes/readers.js`, over `scan` (`scripts/lanes/import-map.js`) of each `testGlob` or listed test file.
- **Reads:** a quoted or comma-joined path equals the changed file. A root-level file (no `/`) counts only when the path starts from `__dirname` or a constant built from it, also one imported from a test helper.
- **Run:** readers in unplanned lanes are added as those lanes narrowed to these files (the existing `only` map), with the lane's own command, so approval holds. Narrowed lanes never save a green.
- **CI:** they form one job, `reads` (`check --lane reads`, which reads the diff against the base). A project lane named `reads` wins; then each narrowed lane gets its own job `<lane>.reads`.
- **Printed, not run:** `may read <file>: <n> test files build paths under <folder>/ (first 3)`; the same for a test helper that names it, and for a root-level name not proven to be the repository's. A lane without a test list: `readers unknown: <lane>`. A scan error or over 20 seconds: `reads not scanned: <why>`.
- A version file whose only change is the version string has no readers.

## Measured
Last 60 first-parent merges on 7b1da6ed1, today's tree; seconds are estimates (one main run's Ubuntu lane step time divided by its test files). Scan: 0.3 s.

| Rule | PRs with extras | Extra files median / mean / p90 / max | Seconds mean / p90 / max | 718, 716 |
|---|---|---|---|---|
| exact path (chosen) | 31 | 1 / 8 / 16 / 137 | 26 / 50 / 365 | both: 13 files 31 s, 41 files 104 s |
| plus folders built from the root | 41 | 19 / 27 / 66 / 160 | 77 / 158 / 420 | both |
| any literal, no root check | 31 | 1 / 13 / 28 / 168 | 43 / 96 / 664 | both |

Job start adds about 12 s.

## Touches
**Files and callers:** new `scripts/lanes/readers.js`; `makePlan`, `reachLines` (`scripts/lanes/plan.js`) take an optional `readers` input, like `reach`; callers `scripts/lanes/check.js` (passes `only`), `plan-line.js` (the job name), `unapproved.js`, `scripts/ship/merge-gate.js` (runs narrowed, saves no green); `docs/checks.md`.
**Gone or changed**: none: without the input the plan is today's
**Old tests**: none to change; `makePlan(config, files)` keeps its result
**Lanes**: unit
**Build items**: 3
**In flight:** PR 720 touches `scripts/lanes/check.js`; the later one merges main.
**Reuse:** `scan` (`import-map.js`), the `reach` input pattern (`helper-reach.js`), the `only` map (`check.js`), `VERSION_FILES` (`scripts/lib/source.js`). No config or workflow file change. This repo's CI runs a pinned copy, so it gets the rule with the next pin.

Open questions: (1) also run tests that build paths under a changed file's folder? Recommended: no, print them (run: mean 77 s instead of 26 s).

## Alternatives and non-goals
1. Add the texts to lane `files` globs: rejected. It runs whole lanes (lib alone 182 s), drifts with every new test, needs the owner's yes for the config, and helps no other project.
2. The import map's quoted-path edges (`affected`): rejected as the selector. Its folder edges make nearly every lane reach nearly everything (`docs/specs/helper-lanes.md`), and it keeps lanes whole for non-JS files.
3. Exact-path readers, run alone: chosen.

Not included: tests that only `require` a changed source file (lane globs and the import map), Codex's `related` run.

## Design probe
Uncovered: paths built from pieces, folder walks, helper reads (printed, not run); main and nightly full runs are the net → Spec value 2
General form: "what a test reads" as a second plan input beside helper reach.
Wins: catches both cases for a mean 26 s.
Cost: one 0.3 s scan per plan; one job when readers exist.
Changeability: `readers.js` decides what counts as a read.
Loop: a changed file opens it; the `reads` result closes it; a red main run shows a miss.

## Rollout
Next release and pin; no state or config change; reverting restores today's plan.

## Contract
`makePlan(config, files, { readers })`; new `check --lane reads`; new lines `reads:`, `may read`, `readers unknown`, `reads not scanned`. `check --plan` may list `reads`.

## Test plan
Journey lane-reads (`test/unit/lane-reads.test.js`), in throwaway projects:
  1. Case 718: a skill sentence changes, a test in another lane reads it by `join(ROOT, "skills", …)` → `check --plan` lists `reads`; `check --lane reads` is red.
  2. Case 716: a lane entry of the config changes, a test in an unplanned lane reads it from the root → the same.
  3. A fixture that only writes its own `trickster.config.json` → not run, printed.
  4. A folder walk, a helper read, a lane without a list, a scan error → each line printed.
  5. A version-only change adds nothing; the merge gate plans as the check does and saves no green for a narrowed lane.
Rules (unit tests): path forms, comments, the root check, a project lane named `reads`; on this repo's tree the two real changes select `test/lib/night-over-questions.test.js` and `test/codex/faster-ship.test.js`.
Test files: `test/unit/lane-reads.test.js`

## Status
Draft, not built. Build items: (1) `readers.js`, (2) planner and callers, (3) the `reads` job name, printed lines, `docs/checks.md`.
