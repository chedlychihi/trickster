<!-- template: spec -->
# Feature spec: the merge train on the GitHub CI route (story #702)

Route: risky (a merge gate): needs the security-reviewer's APPROVED at the PR head. Builds on `merge-train.md`,
`one-ci-loop.md`. Tests: `github-merge-train-tests.md`. Parts and touches: `github-merge-train-parts.md`.

## Problem
With `prGate.ci: "github"` the train refuses at `train.js:213`. A single dev merge adds a Version commit, so every other
open PR is "behind" (`ci-merge.js:57`): re-sync, CI again (about 7 min). N PRs cost N CI runs. The train costs one (more
when red), one Version commit, one tag, and Away can merge a group.

## Decisions (owner, 06-12-2026)
1. Design A: a train branch and a train PR (the workflow runs on `pull_request` only, `trickster-ci.yml:3-5`, and
   `isRun` accepts only that, `pr-checks.js:14`: a bare push gets no required check).
2. One Version commit and one tag per merged train or merged half; one `merged` fact per member PR.
3. A red train is split in halves, a CI run each; the green half merges (`halves`, `train.js:40`).
4. Away may merge a train on this route (`train.js:206`). A single `merge <pr>` stays refused.

## Spec values
`trickster merge --train [--max <n>]` on `prGate.ci: "github"`; the refusal at `train.js:213` goes. `tip` = the built commit.
1. Lock. Recover (12; Part 1 has none: a state file at start gives one needs-you line, no start). Refused when Away's time is up unseen (`awayHold`, `workflow-mode.js:94`, asked when `currentMode`
   is not Away). `pr list`, per PR `ready(approved)`, then `route` (a throw: CONFLICTING `ci-merge.js:28`, `workflowCheck`, head moved: left out, one line, no fact) and the filters (2), then `pick` (`train.js:25`): a
   left-out PR takes no `--max` slot. None: `Train: no PR is ready`, exit 0. The head `ready` judged is the head `build`
   merges, read once here; a later push is caught at 7.
2. Left out, one wording `PR #n left the train: <why>`, named only, no fact: config or `.github/**` (`ci-merge.js:43`), a
   fork, a protected head, a draft (#956: skipped without a line), a head named `trickster-train/*` (any case; `ready` refuses it too, so a hand-run
   `merge <train PR>` is refused), no `approved` fact at the head sha. `ready` takes `approved` only from `stands(list,
   sha)` (`review-settle.js:57`), never any approved fact of the story; none: `settleAtHead` runs, ready only if it writes
   one at that sha. Only `build` (`train.js:44`), after `pick`, finding a conflict or a no-change PR gives `redPr` (`train.js:74`:
   red fact, needs-you line); these take a `--max` slot.
3. `build` makes the tip on `origin/<base>` (no checkout). Dev channel: one `Version <v>` commit on it (`nextVersion`,
   `dev-release.js:24`; `bump`, `:43`, takes a sha), touching exactly `package.json` and `.claude-plugin/plugin.json`
   (checked: diff tip^..tip). Nothing is pushed yet.
4. Tip checks, before any push. `auditHead` (`ci-merge.js:74`, files = diff base..tip) red: split (10). The tip's diff
   against the base (`git diff --name-only --no-renames -z`) holds no `.github/**` and no `trickster.config.json` (any
   case) outside the Version commit: else nothing pushed, a needs-you line naming file and members, exit 1; the member that
   causes it stays out when it can be named, else the train is refused.
5. Own the branch. Name `trickster-train/<pid>-<8 random hex>` (never PR text). First write `<state>/train-github.json`
   `{branch, tip, pr: null, base, version, members: [{pr, story, head}]}`. Push only `git push
   --force-with-lease=refs/heads/<name>: origin <tip>:refs/heads/<name>` (ref must not exist; no `+`). A rejected push
   (another machine, a pre-made branch): error, file removed, nothing deleted, exit 1. `gh pr create --draft`, title and
   body as "Train PR title and body" below, the number from its output; `pr view` must show OPEN, our `headRefName`,
   `headRefOid` = tip, `baseRefName` = base, same repo, else delete only our branch, exit 1. Rewrite the file with `pr`.
6. `waitChecks` (`pr-checks.js:68`), `decideChecks` (`ci-merge.js:98`, fallback false): the base's required list green, a
   `trickster-ci` `pull_request` run of this repo whose head sha = tip: new `runHead` (`pr-checks.js`; `readChecks` has no sha)
   takes the run id from the check `link` (`/actions/runs/<id>/`) and runs `gh run view <id> --repo <repo> --json headSha`
   (not verified: field on this gh). Red = the throw at `pr-checks.js:80`, which gains `.red = { lane:
   <check name>, tests: [] }` (a cancelled run reads red, `isRed`): split (10). Every other throw (head moved, CONFLICTING,
   no run, timeout, pending, not a `trickster-ci` run): refuse, close the train PR, delete the branch, exit 1, no split.
7. Re-read each member (`pr view`: state, head) and `ls-remote` the base (`remoteNow`, `train.js:62`). A member no longer
   OPEN (merged or closed by hand) is dropped silently, no fact; a pushed member leaves with a line; a moved base or any
   drop: rebuild (3-7, a new branch and PR; the old PR closed and its branch deleted before the new state file is written;
   `pr.headRefOid` lower-cased before `stands`). All members dropped: one line, exit 0. At most 2 rebuilds per run, then exit 1 "base
   keeps moving: run again". No push ever targets an existing `trickster-train/*` ref.
8. Before `gh pr ready` and again before `gh pr merge` (13): `stillOurs`. Then `gh pr ready <train>`, then `gh pr merge <train> --merge --match-head-commit <tip> --subject "Merge pull request #<train> from <branch>" --body "Merge train: PR #a, #b"` (fixed commit text under every repo merge message setting, #757). On any error read the PR again
   first: MERGED: go to 9; OPEN or CLOSED: 11, exit 1; unreadable: keep the file and branch, exit 1 (recover decides).
   Fetch base, then `mergedProof` (own module, 5): the merge commit's tree = the tip's (`train.js:169`), every member head
   an ancestor, the merge commit on `origin/<base>` (14), required checks green at head = tip (`decideChecks`, 6). On every path it comes before 9. Any part failing: no tag, no fact, `Needs you: <base> holds an untested merge <sha7>`, branch deleted by lease, exit 1, no split or rebuild.
9. Per member whose current head is an ancestor of the merge commit: one fact `merged {pr, base, sha, train: n, via:
   "github-train"}` (`n` = this merge's member count, as `train.js:158`; `sha` = the merge commit); GitHub still showing it
   open: closed with a fixed comment naming the train PR. A member pushed after 7: comment only, open, no fact, a
   needs-you line. One tag `v<version>` (`released`, `merge.js:183`); refused (422): merge and facts kept, the `tagMerge`
   line (`dev-release.js:161`), exit 1. Delete the branch, `rebuildGraph`. `Train: PR #a, #b: green, merged as v<v> (<sha7>)`.
10. Red: `Train: PR #a, #b: red: split #a | #b`; the train PR closed with a comment, branch and file removed, then each half
    runs 3-9 (a new branch and PR; at most 2N-1 CI waits). One member: `redPr` with `lane` = the check name (PR comment).
11. Cleanup (finally), only this run's own in-memory branch and PR: the lock, the local ref; the run record (`runRecord`, `train.js:180`; `appendRun`, as local); an
    unmerged train PR of ours closed, our branch deleted (lease on the tip), the file removed; not after an unreadable 8.
12. Recover (Part 2, start of every train): validate the state file, then act by PR state: `github-merge-train-parts.md`.
13. `stillOurs(t, st)` (review round 1): `Own.ours(view, st)` (OPEN, our branch, our base, same repo, head = tip) plus
    `CI.decideChecks` (required checks green at head = tip, no `why`) plus a second `remoteNow` read of the base (before
    `gh pr ready` only: moved = refused, "run again"; the merge keeps the accepted open window). It runs before EVERY
    write to the train PR: `gh pr ready`, `gh pr merge` and the close in `abandon` (there `ours` only: a close is never
    blocked by a red check). Any part failing: no write, no split, no rebuild, exactly one line `Needs you: train PR #<n> <reason>;
    nothing was written to it`, our branch deleted by lease, file removed, exit 1. A train PR that is no longer ours
    (retargeted, closed, head moved) is never closed or merged by us; a rerun, a cancel or a
    late red required check between `certify` and the merge is seen here, before `ready`. `--match-head-commit` pins only the head.
14. `mergedProof` also needs `git merge-base --is-ancestor <merge commit> origin/<base>` (fetched at 8): else "its merge
    commit is not on <base>", no `merged` fact, no tag, the untested-merge line of 8 (a PR merged into another branch).
15. Left-out screening comes before `ready(approved)` on this route (`GH.screen` first): a draft, fork, protected head or
    config/`.github` PR gets no `approved` fact from `settleAtHead`, since the train never checks it.
16. Every ref name in a refusal line (`ready`'s refusal at `merge.js:68`, the train's `PR #n left the train` line) prints through `clean`.

## Train PR title and body (story #757, owner decided 08-12-2026)
- Title: `Merge train: <story title>, <story title> +N more`: the first 2 members in train order by their story's title,
  `+N more` only when members are left; long titles are cut so the whole title stays within GitHub's 256 characters.
- Body: one `- ` bullet per member, in train order: the story (`story <id>`: a bare `#<id>` would link a GitHub issue), its title, what changed (the member PR's title;
  its body is never copied), `PR #<n>`.
- In the body, story and PR titles sit in code spans (no `@` mention, no closing keyword acts), on one line, without
  control or invisible characters (`HIDING`); backticks in them cannot end the span. Passed to `gh` as arguments, as now.
- The local train opens no PR of its own, and ordinary ship PRs (`--title`, `--body`) are unchanged.

## Safety
- No merge without the required check green at head = tip (6), `--match-head-commit`, the tree check (8). Prevention: a draft train PR cannot be merged by hand until the ready call (8); the train PR is proven ours and green again before each write (13); `approved` bound to the head (2); the
  tip's own diff (4); the push expects the ref absent (5). Detection only: the tree check (8), the re-read (7),
  `--match-head-commit`. Not verified: that `trickster-ci` runs on a draft (no draft filter); if not, the PR opens ready.
- Open window: between the last re-read (7) and `gh pr merge` (8) the base or a hand merge can still change what lands;
  GitHub then merges a tree no run saw. The tree check detects it after the fact and cannot undo it. The ruleset (read):
  PRs only, no force push, no required check, 0 reviews: trickster is the only enforcer. The owner step closes it.
- A fork's code never reaches origin; config and workflow changes stay with the local gate (`route`, 4). A branch, PR or
  state file is touched only after the ownership proof, and a tag or fact only after `mergedProof` (8, 11, 12). No PR text reaches a branch name, the train PR's title, a comment
  or a commit message (the merge passes its own, 8); the train PR's body takes only each member's PR title, inside a code span (#757); `gh` errors and names print through `clean`.
- Away's writes: a train branch and PR per group, closes and deletes of ours, one tag. `settleAtHead` `green: true` (`merge.js:97`) is safe because screening (15) comes first and the train check follows.
- Owner step (GitHub, once): in the base's ruleset add the `prGate.requiredChecks` `trickster-ci` checks as required status
  checks, and "branches must be up to date before merging". The code works without them and never reads them.

## Test plan
Tests: `github-merge-train-tests.md`.

## Status
Decided 06-12 (owner Q&A). Spec only: no code, no tests. Not read in code: "not verified".
spec reviews: two rounds, round 2 findings fixed; build Part 1 first
tests first: 29ea998c
Review round 1 (security and card review of PR #260): contract 13-16 and tests 38-45 added; tests first: see git log (`Tests first: #702 review round 1`).
Part 1 built (the run); config `merge.trainRebuilds` (default 2) is the rebuild cap; Part 2 (recover) not built
#757 (train PR title and body): built; tests first: see git log (`Tests first: #757`)
## Out of scope
A member's own red check is no first filter (a red member costs a split, at most 2N-1). No new Away rule for High-risk
(`pick` rides it alone). Not verified: GitHub marks a member merged when its head is in the train merge (9 closes it if
not). Rejected options: the parts file. Later: tests row 26 wording; `train-github.js` (~190) near the 260-line cap.
