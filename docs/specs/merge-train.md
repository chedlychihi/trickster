<!-- template: spec -->
# Feature spec: the merge train (story #291; owner Q&A 28-11, 3 rounds incl. the spec review's)

Feature: approved PRs merge together, tested once. The orchestrator (or `trickster merge --train`) puts every ready PR
  onto the base, runs the merge gate once, and merges them all when it is green; a red train is split in halves until
  the bad PR is found. Ship runs only the lanes of its changed files, and this repo's lanes are split so that this is
  a real saving. Folds in #229's "no repeated suites" and #64 step 20's lane split.
Goal: merging N approved PRs costs about one full suite, not 2N (today ~1 h for 5 PRs on this PC).
Who: the owner and every collaborator with merge rights; the orchestrator in attended and Away modes.
Compared with: GitHub's merge queue (batches, a PR pushed while queued leaves it), Bors (batches, bisects a red
  batch, comments on the PR), GitLab merge trains. Like Bors: one combined run, split on red, a PR comment on red.
Builds after: #278 (its `localGate {local:true}` and bump-after-green), #288 (safe kills in tests).

## Flow

1. Ready: everything `trickster merge <pr>` checks today (`scripts/ship/merge.js:32-44`), plus the story's
   `approved` fact (`facts.js`), Look OK where the story needs one, no conflict with the base.
2. Start (owner: automatic): only when `trickster.autoMerge` is true, the orchestrator starts a train when 2 or more
   PRs are ready, or one ready PR has waited `merge.trainWaitMinutes` (default 15); otherwise one line "N PRs ready:
   trickster merge --train". By hand: `trickster merge --train`. `trickster merge <pr>` stays for one PR.
3. Away (owner: Away merges trains): Away may start and merge a train; `merge.js:24`'s Away refusal and
   `skills/orchestrate/modes.md` change for trains (a single `merge <pr>` in Away stays refused).
4. Lock: a new merge lock (`<git common dir>/trickster/merge`) is held by `merge <pr>` and `--train`; a second start
   prints `a merge is running (PR …)`.
5. Pick: at most `merge.trainMax` ready PRs (default 6), batch order, then oldest first. A High-risk PR (#290) rides
   alone; without #290 every PR batches.
6. Build: the tip is made without a checkout: `git merge-tree --write-tree` + `commit-tree` per PR onto the current
   base, held in `refs/trickster-merge/<pid>` (cleared by `clearStaleRefs`). A PR conflicting with the ones before it
   leaves with `red {pr, reason: "conflicts with PR #n"}`; the rest go on.
7. Version (owner: on the train's last PR): on the dev channel the Version commit goes on the last PR's head of the
   group (a branch behind the base is first merged up to date with `origin/<base>`, never reset, #312), and the gate
   runs on the tip including it (`localGate {local:true}`); it is pushed only when green (#278). Never a commit on the
   base itself; a Version commit that no longer merges into the tip stops the train with nothing pushed.
8. Gate: the merge gate runs once on the tip: the lanes of every file the train changes. A PR that changes no
   file over the base and the PRs before it (0 changed files) leaves red, never green (#312).
9. Green: before each `gh pr merge`, `ls-remote` checks the base is still at the sha the tip was built on and the PR's
   head is the one tested; each PR merges in order with its own merge commit, pinned with `--match-head-commit`;
   each story gets `merged {pr, base, sha, train: n}`. After the last merge, one dev tag for the group, only if
   `origin/<base>^{tree}` equals the gated tree.
10. Red (owner: split in halves): the train splits by order; each half is rebuilt on the current base (after any
    half that merged) and gated; green halves merge as in 9; a red half splits again until one PR is red. That PR
    gets `red {pr, lane, tests}`, a needs-you line and a PR comment naming the lane and the failing tests (as Bors).
    A single PR's red is not retried.
11. Races: the base moved (another merge) → stop before the next merge, rebuild the rest on the new base; a PR pushed
    while in the train leaves it (as GitHub's queue) and the rest restart. Nothing merged is undone; nothing
    unmerged was pushed.

## Lanes and ship (owner: split lanes properly)

- Ship runs only the lanes its changed files map to (today's light check, `ship.js:108`, `plan.js:52-65`).
- This repo's `trickster.config.json` lanes are split so each test file runs in the lane of the code it tests: new
  lanes for ship and merge (`scripts/ship/**`), install and update (`scripts/install/**`), the shared library
  (`scripts/lib/**`), each with its own test files; `unit` keeps only the tests no lane names, and `fallbackLane`
  stays `unit` for unmapped code. A check (`doctor`) lists test files no lane names, so the split cannot rot.
- The full suite runs once per train. The 8.3 TEMP run stays a manual CLAUDE.md rule (no repo paths in the core).

## Shows in

- Chat and notices: `Train: PR #a, #b, #c: green, merged as vX` or `red: split …`, one line each.
- Dashboard In flight band (#342): one row per train (`train · n PRs`), its record's `steps` sync → merge gate → merge → tag
  drawn as the graph (`<state>/checks/<id>-train-<pid>.json`).
- Each story's log: `merged (train of n)` or `red (train: lane …)`.

## Spec values

- `trickster merge --train [--max <n>]`; config `merge.trainMax` (≥ 1, default 6), `merge.trainWaitMinutes` (≥ 1,
  default 15) in the SCHEMA and DEFAULTS; no migration step (optional keys with defaults). On `prGate.ci: "github"`
  (`github-merge-train.md`): `merge.trainRebuilds` (≥ 0, default 2), how many times a run rebuilds its train when the base
  or a member moved; the CI wait is `prGate.ciWaitMinutes`.

## Who can do what

The owner and collaborators start a train by hand; the orchestrator starts one by the rule above. Agents never start a
train. Every PR passes every check `trickster merge <pr>` asks; the train only shares the gate run.

## Not included

Hosted CI; GitLab-style per-PR stacking; retrying a red single PR; forks; priority or jump-ahead.

## Test plan

`test/merge-train.test.js` (pure rules) and `test/journeys/merge-train.test.js` (fake gh, fake lanes), failing today:
1. Ready: missing approved fact, Look OK, local status or tests-first → not picked.
2. Pick: at most trainMax in batch order; a High-risk PR alone; no auto-start without autoMerge (one ready line).
3. Build: merge-tree tip; a conflicting PR leaves with `red` naming the other PR; no checkout touched.
4. Green: one gate run for 3 PRs (counted), 3 merge commits in order, the Version commit on the last PR only, one tag,
   three `merged` facts with `train: 3`.
5. Red: PR 2 of 4 breaks a lane → halves rebuilt on the current base, 1, 3, 4 merge, PR 2 gets `red`, a needs-you
   line and a comment (fake gh records it); gate runs ≤ 5.
6. Races: base moved before a merge → rest rebuilt; a PR pushed mid-train leaves it; nothing unmerged pushed.
7. Lock: a second `merge` while a train runs is refused; refs gone after green, red and a thrown error.
8. Away: a train merges in Away; a single `merge <pr>` in Away is still refused.
9. Lanes: a change under `scripts/ship/**` runs the ship lane, not `npm test`; `doctor` names a test file no lane maps.
10. Config: `merge.trainMax` / `merge.trainWaitMinutes` 0 and non-integers refused.

## Status

Spec agreed 28-11 (owner Q&A, 3 rounds); spec review gaps settled. Tests first: commit "Tests first: #291 merge train
(failing)" (18 failing: 9 journeys in `test/journeys/merge-train.test.js`, 9 rules in `test/merge-train.test.js`; the
train's module `scripts/ship/train.js` exports `pick`, `startRule`, `halves`).

Built (#291): `trickster merge --train [--max <n>]` (`scripts/ship/train.js`; `merge.js` shares its ready checks and
holds the merge lock; `merge-gate.js` marks a lane or audit red so a train splits on it; `dev-release.js` split into
`versionCommit` and `publish`), `merge.trainMax` / `merge.trainWaitMinutes` (config, no migration), `doctor`'s note
of test files no lane names, this repo's lanes split (ship, install, lib; `unit` names the rest), the orchestrate
skill's start rule and Away trains, and a Running now row per train (`<state>/checks/<id>.json`, `train · n PRs`,
lane "merge gate"). Not built: the heavy-job slot for a train's gate (a single merge's gate takes none either); High
risk reads the story's `risk` field, absent until #290.

Fix #312 (the first real train, 28-11: a split half gated on the bare base, a Version commit on a stale branch, the
right half never run): tests first: commit "Tests first: #312 train split, stale branches, both halves (failing)"
(`test/journeys/merge-train-split.test.js`; the fixture's `behind` option models PR branches behind the base).
Built: a stale branch merged up to date before its Version commit (a plain `trickster merge <pr>` too), a PR that
changes no file over the base and the PRs before it red (the rest go on), a group whose Version commit drops out of
the tip stopped before any push, no Version commit pushed unless GitHub says the PR is `MERGEABLE` (`UNKNOWN`, computed
lazily, asked again for 30 s, then refused naming it), a refused `gh pr merge` stops the train naming the PR, and a PR
left red for conflicts makes the train's run red (test/journeys/merge-train.test.js "build: a PR conflicting …").
