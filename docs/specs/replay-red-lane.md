<!-- template: spec v3 -->
# Replay a red lane on the merge base (#837)

Feature: a lane that is red on a PR is run again on the merge base; the same failing test files there mean the PR is not charged.
Goal: a red the base already has never blocks a PR that did not cause it.
Who: every project that runs `trickster check`, `ship` or the merge gate with node test lanes.
Flow:
  1. A lane finishes red on the PR (`check`, `check --no-post` in CI, `ship`'s light check).
  2. If the lane is eligible (Spec values 2-3), trickster checks out the merge base in a temp folder and runs the lane's
     command narrowed to the PR's failed test files, once.
  3. Every failed file of the PR also fails on the base, and the base run is complete: the lane passes with the note
     `<lane>: already red on main (base <sha9>)` and the run row records it.
  4. Anything else (a file that fails only on the PR, a green base, a crash, a timeout): the lane stays red; one line
     says why the replay did not decide.
Who can do what: nobody chooses per run; the project turns it off with `check.replayRedOnBase: false`.
Created / changed: a temp worktree, removed after the replay; `runs.jsonl` rows gain `redOnBase`; a new config key.
Ends / cleanup: the temp folder and its git worktree are removed on success, failure, Ctrl+C and SIGTERM; a folder left
by a dead process is removed before the next replay (`withBase` does both).
Settings: `check.replayRedOnBase` (default `true`).
Notifications: the note line on stdout, once per passed lane.
Reuse: extends `withBase` (`scripts/lanes/base-worktree.js`: detached worktree in the temp folder, `devEnv.linkDirs`
junctions, stale cleanup), `mergeBase` (`scripts/lanes/plan.js`), `subset` (`scripts/lanes/cache.js`), `runLane`, and
the failed-file list `failed` of `file-fails.js` (#703). No new reporter, no new worktree code.
Not included: comparing test names inside a file (v1 compares file names); replaying lanes that are not `node --test`
lanes; the screenshot lane; a dashboard view; changing the saved-cause record (#703).
Open questions: none (owner answer 09-12: pass the lane, print the note).

## Spec values

1. **When it runs.** Only after a lane is red, never for a green or reused lane, and only for the red lane's failed files:
   the replay command is the lane's command with its test paths replaced by those files (`subset`, which the lane's
   approval already covers). A red lane costs one extra run of the files that failed, not of the lane. Lanes replay
   one after another, after all lanes have finished, so the replay never slows the first results.
2. **Eligible lanes.** A lane whose command is `node --test <plain paths>` (`testParts`) and whose result carries a
   complete `failed` list: the reporter wrote its end line, the list is not cut, the lane did not time out. Any other
   red (a plain script, `unapproved`, `lock timeout`, a timeout) is never replayed and stays red; the line is
   `<lane>: replay on main inconclusive (no complete list of failing files)`.
3. **The verdict (v1: compare file names, yes).** Replay result `R`, PR failed set `F` (files relative to the root,
   forward slashes, as `readFails` gives them):
   - `R` is red with a complete failed list `B`, and every file of `F` is in `B`: **red on main**, the lane passes.
   - A file of `F` not in `B` (it fails only on the PR, a NEW failing file; it also covers a file the base lacks): the
     lane stays red. This is part of v1.
   - `R` green (the base passes those files): the lane stays red.
   - `R` is a timeout, a runner crash, an incomplete list, an error, `unapproved` or a lock timeout: the replay is
     **inconclusive** and never counts as red on main; the lane stays red, the line is
     `<lane>: replay on main inconclusive (<why>)`, `<why>` one of `timeout`, `no complete list of failing files`,
     `replay failed to start`.
   - Known limit of v1: a file red on both sides passes even when the PR adds a second failing test inside it (names
     are not compared). The note names the files, so the owner can see it.
4. **The note.** On a pass, one line on stdout, after the lane's `red` line: `<lane>: already red on main (base
   <sha9>)`. The lane's status in the run becomes `skipped` with reason `already red on main (<sha9>)`; the check's
   exit code counts the lane as not red. `<sha9>` is the first 9 characters of the merge base.
5. **Evidence.** The same fact goes into the check's `runs.jsonl` row: `redOnBase: [{ lane, sha, files }]` (`sha` the
   full merge base, `files` the failed files, 50 at most). The saved-cause record of #703 is not written for a passed
   lane. A `skipped` lane is never saved as a green and never reused: the next run replays again.
6. **The merge base.** `mergeBase(root, base)` (origin/<base> first). The checkout is `withBase(ctx, base, run, {
   commit: <merge base sha>, prefix: "trickster-replay-", label: "replay" })`: a detached git worktree under
   `os.tmpdir()`, in a folder named `trickster-replay-<pid>-*/base`, never inside the repository or its worktrees.
   Copies made for it follow the repo rules: `copyTree` (`scripts/lib/artifacts.js`), never `fs.cpSync`, links refused;
   `devEnv.linkDirs` (default `node_modules`) are junctions to the checkout's own, removed first so git never deletes
   through them. Unavailable merge base (a shallow clone without it): inconclusive, `replay failed to start`.
7. **Windows first.** Folders compare as `fs.realpathSync.native` values (8.3 short names, case). The replay starts the
   lane through the normal runner (argument arrays, no shell string, the worker's tree kill). Failed paths are
   forward-slash and relative to the replay folder, then to the root, never absolute.
8. **Cost.** Only after a red lane, only its failed files, one run per red lane, no retry. On a red lane with a failing
   file the replay is at most the time of the failed files; on a green run it is zero. The lane keeps its own timeout.
9. **Setting.** `check.replayRedOnBase`: boolean, default `true`; any other value is refused at config load with
   `check.replayRedOnBase: must be true or false`. `false`: no replay, today's behaviour. No migration step: the key is
   optional and the default needs no config edit; the change is in `CHANGELOG.md`.
10. **Where it applies.** Every place that runs lanes through `check.js`'s `lanes()`: `check`, `check --all`,
    `check --no-post` (CI), `ship`'s light check. The merge gate's own lane runs (`merge-gate.js`) do not go through
    `lanes()`, so the gate stays strict and does not inherit the replay. A run with an unrun lane (ship's fail-fast
    light check, a custom local check) is never replayed. A forced single lane (`--lane`) replays too.
11. **Text is data.** File names come from code under test: scrubbed and printed as plain text, never run, never used
    as a path outside the replay folder.

## Touches
**Files and callers**: new `scripts/lanes/replay-red.js` (about 70 lines: `replayRed(ctx, lane, result, { base })` returns
`{ verdict, sha, files, why }`), called from `scripts/lanes/check.js` (257 lines, 260 is the limit: at most 3 lines
added, else the call moves into `replay-red.js`); `scripts/lib/runs.js` (`appendRun` writes `redOnBase`, about 3 lines);
`scripts/lib/config.js` (244 lines: `check: obj({ replayRedOnBase: bool })` and the default, 2 lines);
`scripts/lanes/cache.js` (`subset` already exported); `docs/checks.md` (the note and the key); `CHANGELOG.md`.
`scripts/lanes/base-worktree.js` is reused as is. New tests: `test/replay-red-lane.test.js`,
`test/helpers/replay-red.js`, both already in `trickster.config.json`'s `unit` lane (`files` and `command`).
**Old tests**: tests that print a lane's exact line set or assert `runs.jsonl` rows with `deepEqual` (check output
tests under `test/journeys/lanes.test.js`, `test/cause-records-writers.test.js`); builders name any spec miss in the report.
**Lanes**: unit.
**Build items**: 1 (one phase).
**In flight**: #703/#700 files (`file-fails.js`, `rerun-record.js`) are read, not changed.

## Alternatives and non-goals
Replaying the whole lane: refused, a red lane would cost its full time twice; failed files are enough. Comparing test
names: later, when v1's limit shows in practice. Replaying on a cached "main is red" record: refused, it goes stale; the
replay is the proof. Failing the lane with a note instead of passing it: the owner chose pass (09-12).

## Design probe
Uncovered: base red for another reason (timeout, crash), no merge base, a non-node lane: all inconclusive, the lane
blocks (value 3). A new failing test inside a red file: the v1 limit. Ctrl+C: `withBase` cleans up.
General form: one function `replayRed(lane result, base)`; check, CI and the gate share it and the `withBase` folder.
Wins: a PR is no longer held by a red it did not cause; the owner reads the note and the `runs.jsonl` row.
Cost: only after a red lane, only its failed files, once; zero on green runs; no new CI minutes except for red PRs.
Changeability: the verdict is one function; comparing test names, a second base or another lane type changes only it.

## Rollout
Default on. A project that does not want it sets `check.replayRedOnBase: false`. A new PR is judged by the pinned
copy's code until the next version.

## Contract
`runs.jsonl` row: `redOnBase: [{ lane: string, sha: 40-hex string, files: string[] }]`, present only when a lane was
passed this way; fields are only added. The note line format is fixed: `<lane>: already red on main (base <sha9>)`. The
inconclusive line: `<lane>: replay on main inconclusive (<why>)`.

## Test plan
`test/replay-red-lane.test.js` (a real project fixture, `check --all --no-post`, `test/helpers/replay-red.js`):
  1. the same failing file on PR and base: exit 0, note names the lane and the base sha.
  2. the passed run's `runs.jsonl` row holds `redOnBase` with lane, full sha and files.
  3. a new failing file on the PR still blocks, no note, and the replay ran it on the base.
  4. a file red on the PR and green on the base blocks, no note.
  5. a replay whose test runner crashes is inconclusive and never counts as red on main.
  6. a red lane that names no failing file (not a node test lane) blocks with the inconclusive line.
  7. the replay runs once, only the failed file, in a `trickster-replay-` folder outside the repository.
  8. the replay folder and its git worktree are gone after the run.
  9. `check.replayRedOnBase: false`: no replay, the lane blocks.
  10. `check.replayRedOnBase: "yes"` is refused with a message naming the key.
Not tested here (build adds when its code exists): the replay timeout (the lane minimum is 1 minute, so its test belongs
with a stub runner in a unit test of `replayRed`), and Ctrl+C cleanup (covered by `withBase`'s own tests).
  11. (unit, stub runner) `test/replay-red-unit.test.js`: the replay timeout is inconclusive; the same failure on the base
  is red on main; a green base keeps the lane red.
  A passed lane posts the PR status as SUCCESS with the note in the description; it is never saved as a reusable green.
Test files: `test/replay-red-lane.test.js`, `test/replay-red-unit.test.js`, `test/helpers/replay-red.js`

## Status
09-12: spec and tests first written, no production code. Tests first: see the branch's first commit; each of the ten
tests fails today because the feature is missing. Next: build `scripts/lanes/replay-red.js` and the three small edits.
09-12 (owner decision, open question closed): a lane passed this way posts the PR status as SUCCESS with the note in the
status description (`Local checks passed; already red on main: <lane> (base <sha9>)`); the PR is not charged for a red
main already has. The run's local certificate is incomplete (`complete: false`) and the lane is never saved as a reusable
green. Built: `scripts/lanes/replay-red.js`, small edits to `check.js`, `runs.js`, `config.js`, `ship/status.js` (`post`
takes the description). The replay command parses `<runner> --test [flags] <paths>` itself (the fixture's `T/` paths are
not `test/` paths). A spec miss in the tests: the replay-folder test took `realpath` of a folder already removed.
14-12 (#952): two exceptions, never replayed. A clean tree whose merge base is the checked commit itself (main, a branch
with no commit yet) stays red with `<lane>: red on main itself`; `check --all` without `--no-post` stays red with
`<lane>: red, the full check compares with nothing`. Spec: `docs/specs/main-red-shows.md`.
