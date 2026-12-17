<!-- template: spec v4 -->
# Spec: the mechanical check, the cheap known reds in seconds (story #996)

Use case: a builder reports "built" and the owner finds the same four cheap reds again at ship or in CI.

## Problem
Four reds recur and each costs a CI round (a push, a wait, a fix commit): a new `trickster <verb>` in a skill or doc that
`test/phase4b-docs.test.js` `COMMANDS` lacks; a new test file in no lane's `files` or `testGlob` (`test/lane-guard.test.js`); a git
fixture built outside `projectTemplate` or a file over 260 lines (`test/fixture-budget.test.js`, `lintFile`); a changed hook
refusal text that `test/unit/hook-refusal-texts.test.js` still expects the old way. Each is known, each is quick to find, and none
names its fix. This is the first part of #967 (scripts do the mechanical steps, not the agent); no other part is here.

Threat model: a sloppy agent, not a hostile one: it skips the run, runs it before its last commit, or leans on another story's run.

## Decisions (owner, 17-12; recommended answers marked)
One command, `trickster check --mechanical`, runs only these four and takes seconds. The builder runs it before its report. A red
names the exact fix line (file and entry). Open, each recommended yes: the hand-back refuses a `built` report without a run at the
branch head (value 5), `ship` runs it as a precheck (value 6), it reuses the existing test files, no second copy of the rules (value 4).

## Use cases

- A builder wants the cheap reds before its report, not in CI → Spec value 1
- A builder wants the red to say which line to add, and where → Spec value 3
- The owner wants "built" to mean the mechanical run was done at this commit → Spec value 5
- The owner wants ship to catch the same four reds when a builder skipped them → Spec value 6
- A maintainer wants a fifth check added without new machinery → Spec value 2

## User journeys

First and daily:
- 1. edit, commit 2. `trickster check --mechanical` green in seconds 3. report with the fact line → test: mechanical-green
Failure and recovery:
- 1. a skill names `trickster agents`, `COMMANDS` lacks it 2. red: `add "agents" to COMMANDS in test/phase4b-docs.test.js` 3. add, rerun green → test: fix-line-docs
- 1. a new test file in no lane 2. red names the file and the lane list entry to extend → test: fix-line-lanes
- 1. a report with no run at the head 2. hand-back refused with the command → test: hand-back-needs-run
Another person or machine:
- 1. a project without these four test files (not trickster itself) 2. the check skips the absent ones and says so → test: absent-files
Leaving and off:
- 1. profile light, a Codex job, a story without a branch 2. no run is asked → test: no-requirement

## Spec values

1. `trickster check --mechanical` (a new option of `scripts/lanes/check.js`, which is at its line limit: one call into a new
   `scripts/checks/mechanical.js`) runs the four checks over the working tree and prints one line per check: `ok`, or `red` with its fix
   line. Exit 1 when any is red, else 0. It starts no lane and posts nothing. `--all`, `--lane` and `--light` are refused with it;
   `--story <id>` is allowed and names the run's story.
2. A table maps each check to its source of truth: `docs-commands` to `test/phase4b-docs.test.js`, `lane-lists` to
   `test/lane-guard.test.js`, `fixture-budget` to `test/fixture-budget.test.js`, `file-length` to `lintFile` over the changed files,
   `hook-refusals` to `test/unit/hook-refusal-texts.test.js`. A new check is one entry: a test file and a function turning its
   failure into a fix line.
3. Every red prints the failing assertion's own message, then `fix: <file>: <what to add>`: a verb to `COMMANDS` (read from the
   failure), the test file to the `files` of the lane whose folder or `testGlob` fits, the fixture to `projectTemplate` or the entry in
   `test/helpers/fixture-budget.js` to lower, the file to split (its length and the limit), the old text the test expects beside the
   new one. A red whose fix cannot be read prints `fix: see <test file>`; it is never silent.
4. No duplicate logic: the command runs those test files only (`node --test <file>`, argument arrays, a timeout each) and reads their
   failures; the docs, lane and budget rules stay in their tests. The file-length check calls `lintFile` as ship does. A test file
   absent in the project is skipped with `skipped: <file> not here`, never red.
5. A run writes a `runs.jsonl` row (`kind: "mechanical"`, `story`, `commit`, `dirty`, `green`) through `appendRun`. A builder's `built`
   (`scripts/hooks/built-gate.js`, one more proof beside the end check of #904) is recorded only when the last such row of that story is
   green, not dirty, at the fact line's commit (the branch head for `DONE`); else no fact and one finding `built: no green "trickster
   check --mechanical --story <id>" at <sha9>`. The existing hand-back matcher refuses the same case, exit 2, with that command. Same
   exceptions as #904: profile light, Codex, no branch, an unreadable log pass.
6. `ship` runs the check as a precheck before it pushes: red stops the ship with the fix lines; green adds nothing to the PR text.
7. Cost: a test measures the run on this repo and fails past 30 s; it never runs a lane or the whole suite.
8. `docs/checks.md` and `agents/builder.md` name the command as the builder's step after the end check, before its report.

## Touches

**Files and callers**: new `scripts/checks/mechanical.js` (values 1-4, 7); one call in `scripts/lanes/check.js`; one proof in
`scripts/hooks/built-gate.js`; one call in `scripts/ship/ship.js`; `scripts/lib/runs.js` (the row kind); `agents/builder.md`,
`docs/checks.md`. **Old tests**: the four source tests stay as they are. **Lanes**: unit, story, docs.

## Alternatives and non-goals

Rewrite the four rules as functions beside the tests: faster, but a second copy that drifts (value 4). Let the check write the `built`
fact itself: declined in #904 for the same reason. Not here: the rest of #967 (titles filled by a hook, tokens per story and step),
other known reds, fixing the red for the builder, a lane run.

## Design probe

Uncovered: a hook refusal text changed in the same branch as its test (both green, the check too); a test file renamed, so a lane
list holds a stale entry (lane-guard says it, the fix line says remove it).
General form: one table of known reds, each a test file plus a reader of its failure; later parts of #967 add entries or steps, not a second runner.
Wins: four CI rounds move to the builder's last minute.
Cost: a few node starts per run.
Changeability: a new red is one table entry and one test.

## Rollout

No config format change. An older pinned copy lacks the option and the proof: a builder there is not asked for the run.

## Contract

New: the option `--mechanical`, the row kind `mechanical`, the finding of value 5. Kept: the plain check, `--light`, ship, the end check.

## Test plan

Journey mechanical-green
  A clean fixture: all four ok, exit 0, no lane started, a green row at the commit; `--all` with it is refused.
Journey fix-line-docs
  A skill naming a missing verb, a fixture outside `projectTemplate`, a 261-line file, a changed refusal text: exit 1, each red
  prints the fix line with the file and the entry.
Journey fix-line-lanes
  A test file in no lane: exit 1, the red names the file and the lane list entry to extend.
Journey hand-back-needs-run
  No row, a red row, another commit, another story's row, a dirty row: the hand-back exits 2 with the command; a green row passes.
Journey absent-files
  A project without the four test files: skipped, exit 0.
Journey no-requirement
  Profile light, Codex, no branch, an unreadable log: no refusal.
Rules: the run stays under the seconds budget; ship stops on a red; the builder card names the command.

## Status
Draft 17-12, awaiting the critic and the owner's Q&A on values 4, 5 and 6 (all recommended yes).
