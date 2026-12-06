<!-- template: spec -->
# Spec: parallel builds without late conflicts (story #742)

Route: normal (rules, small product code). Owner decisions 06-12 applied; the first draft's options are gone.
Goal (owner, 06-12): build and open PRs in parallel without conflicts or slow checks after approval; at most the last
one or two PRs need an update.

## End state

What exists when this is built; the contract and the test plan below are derived from it.

- Overlap check at the start (kinds 1 and 5). The story start command and the planner call one function,
  `overlapOf(story, inFlight)`, built on `clashesOf` (`scripts/story/planner.js`, printed today as `Clashes`) and used
  by `cli-cards.js`. About 40 lines. A story is "in flight" from its start until its PR is merged or the story is
  closed. A second story that declares one of the same files is REFUSED, and the refusal offers one branch with ordered
  parts (the first story's branch, the second as a part). Files in `planner.sharedFiles` never count.
- After-merge sync (kind 3). A new module `scripts/ship/base-sync.js`, about 60 lines, reusing `syncBase`
  (`scripts/ship/base.js`). The ORCHESTRATOR runs it once after each merge (`story sync-open`). For each open story
  branch (up to `merge.syncMax`) it merges `origin/<base>` into the branch worktree, then the branch is re-shipped (new
  head, new CI run). A clean merge reports the new head. A conflicting merge is aborted, the worktree stays clean, and
  the file names go to that story's builder through the orchestrator. It never pushes a conflicted branch. The builder
  does not watch the base.
- Delta review (kind 3). A PR behind the base after a merge is brought up to date by the sync. A clean merge needs a
  NEW CI run and a SHORT DELTA review that reads only the base merge's own diff. The approval is bound to the head sha
  (`review-settle.js:57`), so it does not carry over. No full re-review. Nothing reaches the base without the required
  check green on exactly that content.
- Grouping (kind 5). Small related stories go on ONE PR in ordered parts by default. The refusal above offers it; the
  playbook rule becomes a step, not only a sentence.
- Docs. `skills/orchestrate/SKILL.md` and `skills/orchestrate/notice.md`: run the sync after each merge; group related
  small stories; with 2 or more ready PRs use the train, never a series of single merges; while a local merge or check
  gate runs, no builder or test-writer runs tests, and the orchestrator holds new check-running jobs.
  `docs/rules/team-playbook.md` (its lines on same-file stories, the merge series): the same, plus one line "merge the
  most-clashing PR first".
- Reused. The #702 train lands 2 or more ready PRs as one tested group, so nobody goes behind (kind 3 for a group).
  #739 reuses the sync step if it needs a branch brought up to date. Done elsewhere, not built twice: #668 changelog
  fragments, #667 lane lines, #733 one gate on the Version commit. #737: what it covers is not verified; read its spec
  before building.
- Removed. The hand rule "never two agents on the same files" (`notice.md:8`) as the only guard. Rejected and not
  built: approval that survives a clean base merge, a daemon watcher, a merge-order code change.

## Spec values

Each value is a config key with a default (project config, `merge.*` and `planner.*`); none is a literal in code.

1. `planner.overlap`: `"refuse"` (default) or `"warn"`. Refuse: the start stops the second story and offers the shared
   branch. Warn: it prints the `Clashes` line and goes on. No value turns off merge-time conflict checks, CI, the
   review, the approval binding or the delta review; the key changes only the start check.
2. `planner.overlapGranularity`: `"file"` (default) or `"folder"` (two stories under one folder clash). File is exact;
   folder is for projects whose stories rewrite whole areas.
3. `planner.sharedFiles`: exists (`config-planner.js`), default `["README.md", "CHANGELOG.md"]`. Never counted by the
   overlap check.
4. `merge.syncMax`: default 6. At most this many open branches are synced per merge; the rest are named in one line
   and synced after the next merge or with `--all`.
5. `merge.syncWaitSeconds`: default 20. The wait after a merge before the sync, so the base ref has settled on the
   remote; 0 syncs at once.
6. `planner.groupSmall`: `true` (default). The refusal offers the shared branch; `false` only refuses.
7. `planner.requireTouches`: `true` (default). A story with no `Touches:` line and no card Files is refused at the
   start (owner, 06-12); `false` starts it with a `no Touches declared` line. Only the start check changes.
8. Not settings (safety, stay literal): a conflicted merge is aborted and never pushed; the head sha binds the
   approval; the delta review runs after every base merge that changes the head.

## Contract

1. `story start <id>`: when `overlapOf` finds a story in flight with a shared declared file, it exits non-zero with
   `refused: #<other> declares <file>`, then offers `story group <id> --with <other>`. With `planner.overlap=warn` it
   prints the same line and starts. A story with no `Touches:` and no card Files is REFUSED (`planner.requireTouches`)
   with `refused: #<id> declares no Touches; add a "Touches: <files>" line to its spec or card Files, then start
   again`. An open PR keeps its story in flight, so it blocks a second story until the PR is merged or closed. Old
   cards need Touches added once; how many open stories lack it: not counted.
2. `story group <id> --with <other>`: puts `<id>` on the other story's branch as the next ordered part; one PR. It
   changes no code.
3. `story sync-open`: for each open story branch (oldest first, up to `merge.syncMax`): fetch, merge the base. One
   line per branch (`#252 updated <sha9>`, `#256 conflict: <files>`), then one summary line ("base moved: 3 branches
   updated, 1 conflict"). A conflict aborts the merge and leaves the worktree as it was. Exit 0 on conflicts (they are
   reported, not errors); non-zero only when a worktree is dirty or missing.
4. After a clean sync the orchestrator re-ships the branch (new CI run) and asks for the short delta review of the
   base merge's diff. A conflict: the orchestrator resumes that story's builder with the file names, one round; the
   builder fixes it and the branch is re-shipped. The builder never watches the base.

## Build parts

One PR in two ordered parts. Part 1: docs and config keys (the rule lines; the `## Spec values` keys with defaults,
schema and tests). Part 2: `overlapOf` with the start refusal and `story group`, then `base-sync.js` and
`story sync-open`.

## Test plan

Real git folders, no mocked git (temp folders with spaces and non-ASCII letters; children stopped).
1. Overlap refusal: two cards declare one file; the start of the second exits non-zero and names the other story and
   the file; the group offer is printed. A shared file (`CHANGELOG.md`) does not clash. Two cards with disjoint files
   both start.
2. `planner.overlap=warn`: the same pair starts with a `Clashes` line; an unknown value is refused by the config
   schema.
3. `planner.overlapGranularity=folder`: two files in one folder clash; with `file` they do not.
4. A closed or merged story is not in flight: its files no longer refuse. A story with an open PR is in flight and
   still refuses a second story on the same file.
5. `story group`: the second story is the next part on the first's branch; no second branch exists.
6. Sync: two open branches, the base moves; one merges clean, one conflicts. The clean branch has a new head and
   nothing is pushed; the conflict names its file, the merge is aborted and `git status` is clean. Exit 0.
7. `merge.syncMax=1`: one branch synced, the other named as waiting. `merge.syncWaitSeconds` is read from the config
   (0 in the test).
8. A dirty or missing worktree: non-zero exit, the other branches are still synced.
9. Docs: `skills/orchestrate` and `team-playbook.md` carry the sync step, the group rule and the gate-load rule (a doc
   check reads the lines).
10. No Touches: a card with no `Touches:` and no Files is refused; the message names the story and how to add Touches
   (the exact text of Contract 1). `planner.requireTouches=false` starts it with `no Touches declared`.
11. Conflict round: the sync reports a conflict file; the brief to the resumed builder names that file (one round).
12. Config: each new key has a default and a schema entry; a wrong type is refused.

## Status

Spec updated 06-12-2026 with the owner's four decisions. No code, no tests yet. Next: spec review, then tests first.

Owner answers 06-12 applied: an open PR keeps blocking until merged or closed; a sync conflict is fixed by resuming
that story's builder with the file names, one round, then re-ship; no Touches means refusal. No open questions.
