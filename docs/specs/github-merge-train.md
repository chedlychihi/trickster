<!-- template: spec -->
# Feature spec: the merge train on the GitHub CI route (story #702)

Route: risky (a merge gate): needs the security-reviewer's APPROVED at the PR head. Builds on `merge-train.md`,
`one-ci-loop.md`. Test plan: `github-merge-train-tests.md`.

## Status
Decided 06-12 (owner Q&A, below). Spec only: no code, no tests yet. A claim not read in code is marked "not verified".

## Problem
With `prGate.ci: "github"` the train refuses at `train.js:213` ("not available yet; merge one at a time"). A single dev
merge adds a Version commit to the base, so every other open PR is "behind" (`ci-merge.js:59`): re-sync, CI again (about
7 min), reviewed again. N approved PRs cost N CI runs and N-1 re-syncs, and Away can merge nothing on this route.
Value: N approved PRs cost one CI run (more when red), one Version commit, one tag; Away can merge a group.

## Decisions (owner, 06-12-2026)
1. Design A: a train branch and a train PR (the workflow runs on `pull_request` only, `trickster-ci.yml:3-5`, and
   `isRun` accepts only that, `pr-checks.js:131`: a bare push gets no required check).
2. One Version commit and one tag per train; one `merged` fact per member PR.
3. A red train is split in halves, a CI run each; the green half merges (`halves`, `train.js:40`).
4. Away may merge a train on this route (as `merge-train.md` Flow 3; `train.js:206`). A single `merge <pr>` stays refused.

## Rejected
- GitHub merge queue: needs a `merge_group` trigger, a widened `isRun`, no Version or tag hook, no split of ours.
- Serial merges that keep an approval over a clean base merge: the check still has to run on each new content.

## Contract
`trickster merge --train [--max <n>]` on `prGate.ci: "github"`. The refusal at `train.js:213` goes; `--max` as today.
1. Lock, recover (4), `ready(approved)` per open PR, `pick` (`train.js:215-221`). None: `Train: no PR is ready`, exit 0.
2. Left out with `PR #n left the train: <why>` (the `redPr` needs-you line; merge it alone with `merge <n>`): `route()`
   falls back (config or `.github/**`, `ci-merge.js:43`); a fork (`isCrossRepository`); a protected head; a head named
   `trickster-train/*`; a conflict with the base or an earlier member, or no change over them (`build`, `train.js:44`).
3. Group: `build` makes the tip on `origin/<base>` (no checkout). Dev channel: one `Version <v>` commit on the tip
   (`nextVersion`, the bump's lower half taking a sha; `dev-release.js:43`). Nothing is pushed yet.
4. Audit the tip (`auditHead`, files = diff base..tip). Red: split (7), nothing pushed.
5. Push `trickster-train/<pid>-<n>` (the tip, the only push of the run; never a member branch or the base), write
   `<state>/train-github.json` `{pid, branch, pr, base, version, members}`, open the train PR ready (not draft), title
   `Merge train: PR #a, #b`, body the member list.
6. `waitChecks` on the train PR (`pr-checks.js:185`), then `decideChecks` (`ci-merge.js:98`): every required check green,
   a `trickster-ci` `pull_request` run of this repo, at head = tip.
7. Re-read origin: base equals the one built on (`ls-remote`), each member head equals its approved head
   (`remoteNow`, `train.js:62`). Else: a moved base rebuilds the group; a pushed member leaves, the rest rebuild.
8. `gh pr merge <train> --merge --match-head-commit <tip>`. Fetch base: its tree must equal the tip's tree (`train.js:169`).
9. Then: one fact `merged {pr, base, sha, train: n, via}` per member; a member GitHub still shows open is closed with a
   comment naming the train PR; one tag `v<version>` on the merge commit (`tagMerge`, `released`; tree differs: no tag,
   one line); the train branch deleted; `rebuildGraph`. Output: `Train: PR #a, #b: green, merged as v<v> (<sha7>)`.
10. Red (6 or 4): `Train: PR #a, #b: red: split #a | #b`; the train PR closed with a comment, its branch and state
    file removed, then each half runs 3-9 (a new branch and PR). One member: `redPr` (fact, needs-you, PR comment).
11. Cleanup (finally): the lock; the local ref; an unmerged train PR closed and its branch deleted; the state file removed.
12. Recover (start of every train): a state file with a dead pid: PR open: close it, delete the branch; PR merged: tag
    (if the tag is missing), write the missing facts, delete the branch. Then remove the file. A `trickster-train/*`
    branch with no state file is never deleted: one needs-you line. An unreadable file: the same line.

## Safety
- No merge without the required check green on the train PR's tip: step 6 at head = tip, `--match-head-commit`, step 8
  tree check. The check runs on GitHub's merge of base and tip: equal to the tip only while the base is unmoved (7).
- The repo ruleset (read, `gh api`): the base takes pull requests only (no push), no force push, no required check
  and 0 required reviews. So trickster is the only enforcer of the check: the train PR is the one way in.
- Reviews bound to a head: `ready(approved)` per member at its head; a member pushed later leaves (7); a High-risk story
  rides alone (`pick`); the risky route's APPROVED is checked in `ready` (`merge.js:87`).
- A fork's code never reaches origin (the same-repo PR run has secrets); config and workflow changes stay with the local
  gate (`route`); the Version commit never goes on a member branch.
- The train branch name comes from the pid and a counter only, never from a PR's title, branch or body; a member whose
  head starts `trickster-train/` is refused. Only what the state file names is closed or deleted.

## Reuse and touches
Reuse `pick`, `halves`, `build`, `redPr`, `ready`, `route`, `auditHead`, `waitChecks`, `decideChecks`, `tagMerge`,
`mergeLock`. Touches: `train.js` (`:213` dispatches to `train-github.js`), new `train-github.js` (~170 lines) and
`train-github-recover.js` (~60), `dev-release.js` (bump's lower half takes a sha, ~15), `merge.js` `ready` (the refused
head name, ~4), `ci-route.md` (value 7 points here), `skills/orchestrate/modes.md`. No config key, no migration.

## Parts
One part, about 250 lines of code: no split. If the build passes 300, cut Recover (12; tests 10, 11) as part 2: part 1
ships the run with its own cleanup (11), part 2 the clean-up after a killed run.

## Not verified
- GitHub marks a member PR merged when its head is in the base through the train PR's merge: step 9 closes it if not.
  Check: the first real run, or a throwaway repo.
