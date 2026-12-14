<!-- template: spec -->
# Test plan: the merge train on the GitHub CI route (story #702)

## Spec values
Spec: `github-merge-train.md` (steps and safety named by number); parts: `github-merge-train-parts.md`.

## Test plan
Every test uses a
fake `gh` (`test/helpers/fake-gh.js`, run through `TRICKSTER_GH`), never the real one or `codex`, and a real git fixture
with a bare remote (`test/helpers/merge-train.js`, config `prGate.ci: "github"`). Each test sets a temp HOME and a temp
`<state>` (a space and a non-ASCII letter in the path); the state file is asserted under that temp state. Every child
the test starts is stopped. Effects are checked (refs on the remote, PR states, facts, tags, calls, exit codes); wording
only where the spec fixes it. Every test fails today.

The fake `gh` gains (each a `FAKE_GH_*` hook, as the existing ones):
- a check result per PR number (red, cancelled, pending, missing: by a marked file in the PR's head tree, or a table);
  a run with its own `headSha`, creation time, workflow name and repo link.
- `pr create --draft` of the train PR with `refs/pull/<n>/head`; `pr ready`; `pr merge` of a draft refuses.
- `AFTER_PUSH=<script>`: runs once after the train push (moves the base, pushes a member head, pushes to the train
  branch, merges or closes a member or the train PR by hand, creates a branch or PR first).
- `AFTER_READY=<script>`: runs once between `pr ready` and `pr merge` (the open window).
- `MERGE_FAIL_AFTER=1`: `pr merge` exits non-zero after the fake merged; `MERGE_UNREADABLE`: `pr view` then fails.
- `TAG_REFUSE`: the tag POST answers 422. `DIE_AT=<call>`: the child exits mid-run.
The existing hooks stay (`FAKE_GH_MERGE_REFUSE`, `FAKE_GH_FOREIGN_AFTER`, `FAKE_GH_FOLLOW`).

`J1` = `test/journeys/github-merge-train.test.js` (new, Part 1). `J2` = `test/journeys/github-merge-train-recover.test.js`
(new, Part 2). `R` = `test/merge-train.test.js` (rules, no process; exists). Both new files join the `merge` lane in
`trickster.config.json` (`command` and `files`).

## Part 1: the run
1. J1: 3 ready PRs, green: one `trickster-train/*` branch pushed, the train PR opened draft then made ready, one CI
   wait, one merge of it with the tip as `--match-head-commit`; 3 `merged` facts with `train: 3`, `via: "github-train"`
   and the merge sha; no member branch and not the base pushed; the branch deleted; the state file gone; exit 0.
2. J1: dev channel: one `Version` commit on the tip touching exactly the two version files (a tip with a third file
   fails); one tag `v<v>` on the train PR's merge commit; no Version commit on any member branch.
3. J1: no ready PR: `Train: no PR is ready`, exit 0, nothing pushed; `--max 2` takes 2 of 3; a left-out PR takes no `--max`
   slot (4 PRs, one a draft, `--max 2`: 2 merge).
4. J1: left out, each its own case, one wording `PR #n left the train: <why>`, no fact, the others merge: `.github/**`;
   `trickster.config.json`; a fork PR; a protected head; a draft (#956: no line); heads `trickster-train/x` and `Trickster-Train/x`. A `route` throw (CONFLICTING on GitHub, head moved): left out, one line, no fact, no `redPr`.
5. J1: `build` finds a PR conflicting with an earlier member, and a PR changing nothing: `redPr` (red fact, needs-you
   line), each takes a `--max` slot; the rest merge.
6. J1: red check on the train PR (marked file in PR #2 of 4): halves pushed one at a time, each its own branch and PR;
   red PRs and branches closed and deleted; PR #2 gets the `red` fact, needs-you line and PR comment naming the check
   (`lane`); the other 3 merge as green halves; at most 2N-1 CI waits; one Version commit and one tag per merged half; exit 0. A cancelled run splits too.
7. J1: the tip audit red: split before any push (no `trickster-train/*` ref ever on the remote).
8. J1: the other `waitChecks` throws, each: required check pending until timeout, missing, a non-`trickster-ci` run, a run
   of another repo, the head moved after the check, CONFLICTING: no split, no `pr merge` call, train PR closed, branch
   deleted, file removed, exit 1. None of them is reported red (a plain throw has no `.red`; R: the red throw has it).
9. J1: the run's `headSha` (`runHead`: run id from the check `link`, `gh run view <id> --json headSha`) is not the tip: refused as in 8.
10. J1: dir-rename fixture (the base renamed `ci/` to `.github/workflows/` after a member forked; the member adds
    `ci/evil.yml`): the tip diff holds `.github`: nothing pushed, a needs-you line, exit 1. Same for a root rename of the config. The member that causes it is left out when it can be named, else the train is refused.
11. J1: the base moved after the push (`AFTER_PUSH`): rebuilt on the new base (new branch, new PR, new CI), the old PR
    closed and its branch deleted before the new state file is written; no push ever targets an existing `trickster-train/*` ref (the push log). A member
    pushed meanwhile leaves, the rest rebuild; its old head never merges.
12. J1: the rebuild cap (per run): the base moves 3 times: after 2 rebuilds exit 1 "base keeps moving: run again", nothing left.
13. J1: a member merged by hand, and one closed by hand, during the wait: dropped silently at the re-read, no fact, the
    rest rebuild and merge; every member dropped: one line, exit 0.
14. J1: the open window: the base moves between `pr ready` and `pr merge` (`AFTER_READY`): the merge happens, the tree
    differs: exit 1, `Needs you: <base> holds an untested merge`, no tag, no fact, no split, no rebuild, no green line.
15. J1: `gh pr merge` refused (`FAKE_GH_MERGE_REFUSE`): the error names the train PR; cleanup done; no fact, no tag.
16. J1: `pr merge` exits non-zero after the fake merged (`MERGE_FAIL_AFTER`): the PR is re-read, facts and tag written
    once, exit 0. The PR state unreadable (`MERGE_UNREADABLE`): state file and branch kept, exit 1, nothing closed.
    `pr merge` errors and the PR reads MERGED with another head or tree: no tag, no fact, one needs-you line, branch deleted by lease. A hand-merged train PR with an equal tree and a red or cancelled check at the tip: no tag, no fact (`mergedProof`).
17. J1: a member still open after the merge with its head in the merge: closed with the fixed comment; one already merged
    is left alone; a member pushed after the re-read (`AFTER_READY`): comment only, left open, no `merged` fact for it, a
    needs-you line, its new head not merged.
18. J1: the tag POST refused (`TAG_REFUSE`, 422): merge and facts kept, no second tag, the `tagMerge` line, exit 1.
19. J1: the push path: branch name `trickster-train/<pid>-<8 hex>`; the push is the expect-absent lease (assert the
    refspec, no `+`); a branch of that name made first (an ancestor of the tip): the push is refused, nothing reused,
    their branch survives, file removed, exit 1. A second machine (the branch made after our state file): same.
20. J1: an open foreign PR from a same-named branch, or a created PR whose head is not the tip: refused, only our branch
    deleted, nothing foreign closed. Someone pushes to the train branch after our push: refused, their commit survives.
21. J1: a state file at start (Part 1, no recover): one needs-you line, no start, file untouched. The state file is written before the push with `pr: null`, and rewritten with the number after `pr create`
    (read it at the hook `AFTER_PUSH`).
22. J1: Away on: `merge --train` merges a group on this route; `merge <pr>` is still refused. Away's time up unseen: the
    train is refused like a single merge (exit 1, nothing pushed).
23. J1: a second `merge --train` while one runs gets "a merge is running"; the lock is free after each case; the run
    record (In flight) and a `runs.jsonl` row exist for a green and a red train. Cleanup acts only on this run's own branch and PR.
24. J1: a hand-run `merge <train PR>` (head `trickster-train/*`) is refused by `ready`.
25. J1: a hostile PR title, branch and body (newline, backtick, invisible mark, `@name`, `Closes #99`, `--delete`) give the
    usual branch name, a train title of story titles only, a body holding the PR title only inside a code span on its own
    bullet, never the PR body or branch, fixed comments and a fixed merge commit subject and body (#757).
25a. J1 (#757): 4 members: the title names the first 2 story titles and `+2 more`; the body has one bullet per member.
25b. J1 (#757): story titles of 120 characters: the train title stays within 256 characters.
26. J1: a member pushed between `pr list` and `build`: the head `ready` judged is built, or the member leaves at 7;
    never the new head.
27. Unchanged, run as they are (no edit): `test/journeys/merge-train.test.js`,
    `merge-train-split.test.js`, `test/ci-route-merge.test.js` (single `merge <pr>`, the local train), and the
    `waitChecks` readers `test/required-ci-run-readers.test.js`.
28. R: `ready(approved)`: approved at H0, head H1 -> refused (also the local train and `merge <pr>`); a PR linked to
    an approved story by branch name, none at its head -> refused; `settleAtHead` writes one at H1 when verdicts stand.
29. R: the branch-name function (no PR text; case-insensitive prefix refusal); `waitChecks` throws `.red = {lane}` for
    red only; the Version commit diff assert; `stands` is exported and ignores a forced fact; `pr.headRefOid` is lower-cased before `stands`.

## Review round 1 (contract 13-16)
`J3` = `test/journeys/github-merge-train-review.test.js` (new; joins the `merge` lane). Fake gh: `FAKE_GH_AFTER_REREAD`
(runs at the re-read after the CI wait, before the ready call; actions as `AFTER_PUSH`, plus `retarget:<branch>` and
`checks:pending`). Rows 14 and 16 (the open window) stay as they are.
38. J3: the train PR retargeted after open (`AFTER_REREAD=retarget:release/x`): no ready call, no merge call, no `merged` fact,
    no tag, the other branch untouched, one needs-you line naming the train PR, our branch deleted, file removed, exit 1.
39. J3: the train PR closed by hand after open (`AFTER_REREAD=closed:<n>`): same effects as 38. (A reopened PR is open again
    with the same base and head: `ours` holds, there is no second state to test.)
40. R (in J3's file, no process): `mergedProof` with a merge commit that has the tip's tree and every member head as ancestor but is not on
    `origin/<base>` returns "not on <base>" (a journey cannot reach it: the fake merge commit is never fetched, so the tree check
    already fails closed there; the unit pins the new reason).
41. J3: a required check red, cancelled or rerun (pending) after certify (`AFTER_REREAD=checks:<kind>`): no ready call, no merge call,
    no fact, no split (one train PR), the train PR closed, branch deleted, exit 1.
42. J3: a draft, a fork, a protected head and a config PR with a standing card verdict but no `approved` fact: the train
    leaves it out (`PR #n left the train`) and writes no `approved` fact for it; the others merge.
43. J3: a ref name with bidi and zero-width characters in a refusal line prints without them.
44. J3 (row 5, dropped coverage): a PR changing a file the base changed after it forked: `redPr`, red fact reason `conflicts with main`, the rest merge.
45. J3 (row 10, the config half): a PR renaming `trickster.config.json` is left out (`left the train`), the base's config untouched. The tip-diff
    refusal for the config file by a base rename cannot be built: git 2.54 treats a rename to the root as a conflict (row 44's case).
    Not tested: the base re-read of 13 (it needs a hook between the re-read and the ready call).

## Part 2: recovery (step 12)
30. J2: killed after the push (`DIE_AT`): file and branch remain, no lock; the next `merge --train` closes the train PR
    with a comment, deletes the branch (lease), removes the file, then runs normally. The child is stopped.
31. J2: killed before the push, `pr: null`, branch absent: the file is removed. Killed after the push, `pr: null`, branch
    at the tip: the branch is deleted, the file removed. Branch elsewhere: nothing deleted, a needs-you line, file kept.
32. J2: PR CLOSED not merged: branch deleted, file removed. PR MERGED, tree equals the tip, tag missing: tagged once,
    missing facts written (none doubled), branch deleted. Tag present: kept, not moved.
33. J2: hand-merged train PR (tree differs, a member head not in the merge, or an equal tree with a red or cancelled required check at the tip): no tag, no facts,
    needs-you line "train PR #n was merged without the train's own gate", branch deleted, file removed.
34. J2: validation, each: a file naming `main`; a branch off the pattern; a PR that is not ours (head or base wrong); a
    bad `version`; a `tip` that is not 40 hex; unreadable JSON: nothing closed or deleted, one needs-you line, file kept.
35. J2: the branch has an extra commit after our push: the lease refuses the delete, their commit survives, a needs-you line.
36. J2: a `trickster-train/*` branch with no state file: never deleted, one needs-you line.
37. R: the recover decision table (state file valid or not x `pr` null/set x PR open/closed/merged x tag present/absent
    x tree equal or not x member heads ancestors x checks green at tip), through `mergedProof`.

## Status
See `github-merge-train.md`.
