<!-- template: spec v3 -->
# Fix spec: a broken main shows red (#952)

Goal: since #837 a red lane passes when the merge base has the same red. On main itself the merge base is the commit that runs, so main
is compared with itself: every lasting red passes as "already red on main", the run ends with success and the failing test is not
printed. Run 49229074225 (main, 14-12): three lanes red (one on Ubuntu, two on Windows), all jobs "success".

## Spec values

1. When the merge base is the commit the check runs on and the working tree is clean, a red lane is not replayed: it stays red, its
   failures are printed as for any red lane, and the check exits 1. One line says so: `<lane>: red on main itself`.
2. "Clean" is what the check already means by it (`before.dirty` in `scripts/lanes/check.js`): no changed file and no untracked file git
   does not ignore. The check passes it on; nothing measures it a second time.
3. The release check, `trickster check --all` without `--no-post`, never replays, on any branch. A release commit on `stable` has main
   as its merge base, so main's reds would pass there. This is meant for every such run: who asks for everything gets the bare truth. Its line: `<lane>: red, the full check compares with nothing`. With `--no-post`
   (the builder's end check, a pull request's serial run) the replay is as today, unless value 1 holds.
4. With changes on top of that commit, and on every branch or PR with commits of its own, the replay is as today.
5. A branch with no commit yet, clean: the same as main, red. Nothing on it could be blamed or excused.
6. A lane left red this way is never saved as a green and never reused; the other lanes are, as today. The run
   is never complete: a check with a red lane ends before it certifies anything.
7. `check.replayRedOnBase: false` stays as it is. No new setting.

## Touches

- `scripts/lanes/replay-red.js`, `scripts/lanes/check.js`, the file that calls the replay between them, `test/replay-red-lane.test.js`.
- `docs/specs/replay-red-lane.md`, `docs/checks.md`, `docs/changes/952-main-red-shows.md`.

## Alternatives and non-goals

- Comparing main with its previous commit: refused, a red that is two merges old would still pass.
- A setting in the CI workflow that turns the replay off on main: refused, the release check has the same hole.
- Repairing the tests that are red under it: their own changes, named when they show.

## Design probe

Relies on it: the result jobs, the nightly run and the dashboard's red runs turn red with main, which is wanted. A pull request runs on
its merge commit, so its merge base is main's tip and nothing changes for it.
Uncovered: a test that fails only sometimes was red on main before and is red again; that is the truth.
General form: a comparison needs two different things; with one it has no answer, and no answer keeps the red.
Wins: main's result, the nightly run and the release check can be trusted again.
Cost: two conditions before the replay.
Changeability: one place decides what is comparable.

## Rollout

Nothing to set. Main may turn red at once, with reasons it had before.

## Contract

The run row keeps its form: `status` red, no `redOnBase` entry for such a lane.

## Test plan

1. On the base branch itself, clean, a failing file, once as a plain check and once with `--lane <name> --no-post` as GitHub runs it: exit 1, the failing test named, the new line printed, no replay, no `redOnBase`.
2. The same commit with an uncommitted change and a failing file that also fails without it: the replay passes it as before.
3. A branch one commit ahead: as before (the existing tests stay).
4. The base branch moved on on GitHub, the checked commit is behind it and clean: red, as in 1.
5. A branch one commit ahead, `check --all`: red, no replay; `check --all --no-post` on it: replayed as before.
6. An untracked file that git ignores beside case 1: still red.
7. After case 1 the red lane has no saved green; the next check runs it again.

## Critique

Critic: spec-reviewer 14-12 at 08176d7f, 2 findings (5 in the first read, all worked in)
- value 3 reaches every `check --all` without `--no-post`, not only a release → Spec value 3: meant so
- a red lane must keep the run from being complete → Spec value 6
Owner: recommended answers, unattended 14-12, values 4f2f7583, main 0efdb5407

## Status

Draft 14-12. The critic's five findings are in (release check, what clean means, a branch with no commit, main moved on, saved greens).
