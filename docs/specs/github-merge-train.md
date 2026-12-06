<!-- template: spec -->
# Feature spec: the merge train on the GitHub CI route (story #702)

Route: risky (a merge gate): needs the security-reviewer's APPROVED at the PR head. Builds on `merge-train.md`, `one-ci-loop.md`.

## Status
Draft 06-12, owner questions open. No code, no tests. A claim not read in code is marked "not verified".

## Problem
With `prGate.ci: "github"` the train refuses at `train.js:213` ("not available yet; merge one at a time"). The serial
train of `ci-route.md` value 7 was specced and never built. A single dev-channel merge does this today:
- `merge.js:139` `devHead` builds the Version commit; `publish` pushes it and `dev-release.js:146` waits for CI on it.
- The merge adds a Version commit to the base. Every other open PR is then refused by `ci-merge.js:59` ("behind
  <base>: merge it in, CI runs again"): merge the base in, push, CI again (about 7 min), reviewed again.
- N approved PRs cost N CI rounds in series plus N-1 re-syncs. The local route shares one gate (`train.js:116`).
- Away mode can merge nothing on this route.

Value: N approved PRs cost one CI run (more when red), one Version commit, one tag. Away can merge a group.

## Designs and cost
A. Train branch and train PR (recommended).
   - `build` (`train.js:44`) makes the group's tip on the current base (merge-tree, no checkout). On the dev channel
     one Version commit goes on the tip. The tip is pushed as `trickster-train/<id>` and a PR is opened for it.
   - CI runs once on the tip (`waitChecks`, `pr-checks.js:68`). Green: the train PR merges with a merge commit pinned
     to the tip (`--match-head-commit`). Member PRs show as merged because their heads are in the base (not
     verified). One tag on that merge commit.
   - Cost: one 7 min run per train, plus log2(N) runs when red. About 120 new lines in `scripts/ship/train-github.js`.
   - Why a PR: the workflow runs on `pull_request` and `workflow_dispatch` only (`trickster-ci.yml:3-6`), and `isRun`
     (`pr-checks.js:14`) accepts only a `pull_request` run of `trickster-ci`. A bare push gets no required check.
B. GitHub merge queue.
   - Needs a `merge_group` trigger in the workflow, `isRun` widened, and the queue rule on the repo (plan limits: not
     verified). The queue builds its own branches: no Version commit step, no tag hook, no split of ours. Not recommended.
C. Serial merges, an approval survives a clean base merge.
   - Each PR head still changes, so the check must run again on that content; skipping it breaks the first safety rule.
     Only a base moved by version-only commits is safe (`one-ci-loop.md` Part 2). Saves re-syncs, not the N runs.

Recommend A: the local train's shape (`runGroup`, `train.js:91`) with the gate on GitHub; no workflow change.

## Contract (design A)
1. `merge --train` on `prGate.ci: "github"` takes the ready PRs (`ready()`, `pick`, as `train.js:215-221`).
2. Left out, merged alone with `merge <pr>`: a PR whose `route` falls back (touches `trickster.config.json` or
   `.github/**`, `ci-merge.js:43`), a fork, a protected head (`dev-release.js:116-117`).
3. A PR that conflicts with the base or an earlier member leaves red with its reason (`train.js:98-101`).
4. Dev channel: one Version commit on the tip (a sha-level split of `bump`, `dev-release.js:43`). Member branches are
   never pushed to.
5. Push the train branch, open the train PR, wait for the required check on its head, then `decideChecks` (`ci-merge.js:98`).
6. Before the merge, base and each member head equal what was built (`train.js:128-137`). Else rebuild and gate again.
7. Merge the train PR. One `merged {pr, base, sha, train: n}` fact per member (`train.js:158`). One tag `v<version>`
   on the merge commit (`tagMerge`, `dev-release.js:161`). The train branch is deleted.

## Safety gates that stay
- The required check green on exactly the content that reaches the base: the tip sha is checked and the merged tree
  must equal the tip tree (`train.js:169`).
- Reviews bound to a sha: `ready()` per member at its head, approved fact (`merge.js:91-92`). A member pushed
  during the train leaves it (`train.js:134`). High risk rides alone (`pick`); the risky-route test is not verified.
- Protected branches: the base moves only by the train PR's merge, never by a push. A required-review rule on the
  train PR would block it (not verified for this repo).
- A PR touching `trickster.config.json` or `.github/**` falls back to the local gate and never joins.

## Failure cases
- One PR red: the train PR's check does not name the PR. Split in halves (`halves`, `train.js:40`), each half a new
  tip and a new CI run. The single red PR gets the `red` fact, a needs-you line and a comment (`redPr`, `train.js:74`).
- Conflict inside the group: found by `build` before any CI; that PR leaves red, the rest go on.
- Base moved meanwhile: rebuild, push, new CI run.
- Version commit and tag: one per train. A split uses the number of the half that merges. `tagMerge` never moves a tag.
- Train stops half way: a stale train branch and PR. `clearStaleRefs` (`train.js:211`) learns to close them (how it
  works today: not verified). A rebuild deletes the old branch first.
- Not verified: a draft PR may skip `pull_request` runs (open it ready); the `pr-format` hook may refuse the PR body.

## Reuse and touches
Reuse `pick`, `halves`, `build`, `redPr`, `ready`, `waitChecks`, `tagMerge`. Touches: `train.js` (`:213` becomes a
dispatch), new `train-github.js`, `dev-release.js` (tip-level bump), `ci-route.md` (value 7 points here),
`skills/orchestrate/modes.md`. No config key, no migration.

## Test plan
`test/journeys/github-merge-train.test.js` (fake gh, real git fixture), failing today:
1. Green: 3 ready PRs: one train branch, one CI wait, one merge, 3 `merged` facts with `train: 3`, one Version commit,
   one tag. The "not available yet" refusal is gone.
2. Left out (`.github/**`, config, fork, protected head); a conflicting PR is red, the others merge.
3. Red check: halves pushed and waited for; the red PR gets fact, needs-you line, comment; at most 2N-1 waits.
4. Base moved before the merge: rebuilt; a member pushed meanwhile leaves. No member branch or base is pushed to.
5. A thrown error leaves no train branch, no open train PR, no lock. Single `merge <pr>` and the local train unchanged.

Out of scope: the merge queue; carrying a green across a version-only base move; forks; priority.

## Owner questions
1. Which design? (a) A, train branch and PR [pick]; (b) C only, serial, N CI runs stay; (c) B, the merge queue.
2. Version commit and tag: (a) one per train [pick, as the local train]; (b) one per member PR (N tags, N more CI runs).
3. A red train: (a) split in halves, a CI run each [pick, as the local train]; (b) stop, name no PR, go serial.
4. Away mode: (a) Away may merge a train on this route [pick, as `merge-train.md` Flow 3]; (b) by hand only.
