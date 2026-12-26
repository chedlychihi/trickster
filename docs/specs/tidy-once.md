<!-- template: spec v4 -->
# Old branches and folders go once (story #1396)

Feature: one list of every old branch and story folder, removed after your yes; a story branch opens only when you turn it on.
Goal: finished work stops piling up, and nothing unsaved or unmerged is lost.
Concepts: problem resource leak (orphaned branches and worktrees), data loss; design preview before destructive action; implementation reachability check, garbage collection, lazy creation; code the cleanup verdict (`judge`, `scripts/story/worktree-rule.js`)
What it is: a second look at the old pile: you see every branch and folder, then one command removes the ones you confirmed.
Why: at main `f47d7d2d` this PC has 155 worktrees (146 in temporary folders), 212 local branches (148 wholly in main) and 23 `story/` branches on GitHub.
How it works for you: ask to tidy up, read the list, say yes; nothing else changes by itself.
What changes: the old pile goes in one step, and empty story branches stop appearing.
Who: you, once, and later any project that wants the same; the main conversation runs it.

Flow:
1. You ask to tidy → `trickster cleanup --list` prints the numbered list, writes `<state>/cleanup-list.md` (sent to you) and ends with `Remove these: trickster cleanup --remove <code>`.
2. You say yes, or name numbers to keep → `trickster cleanup --remove <code> [--keep 3,7]` asks through the harness question, then removes.
3. Each row is checked again just before it goes → `removed <n>, kept <n>` with each kept reason.

Who can do what: `--list` reads only, anyone. `--remove` needs your Allow in Claude Code (`ask-gate`); in a night run or Away it is refused; typed by you in a terminal, the typed command is the yes.
Created / changed: `<state>/cleanup-list.md` and `.json` at `--list`; folders and branches removed at `--remove`, nothing before.
Ends / cleanup: the two list files are overwritten by the next `--list` and go after a `--remove`.
Settings: none new; `work.profiles.<name>.cleanup: local` keeps GitHub branches off the list; `off` limits only the automatic cleanup, as today.
Notifications: none beyond the command's lines.
Reuse: extends `judgeTree`, `listTrees`, `scan`, `statusOf` (`worktree-rule.js`), `dropFolder`, `removeFolder`, `removeBranch`, `removeRemote` (`worktree-do.js`), `trickster cleanup` (`cleanup.js`), `gate` (`scripts/hooks/ask-gate.js`), `open` (`scripts/ship/story-branch.js`). The list itself: new `scripts/story/cleanup-list.js` (none exists).
Not included: codex job clones; other clones or teammates' branches; a schedule; any change to what the merge and the sweep remove by themselves.

Open questions:

| # | Question | Recommended |
|---|---|---|
| 1 | May a squash- or rebase-merged branch go when its tip is exactly the head of a merged PR (GitHub keeps it under `refs/pull/<n>/head`)? | Yes, marked `squash` in the list; without it a squash-merging project gets nothing tidied |
| 2 | May the list offer branches that no story links (the old backlog), when every commit in them is in main? | Yes: nothing is lost, and you see each row |

## Use cases

- You want every old branch and folder shown before anything goes → Spec value 1
- You want work that is not saved or not merged kept → Spec value 2
- You want old merged branches found, not only recent ones → Spec value 3
- You want a folder in a temporary folder or one in use left alone → Spec value 4
- You want some rows kept → Spec value 5
- A project's owner wants no branch or folder before work starts → Spec value 6
- You want codex clones tidied → Not included

## User journeys

First and daily:
- 1. `--list` 2. you say yes 3. the listed merged folders and branches are gone → test: tidy-list
Failure and recovery:
- 1. a file changes after the list 2. `--remove` 3. that row stays with its reason → test: tidy-changed
- 1. a program works in a folder 2. it stays whole 3. a new list later takes it → test: tidy-changed
Another person or machine:
- 1. a teammate's GitHub branch is merged 2. it is never listed → test: tidy-list
Leaving and off:
- 1. you say no 2. nothing was removed; `cleanup: local` lists no GitHub branch → test: tidy-list

## Spec values

1. **The list.** One row per branch, with its folder: number, story, branch, merged (date and PR, `no PR` without one), folder, unsaved work (`no`, or what), ignored files (count), size. Rows that can go come first; kept rows follow with their reason.
2. **What never goes:** a changed or untracked file; a commit that is in neither `origin/<base>` nor (question 1) a merged PR's head; a hand-off that cannot be moved; an unsaved drawing; the branch of an open story; a protected branch; a branch an open PR uses; the main folder and its branch. Ignored files go with their folder, as today.
3. **Merged** means `git merge-base --is-ancestor <tip> origin/<base>` after a fetch, for a branch of any age. PRs are read only for the date, the PR number and question 1. `prsByBranch` (`scripts/lib/gh.js`) reads 5,000 PRs, not 500: #84's branch (PR 196) fell outside them and blocked another card.
4. **Folders.** Only a folder that git lists as a worktree of this repository, and whose `.git` points back, is ever removed: never its parent, a neighbour, a codex clone or any other folder. It stays when `judgeTree` refuses it today (locked, a session or agent in it, a file changed in the last 2 hours, a repository inside it). A detached folder also stays when its commit is only on a branch this run removes.
5. **Confirmation.** The code is the hash of the list. `--remove` takes only listed rows, minus `--keep`; a list over 24 hours old or a wrong code removes nothing. A row whose tip or folder changed stays. What appeared after the list is not touched.
6. **Work starts** with the first file written for the story: the spec draft, or the tests of a fix. Ideas, questions, planning and `story set --branch` open nothing. `card brief` opens a GitHub `story/` branch only for a story you set `--story-branch on` or one already linked (reverses 01-12).

## Windows

| Case | Behaviour | State |
|---|---|---|
| Junction or link in a folder | unlinked first, never followed, also for size | `removeFolder`, `scan`: exists |
| Path over 260 characters | `git -c core.longpaths=true` for status and removal; a failed read keeps the folder | not tried |
| A program works in the folder | `askInUse` renames and restores it first; refused means nothing is deleted | exists |
| A removal stops halfway | the folder stays; next list: `only deleted files in it` | exists |

## Threat model

A careless agent, or a stale list, deletes work that exists nowhere else.

| Attack or accident | Stopped by |
|---|---|
| Agent runs `--remove` unasked | `ask-gate` question; refused at night and Away |
| Work added after the list | every row judged again; branches deleted by the listed sha |
| A look-alike folder or a link out of the folder | two-way worktree pointer; links unlinked first |
| GitHub branch moves during removal | delete with the listed sha as lease; a `story/` delete the push guard refuses uses the refs API after a sha read, with a short race window (accepted: only branches wholly in main) |

## Parts

| Part | One concern | Build items |
|---|---|---|
| A | list and confirmed removal of folders and local branches; 5,000 PRs | 4 |
| B | no `story/` branch without your `on` | 2 |
| C | GitHub branches in the list, after B (else they reopen): this clone's linked or `story-branch` fact branches, or same name and sha as a listed local one; removing a `story/` one clears the story's link and records `story-branch-dropped` | 3 |

## Touches

**Files and callers**

| File | Change | Callers |
|---|---|---|
| `scripts/story/cleanup-list.js` (new) | build, save, remove the list | `cleanup.js` |
| `scripts/story/cleanup.js` | `--list`, `--remove`, `--keep` | `bin/trickster.js`, `orchestrate.js` |
| `scripts/story/worktree-rule.js` | long paths, size in `scan` | `cleanup.js`, `cleanup-kinds.js`, `daily.js`, `worktree-do.js`, `worktrees.js` |
| `scripts/story/worktree-do.js` | long paths | `merge.js`, `train.js`, `train-github.js`, `cleanup.js`, `worktrees.js` |
| `scripts/hooks/ask-gate.js`, `scripts/lib/asks.js` | `cleanup --remove` asks, other `cleanup` never | every Bash call |
| `scripts/lib/gh.js` | limit | `overlap.js` and other `prsByBranch` readers |
| `scripts/ship/story-branch.js`, `scripts/story/branch-setting.js` | `open` and `showLine` need `on` or a link | `cli-cards.js` |
| `scripts/lib/usage.js`, `skills/project-cleanup/SKILL.md`, `skills/feature-build/SKILL.md` | help, the list first, when a folder opens | agents |

**Gone or changed**: changed automatic story branch by size or screen files (B).

**Old tests**

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/story/story-branches.test.js`, `story-branches-journey.test.js`, `test/ship/story-branch-gates.test.js` | update | set `on` where the rule alone opened a branch | B |
| `test/ship/own-cleanup*.test.js`, `merge-cleanup-loop*.test.js` | keep | merge and sweep unchanged | A |

**Lanes**: those the files select.
**Build items**: 9.
**In flight**: `trickster map touches` (partial index): #1412 declares `worktree-do.js` and `scripts/story/**`, #1415 and #1199 `scripts/story/**`; whichever builds second rebases.
**Docs**: `docs/specs/own-cleanup.md`, `docs/specs/story-branches.md`, `docs/specs/merge-cleanup-loop.md` part B (this spec replaces it).

## Alternatives and non-goals

| Option | Result |
|---|---|
| A list, one code, one question | chosen |
| Widen the automatic sweep to any merged branch | no: removes without the list you asked for |
| Ask row by row | no: hundreds of rows |
| Find merged only from PR records | no: a limit hides old ones; git reachability has none |

## Design probe

Uncovered: a folder another session's agent uses with no session record and no change for 2 hours: clean and merged, so nothing is lost, the agent finds it gone: Spec value 4. Stashes are repository-wide and survive: Not included.
General form: the same verdict as merge and sweep, plus a saved list that a yes points to; reusable for other destructive commands.
Wins: A alone clears most of the pile; B stops new empty branches.
Cost: one status and size walk per folder (155 here, time not tried); one PR list call.
Changeability: what may go stays in `worktree-rule.js`; the columns in `cleanup-list.js`.
Loop: `--list` opens it, `--remove` closes it; an unused list expires after 24 hours and removed nothing.

## Rollout

- New optional state files; an older pinned copy ignores them: no migration.
- Undo: a removed branch is `git branch <name> <sha>` from the `.json` list, printed per row; ignored files are not recoverable.

## Contract

| Item | Change |
|---|---|
| `trickster cleanup`, `--dry-run` | kept |
| `trickster cleanup --list`, `--remove <code> [--keep <numbers>]` | new |
| Story branch rule (size L, screen files) | changed: needs `--story-branch on` |

## Test plan

Journey tidy-list (`test/ship/tidy-once.test.js`):
  1. Old merged branch with folder, merged branch of no story, unmerged one, open story's one → list shows the columns; `--remove` takes only the first two, hand-off moved, linked folder's contents stay.
  2. Refused: wrong or 25-hour-old code, unattended → the reason, nothing removed.
  3. `--keep 1` → row 1 stays; a teammate's GitHub branch never listed; `local` lists none.

Journey tidy-changed (same file):
  1. After the list: a new file, a commit, a running program, a new branch → each stays; the rest goes.
  2. Cleanup: a `story/` branch removed → link cleared, `card brief` opens no new one.

Journey tidy-open (`test/story/tidy-open.test.js`):
  1. Size L feature, `card brief` → no branch on GitHub; with `on` → opened as today.

Rules (unit tests): row verdicts, the code of a list, `--keep` parsing, a PR list cut at its limit reads `no PR`.
Test files: `test/ship/tidy-once.test.js`, `test/story/tidy-open.test.js`

## Status

Spec drafted 26-12, not critiqued or agreed. Next: critic, then the two open questions. Nothing built, nothing deleted.
