<!-- template: spec -->
# Feature spec: the merge train on the GitHub CI route (story #702)

Route: risky (a merge gate): needs the security-reviewer's APPROVED at the PR head. Builds on `merge-train.md`,
`one-ci-loop.md`. Tests: `github-merge-train-tests.md`. Parts and touches: `github-merge-train-parts.md`.

## Status
Decided 06-12 (owner Q&A); spec review round 1 done. Spec only: no code, no tests. Not read in code: "not verified".
## Problem
With `prGate.ci: "github"` the train refuses at `train.js:213` ("not available yet; merge one at a time"). A single dev
merge adds a Version commit to the base, so every other open PR is "behind" (`ci-merge.js:57`): re-sync, CI again (about
7 min). N approved PRs cost N CI runs, and Away can merge nothing here. Value: N PRs cost one CI run (more when red),
one Version commit, one tag; Away can merge a group.

## Decisions (owner, 06-12-2026)
1. Design A: a train branch and a train PR (the workflow runs on `pull_request` only, `trickster-ci.yml:3-5`, and
   `isRun` accepts only that, `pr-checks.js:14`: a bare push gets no required check).
2. One Version commit and one tag per train; one `merged` fact per member PR.
3. A red train is split in halves, a CI run each; the green half merges (`halves`, `train.js:40`).
4. Away may merge a train on this route (`train.js:206`). A single `merge <pr>` stays refused.

## Contract
`trickster merge --train [--max <n>]` on `prGate.ci: "github"`; the refusal at `train.js:213` goes. `tip` = the built commit.
1. Lock. Recover (12). Refused when Away's time is up unseen (`awayHold`, `workflow-mode.js:94`, asked when `currentMode`
   is not Away). `pr list`, per PR `ready(approved)`, then `route` and the filters (2), then `pick` (`train.js:25`): a
   left-out PR takes no `--max` slot. None: `Train: no PR is ready`, exit 0. The head `ready` judged is the head `build`
   merges, read once here; a later push is caught at 7.
2. Left out, one wording `PR #n left the train: <why>`, named only, no fact: config or `.github/**` (`ci-merge.js:43`), a
   fork, a protected head, a draft, a head named `trickster-train/*` (any case; `ready` refuses it too, so a hand-run
   `merge <train PR>` is refused), no `approved` fact at the head sha. `ready` takes `approved` only from `stands(list,
   sha)` (`review-settle.js:57`), never any approved fact of the story; none: `settleAtHead` runs, ready only if it writes
   one at that sha. `build` (`train.js:44`), after `pick`, leaves a conflict or a no-change PR: `redPr` (`train.js:74`:
   red fact, needs-you line); these take a `--max` slot.
3. `build` makes the tip on `origin/<base>` (no checkout). Dev channel: one `Version <v>` commit on it (`nextVersion`,
   `dev-release.js:24`; `bump`, `:43`, takes a sha), touching exactly `package.json` and `.claude-plugin/plugin.json`
   (checked: diff tip^..tip). Nothing is pushed yet.
4. Tip checks, before any push. `auditHead` (`ci-merge.js:74`, files = diff base..tip) red: split (10). The tip's diff
   against the base (`git diff --name-only --no-renames -z`) holds no `.github/**` and no `trickster.config.json` (any
   case) outside the Version commit: else nothing pushed, a needs-you line naming file and members, exit 1.
5. Own the branch. Name `trickster-train/<pid>-<8 random hex>` (never PR text). First write `<state>/train-github.json`
   `{branch, tip, pr: null, base, version, members: [{pr, story, head}]}`. Push only `git push
   --force-with-lease=refs/heads/<name>: origin <tip>:refs/heads/<name>` (ref must not exist; no `+`). A rejected push
   (another machine, a pre-made branch): error, file removed, nothing deleted, exit 1. `gh pr create --draft`, title
   `Merge train: PR #a, #b`, body numbers only, the number from its output; `pr view` must show OPEN, our `headRefName`,
   `headRefOid` = tip, `baseRefName` = base, same repo, else delete only our branch, exit 1. Rewrite the file with `pr`.
6. `waitChecks` (`pr-checks.js:68`), `decideChecks` (`ci-merge.js:98`, fallback false): the base's required list green, a
   `trickster-ci` `pull_request` run of this repo at head = tip whose `headSha` = tip, created after the push (a GET on the
   run; `gh pr checks` showing the sha: not verified). Red = the throw at `pr-checks.js:80`, which gains `.red = { lane:
   <check name>, tests: [] }` (a cancelled run reads red, `isRed`): split (10). Every other throw (head moved, CONFLICTING,
   no run, timeout, pending, not a `trickster-ci` run): refuse, close the train PR, delete the branch, exit 1, no split.
7. Re-read each member (`pr view`: state, head) and `ls-remote` the base (`remoteNow`, `train.js:62`). A member no longer
   OPEN (merged or closed by hand) is dropped silently, no fact; a pushed member leaves with a line; a moved base or any
   drop: rebuild (3-7, a new branch and PR, the old PR closed, its branch deleted). At most 2 rebuilds, then exit 1 "base
   keeps moving: run again". No push ever targets an existing `trickster-train/*` ref.
8. `gh pr ready <train>`, then `gh pr merge <train> --merge --match-head-commit <tip>`. On any error read the PR again
   first: MERGED: go to 9; OPEN or CLOSED: 11, exit 1; unreadable: keep the file and branch, exit 1 (recover decides).
   Fetch base: its tree must equal the tip's (`train.js:169`); else no tag, no fact, `Needs you: <base> holds an untested
   merge <sha7>`, exit 1, no split, no rebuild.
9. Per member whose current head is an ancestor of the merge commit: one fact `merged {pr, base, sha, train: n, via:
   "github-train"}` (`n` = this merge's member count, as `train.js:158`; `sha` = the merge commit); GitHub still showing it
   open: closed with a fixed comment naming the train PR. A member pushed after 7: comment only, open, no fact, a
   needs-you line. One tag `v<version>` (`released`, `merge.js:183`); refused (422): merge and facts kept, the `tagMerge`
   line (`dev-release.js:161`), exit 1. Delete the branch, `rebuildGraph`. `Train: PR #a, #b: green, merged as v<v> (<sha7>)`.
10. Red: `Train: PR #a, #b: red: split #a | #b`; the train PR closed with a comment, branch and file removed, then each half
    runs 3-9 (a new branch and PR; at most 2N-1 CI waits). One member: `redPr` with `lane` = the check name (PR comment).
11. Cleanup (finally): the lock, the local ref; the run record (`runRecord`, `train.js:180`; `appendRun`, as local); an
    unmerged train PR of ours closed, our branch deleted (lease on the tip), the file removed; not after an unreadable 8.
12. Recover (Part 2, start of every train): validate the state file, then act by PR state: `github-merge-train-parts.md`.

## Safety
- No merge without the required check green at head = tip (6), `--match-head-commit`, the tree check (8). Prevention: a draft train PR cannot be merged by hand until `gh pr ready` (8); `approved` bound to the head (2); the
  tip's own diff (4); the push expects the ref absent (5). Detection only: the tree check (8), the re-read (7),
  `--match-head-commit`. Not verified: that `trickster-ci` runs on a draft (no draft filter); if not, the PR opens ready.
- Open window: between the last re-read (7) and `gh pr merge` (8) the base or a hand merge can still change what lands;
  GitHub then merges a tree no run saw. The tree check detects it after the fact and cannot undo it. The ruleset (read):
  PRs only, no force push, no required check, 0 reviews: trickster is the only enforcer. The Owner step closes it.
- A fork's code never reaches origin; config and workflow changes stay with the local gate (`route`, 4). A branch, PR or
  state file is touched only after the ownership proof (5, 11, 12). No PR text reaches a branch name, title, body, comment
  or commit message; `gh` errors and names print through `clean`.
- Away's writes: a train branch and PR per group, closes and deletes of ours, one tag. `settleAtHead` passes `green:
  true` (`merge.js:97`); safe as the train check follows.

## Owner step (GitHub, once, by the owner)
In the repo ruleset for the base branch, add the `trickster-ci` checks named in `prGate.requiredChecks` as required status
checks, and the rule "branches must be up to date before merging". The code works without them and never reads them.

## Out of scope
A member's own red check is no first filter (a red member costs a split, at most 2N-1). No new Away rule for High-risk
(`pick` rides it alone). Not verified: GitHub marks a member merged when its head is in the train merge (9 closes it if
not; check on the first real run). Rejected options and one more open point: the parts file.
