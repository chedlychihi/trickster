<!-- template: spec -->
# Test plan: the merge train on the GitHub CI route (story #702)

Spec: `github-merge-train.md` (steps and safety named by number). Every test uses a fake `gh` (`test/helpers/fake-gh.js`,
run through `TRICKSTER_GH`), never the real one, and a real git fixture with a bare remote (`test/helpers/merge-train.js`,
config `prGate.ci: "github"`). The fake gains: a check result per PR number (red when its head tree holds a marked file),
`pr create` of the train PR with its `refs/pull/<n>/head`, and `FAKE_GH_DIE_AT=<call>` (the child exits mid-run). Effects
are checked (refs on the remote, PR states, facts, tags, calls); wording only where the spec fixes it. Every test fails today.

`J` = `test/journeys/github-merge-train.test.js` (new: the existing journey files are near 260 lines).
`R` = `test/merge-train.test.js` (rules, no process).

1. J: 3 ready PRs, green: one `trickster-train/*` branch pushed, one CI wait, one merge of the train PR with the tip as
   `--match-head-commit`; 3 `merged` facts with `train: 3` and `via`; no member branch and not the base pushed; the train
   branch deleted; the "not available yet" refusal is gone; exit 0.
2. J: dev channel: one `Version` commit on the tip, both version files carry it, one tag `v<v>` on the train PR's merge
   commit, never moved; no Version commit on any member branch.
3. J: no ready PR: `Train: no PR is ready`, exit 0, nothing pushed; `--max 2` takes 2 of 3.
4. J: left out, each its own case: a PR touching `.github/**`; touching `trickster.config.json`; a fork PR (its commits
   are not on the remote); a protected head; a head named `trickster-train/x` (also R: `ready` refuses it). The others merge.
5. J: a PR conflicting with the base or an earlier member, and a PR changing nothing: `redPr` (fact, needs-you line); the rest merge.
6. J: red check on the train PR (marked file in PR #2 of 4): halves pushed one at a time, each its own PR; the red
   PRs and branches closed and deleted; PR #2 gets the `red` fact, needs-you line and comment; the other 3 merge as green
   halves; CI waits at most 2N-1; one tag.
7. J: the tip audit red: split before any push (no `trickster-train/*` ref ever on the remote).
8. J: the safety refusals, each: required check pending, missing, red, a non-`trickster-ci` run, a run of another repo,
   the head moved after the check: no `pr merge` call, train PR closed, branch deleted, exit 1.
9. J: the base moved after the push: the group is rebuilt on the new base (new branch, new CI), the old PR closed. A member
   pushed meanwhile leaves, the rest rebuild; its old head never merges.
10. J: GitHub refuses the merge (`FAKE_GH_MERGE_REFUSE`): the error names the train PR; cleanup (11) done; no fact, no tag.
11. J: the merged tree differs from the tip (`FAKE_GH_FOREIGN_AFTER`): facts written, no tag, one line saying so.
12. J: a member still open after the train merge is closed with a comment naming the train PR; one already merged is left alone.
13. J: killed after the push (`FAKE_GH_DIE_AT=checks`): state file and branch remain; the next `merge --train` closes the
    train PR, deletes the branch, removes the file, then runs normally; no lock left.
14. J: killed after the merge, before the tag: the next run tags once, writes the missing facts (none doubled), deletes the branch.
15. J: a `trickster-train/*` branch with no state file, and a corrupt state file: nothing deleted, one needs-you line each.
16. J: Away on: `merge --train` merges a group on this route; `merge <pr>` is still refused.
17. J: a second `merge --train` while one runs gets the existing "a merge is running" refusal; the lock is free after each case.
18. R: the branch name is `trickster-train/<pid>-<n>` and nothing from a PR's title, branch or body (a hostile title
    gives the same name); the recover decision table (dead pid x PR open/merged/closed x tag present/absent).
19. Unchanged, run as they are: `test/journeys/merge-train.test.js`, `merge-train-split.test.js`, `test/ci-route-merge.test.js`
    (single `merge <pr>`, the local train).
