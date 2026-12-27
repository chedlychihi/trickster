<!-- template: spec v4 -->
# Every test that reads a changed file runs (#1400)

Feature: every test that reads a changed file runs (#1400)
Goal: a green pull request does not leave main red because a test that names a changed file was not planned.
Concepts: problem missed test dependency; design none known; implementation test impact analysis; code plan input, narrowed lane
What it is: the plan also runs each test file that names a changed file, without its whole lane.
Why: lanes are picked by globs; PR 718 (`skills/orchestrate/modes.md`, lane lib not planned) and PR 716 (`trickster.config.json`, lane codex not planned) turned main red. Not covered: tests that reach the source through code, as on PR 711 (runs 51925902855, 51928808429).
How it works for you: one extra CI job `_reads` appears when needed; the plan lists its files and what it could not judge.
What changes: both cases are red before the merge.
Who: every project with `testGlob` lanes, on each pull request.
Use case: a changed file is read by a test of a lane the globs do not select.

## Use cases
- An author changes a text or config and the tests that read it run → Spec value 1
- The scan is unsure and the plan says so → Spec value 2

## User journeys
First and daily:
- 1. change a sentence a test of another lane reads 2. the plan lists that test under `_reads` and runs it → test: lane-reads
Failure and recovery:
- the scan fails or is unsure; the plan prints why and keeps today's lanes. → test: lane-reads
Another person or machine: none: same plan from the same tree
Leaving and off: none: no setting, `check --all` unchanged

## Spec values
1. A test file that names a changed file runs before the merge, alone, not its whole lane.
2. An uncertain read the scan sees is printed in the plan, never dropped silently.

## Behaviour
New `scripts/lanes/readers.js`, over `scan` (`scripts/lanes/import-map.js`) of each `testGlob` or listed test file.
- **Reads:** a test names a changed file when:
  - a quoted or comma-joined path equals it, also from `__dirname` or a root built from it, or a required `.json` file, or the text after `${NAME}/` in a template string does (`scan` drops those);
  - or it builds a path under the file's exact folder and quotes its base name (`read("modes.md")` in `test/lib/night-start.test.js`).
  - A root-level file (no `/`) counts only when the path starts from `__dirname` or a constant built from it, also one imported from a test helper.
- **Plan:** `makePlan` returns them in `readers` (`{ lane: files }`), never in `lanes`: an entry there makes `--lane` throw `no lane reads` and `jobNames` run whole lanes.
- **Run:** `check` runs each unplanned lane's readers under that lane's own command, so approval holds.
- **Two kinds of narrowing:** readers never make the run narrowed: it stays complete and posts, on any route, also when `profile` is null (`ship`, plain `check`). A reader run saves no green and reuses none. A planned lane whose tests read a changed file outside its globs is forced (no older green); inside them its own key covers the file. Only the profile's `only` map does what it does today; where it narrows a planned lane, that lane's readers are merged into it.
- **CI:** `plan-line.js` adds one job `_reads` after `jobNames`; `check --lane _reads` rebuilds the plan from the diff. The name is reserved as `_all` is. It is never split. Largest today: a change of `bin/trickster.js` selects 185 files, about 8 minutes. Over the last 30 merges: median 1 extra file, p90 39 files (about 105 s).
- **Red is safe:** a scan that fails or takes over 20 seconds, or a listed test it cannot read, plans `_reads`; every `check` and the merge gate then fail before any lane, with the reason and `no lane ran`. `check --all` does not scan.
- **Printed, not run:** `may read <file>: <n> test files build paths under <folder>/ (first 3)`; the same for a test helper that names it, and for a root-level name not proven to be the repository's. A lane without a test list: `readers unknown: <lane>`. A scan error or over 20 seconds: `reads not scanned: <why>`, and the check is red.
- A version file whose only change is the version string has no readers.

## Measured
Last 60 first-parent merges on 7b1da6ed1, today's tree. Every median, mean, p90 and max is over all 60 (no extras counts as 0). Seconds are estimates (one main run's Ubuntu lane step time divided by its test files). Scan: 0.3 s.

| Rule | PRs with extras | Extra files median / mean / p90 / max | Seconds mean / p90 / max | 718, 716 |
|---|---|---|---|---|
| exact path only | 31 | 1 / 8 / 16 / 137 | 26 / 50 / 365 | both: 13 files 31 s, 41 files 104 s |
| plus any folder built from the root | 41 | 19 / 27 / 66 / 160 | 77 / 158 / 420 | both |
| any literal, no root check | 31 | 1 / 13 / 28 / 168 | 43 / 96 / 664 | both |
| exact path, or exact folder and base name (chosen) | 31 | 1 / 8 / 16 / 137 | 27 / 50 / 365 | both: 14 files 34 s, 41 files 104 s |

Job start adds about 12 s.

## Touches
**Files and callers:** new `scripts/lanes/readers.js`; `makePlan`, `reachLines` (`scripts/lanes/plan.js`) take an optional `readers` input, like `reach`; `docs/checks.md`. Callers:
- `scripts/lanes/check.js`: passes readers; merges the two maps, never replaces one.
- `scripts/lanes/plan-line.js`: passes readers; adds `_reads`.
- `scripts/lanes/unapproved.js`: passes readers; a reader lane needs approval.
- `scripts/ship/merge-gate.js`: passes readers; runs them, saves no green.
- `scripts/codex/collect.js:106`: does not, because it is the builder's own run; CI runs readers.
- `scripts/story/ready-check.js:108`: does not, because it only warns, before the change exists.
- `scripts/lanes/lane-times.js`: does not, because `jobNames` gets `lanes` only.
**Gone or changed**: none: without the input the plan is today's
**Old tests**: none to change; `makePlan(config, files)` keeps its result
**Lanes**: unit
**Build items**: 3
**In flight:** PR 720 touches `scripts/lanes/check.js`; the later one merges main.
**Reuse:** `scan` (`import-map.js`), the `reach` input pattern (`helper-reach.js`), the `only` map (`check.js`), `VERSION_FILES` (`scripts/lib/source.js`). No config or workflow file change. This repo's CI runs a pinned copy, so it gets the rule with the next pin.

Open questions: none.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Tests that read a changed file run on the pull request | 3 |

## Alternatives and non-goals
1. Add the texts to lane `files` globs: rejected. It runs whole lanes (lib alone 182 s), drifts with every new test, needs the owner's yes for the config, and helps no other project.
2. The import map's quoted-path edges (`affected`): rejected as the selector. Its folder edges make nearly every lane reach nearly everything (`docs/specs/helper-lanes.md`), and it keeps lanes whole for non-JS files.
3. Readers by name, run alone: chosen.

Not included: tests that reach a changed source file only through code (`require`: lane globs and the import map), reads through a script the test starts, Codex's `related` run.

## Design probe
Uncovered: paths built from pieces, folder walks, helper reads (printed, not run); main and nightly full runs are the net → Spec value 2
General form: "what a test reads" as a second plan input beside helper reach.
Wins: catches both cases for a mean 27 s.
Cost: one 0.3 s scan per plan; one job when readers exist.
Changeability: `readers.js` decides what counts as a read.
Loop: a changed file opens it; the `_reads` result closes it; a red main run shows a miss.

## Rollout
Next release and pin; no state or config change; reverting restores today's plan.

## Contract
`makePlan(config, files, { readers })`; new `check --lane _reads`; new lines `_reads:`, `may read`, `readers unknown`, `reads not scanned`. `check --plan` may list `_reads`.

## Test plan
Journey lane-reads (`test/unit/lane-reads.test.js`), in throwaway projects:
  1. Case 718: a skill sentence changes, a test in another lane reads it by `join(ROOT, "skills", …)` → `check --plan` lists `_reads`; `check --lane _reads` is red.
  2. Case 716: a lane entry of the config changes, a test in an unplanned lane reads it from the root → the same.
  3. A fixture that only writes its own `trickster.config.json` → not run, printed.
  4. A folder walk, a helper read, a lane without a list, a scan error → each line printed.
  5. A version-only change adds nothing; the merge gate plans as the check does and saves no green for a reader run.
  6. A local-route project: `check` and `ship` run a reader lane, finish, stay complete and post; no green is saved for it.
Rules (unit tests): path and template forms, folder and base name, comments, the root check, a lane named `_reads` refused; on this repo's tree the two real changes select `test/lib/night-over-questions.test.js` and `test/codex/faster-ship.test.js`; `skills/orchestrate/modes.md` selects `test/lib/night-start.test.js`.
Test files: `test/unit/lane-reads.test.js`, `test/unit/lane-reads-rules.test.js`

## Critique
- 1: → Spec value 1
- 2: → Spec value 1
- 3: → Spec value 1
- 4: → Spec value 1
- 5: → Spec value 2
- 6: → Spec value 1
- 7: → Spec value 1
- 8: → Spec value 1
Owner: agreed 26-12, values 9f7c1158, main f76c8e355

## Commands
The plan keeps these files beside its selected lanes, and adds one unsplit `_reads` CI job when another lane has readers.

| Check | Reader behaviour |
|---|---|
| `check --plan` | Prints `_reads:` with its test files; `may read`, `readers unknown` and `reads not scanned` explain uncertain or failed scans. |
| `check`, local `ship` and the merge gate | Run extra readers alone, without saving or reusing their green; readers keep a complete run complete and eligible to post. |
| A profile that narrows a lane | Merges that lane's readers into its affected files; the profile still decides whether the run is narrowed. |
| `check --lane _reads` | Rebuilds the readers from the diff and runs only readers outside selected lanes; an empty or failed scan fails with `no lane ran`. |
| `check --all` | Runs every lane as before; version-only changes add no readers. |

`_reads` and `_all` are reserved job names. The scan reports helper reads and unproven root-level names without running them.

## Status
Built; tests first: beb730480. Includes the reader scan, planner and callers, the `_reads` job, printed lines and `docs/checks.md`.
