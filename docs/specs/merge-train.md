<!-- template: spec -->
# Feature spec: the merge train (story #291; owner Q&A 28-11, 2 rounds)

Feature: approved PRs merge together as one batch, tested once. `trickster merge --train` (and the orchestrator on its
  own) puts every ready PR onto the base in one temporary branch, runs the merge gate's full suite once, and merges
  them all when it is green; a red train is split in halves until the bad PR is found. Ship runs only the lanes of
  its changed files. Folds in #229's "no repeated suites".
Goal: merging N approved PRs costs about one full suite, not 2N (today: ship and the merge gate each run `npm test`,
  one PR at a time, ~1 h for 5 PRs on this PC).
Who: the owner and every collaborator with merge rights; the orchestrator in attended and Away modes.
Compared with: GitHub's merge queue (batches, re-tests on the combined base), Bors (batches, bisects a red batch),
  GitLab merge trains (each PR tested on top of the ones ahead). Like Bors, one combined run and a split on red; no
  hosted CI (this repo's checks are local, #282).

## Flow

1. Ready: a PR is ready when `trickster merge <pr>` would pass today except the merge gate itself: approved (review
   fact), Look OK where the story needs one, a green `local checks` status on its head, its tests-first fact, its
   template, no conflict with the base.
2. Start (owner: automatic): the orchestrator starts a train when 2 or more PRs are ready, or when one ready PR has
   waited 15 minutes; never while a train runs (one train per clone, the machine-wide lane lock as today). Also in
   Away. By hand: `trickster merge --train`. `trickster merge <pr>` alone stays for one PR.
3. Pick: at most `merge.trainMax` ready PRs (default 6, owner), in the batch's order, then oldest PR first. A PR whose
   story is rated High risk (#290) rides alone in a train of one (owner); without #290, every PR batches.
4. Build: a temp branch from the current base; each PR is merged into it in order. A PR that conflicts with the ones
   before it leaves the train with a fact `red` (`conflicts with PR #n`) and stays open (owner); the rest go on.
5. Gate: the merge gate runs once on the train's tip: the lanes of every file the train changes, the unit lane (full
   `npm test`) included whenever any PR touches its files, with the 8.3 TEMP run when any PR touches
   `scripts/lib/**`, `scripts/lanes/**` or `test/helpers/**` (CLAUDE.md).
6. Green: on the dev channel one Version commit on the train's tip, pushed only after green (#278), one dev tag for
   the whole train (owner); then each PR is merged in order with its own merge commit (`gh pr merge`, pinned with
   `--match-head-commit`), each story gets its `merged` fact. On the release channel, no bump.
7. Red (owner: split in halves): the train splits into two halves by order; each half runs the gate; a green half
   merges as in 6; a red half splits again until a single PR is red. That PR gets a `red` fact naming the failing
   lane and tests, keeps its PR open, and its story a needs-you line. A single PR's red is not retried.
8. Base moved during a train: the merge of step 6 is refused by the head pins; the train starts again from step 3
   with the new base (no partial state: nothing merged is undone, nothing unmerged was pushed).

## Ship (owner: changed files' lanes only)

`trickster ship` runs only the lanes its changed files map to (`lanes[].files`, the fallback lane for unmapped files)
and posts the `local checks` status from that run. The full suite runs once, in the train. Exception: changes under
`scripts/lib/**`, `scripts/lanes/**` or `test/helpers/**` still run the full suite at ship (CLAUDE.md's path rule).

## Shows in

- Chat and the orchestrator's notices: `Train: PR #a, #b, #c: green, merged as vX` or `red: split …`, one line each.
- Dashboard Running now: the train as one row (`train · n PRs · lane`), its PRs listed in its title.
- Each story's log: `merged (train of n)` or `red (train: failing lane …)`.

## Spec values

- `trickster merge --train [--max <n>]`; `merge.trainMax` (integer ≥ 1, default 6) in the config SCHEMA and DEFAULTS;
  no migration step (optional key with a default).
- Start rule constants: 2 ready PRs, or 1 waiting 15 min (`merge.trainWaitMinutes`, default 15).
- Temp branch `trickster-train/<pid>` (local only, removed on every path, stale ones cleared like `refs/trickster-merge`).
- One train at a time per clone: the train holds the merge lock; a second start prints `a train is running (PR …)`.

## Who can do what

The owner and collaborators start a train by hand; the orchestrator starts one by the rule above (merges stay under
the owner's auto-merge yes, as today). Agents never start a train. Safety gates are unchanged: every PR in a train
passes every check `trickster merge <pr>` would ask; the train only shares the gate run.

## Not included

Hosted CI; re-testing each PR on top of the previous ones (GitLab style); retrying a red single PR; merging PRs from
forks.

## Test plan

Tests in `test/merge-train.test.js` (rules, pure) and `test/journeys/merge-train.test.js` (fake gh, fake lanes):
1. Ready: a PR missing approval, Look OK, local status or tests-first is not picked; a ready one is.
2. Pick: at most trainMax in batch order; a High-risk PR rides alone.
3. Build: a PR conflicting with an earlier one leaves with a `red` fact naming it; the others go on.
4. Green: one gate run for 3 PRs (the fake lane counts runs), 3 merge commits in order, one Version commit and one tag,
   each story `merged`.
5. Red: with PR 2 of 4 breaking a lane, halves run, PRs 1, 3, 4 merge, PR 2 gets `red` with the lane; gate runs ≤ 5.
6. Base moved before step 6: nothing pushed, the train restarts on the new base.
7. The temp branch and refs are gone after green, red and a thrown error.
8. Ship: a change only under `skills/**` runs only the docs lane, not `npm test`; a change under `test/helpers/**`
   runs the full suite.
9. Start rule: 2 ready start a train; 1 ready starts after 15 min (injected clock); none while a train runs.
10. Config: `merge.trainMax` 0 and non-integers refused.

## Status

Spec agreed 28-11 (owner Q&A, 2 rounds); spec review next.
