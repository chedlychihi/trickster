<!-- template: spec v4 -->
# trickster cleans up after itself: worktrees, branches, temp folders (story #920, part 4 of #877)

Feature: everything the workflow makes for a job goes when the job is over: the worktree, its branches, old saved versions, dead entries, temp folders.
Goal: the owner, 12-12: trickster cleans up by itself, and unfinished work is never touched. Counted by hand 12-12: 52 worktrees (34 not needed), 161 local branches (105), 218 GitHub branches (190), 202 saved versions
  (197), 3,556 empty temp folders of trickster's tests. Counted again 13-12, one day after that clean-up: 20 worktrees, 57 local branches, 23 saved versions.
Who: the owner (a disk and a branch list that stay small); agents (one command for a worktree instead of five steps by hand); teammates (their branches are never touched).
Flow:
  1. A job starts: `trickster worktree add <story>` makes its folder, links what the project shares, and says the path.
  2. Its PR merges: `trickster merge` removes that story's worktree, its local branch and its GitHub branch, one line for what went and one for what stayed.
  3. The batch ends: the sweep takes what was left by crashes and by PRs merged elsewhere, trims saved versions and names what it kept.
  4. A program is killed: its temp folder stays with its name on it; the next sweep removes it.
  5. A worktree lost its `.git` file: trickster says so before a git command there hits the main folder, and repairs it.
Who can do what: add, remove, sweep: the main conversation and its agents, each agent only its own story's worktree. Remove something with changes: nobody through this command; the owner by hand.
Created / changed: worktree folders, local and GitHub branches of this clone's stories, `.trickster/pkg/`, `~/.trickster/tmp/`.
Ends / cleanup: this is the cleanup.
Settings: `work.profiles.<name>.cleanup` (value 9).
Notifications: the lines at merge and at Batch done.
Reuse: skills `worktree` and `project-cleanup` (they keep the judgement, lose the steps); `scripts/lanes/base-worktree.js` (links shared folders, unlinks them first); `scripts/lib/retention.js` (what expires in the state);
  `scripts/install/update-parts.js` (`current.json`: version and previous); `scripts/codex/sweep.js` (leftover processes by folder); `scripts/lib/process-start.js` (is this still the same process);
  `scripts/lanes/short-temp.js` (short Windows path); `scripts/story/check-invariants.js` (merged stories whose worktree stands).
Not included: the plugin cache under `~/.claude` (Claude Code's own folder); the older workflow's 63,000 temp folders (another program's); Codex job clones beyond their own command; the story list, facts and hand-offs.
Open questions: none.

## Use cases

- A builder wants its own folder with the project's shared folders in it when its job starts → Spec value 1
- The owner wants a merged story's leftovers gone when its PR merges → Spec value 2
- The owner wants unfinished work left alone when the cleanup runs → Spec value 3
- A teammate wants their branches untouched when somebody else cleans up → Spec value 3
- The owner wants leftovers of crashes and of PRs merged on GitHub gone when a batch ends → Spec value 4
- The owner wants to go back one version when old saved versions were trimmed → Spec value 5
- An agent wants to be stopped when its worktree no longer is one → Spec value 6
- The owner wants no temp folder left when a run is killed → Spec value 8
- The owner wants to see what would go when they do not trust it yet → Spec value 4
- A project's owner wants to keep the branches when their team works that way → Spec value 9

## User journeys

First and daily:
- 1. a job starts with one command 2. its PR merges 3. the folder and both branches are gone, one line says it → test: own-cleanup
Failure and recovery:
- 1. the merged story's worktree has a changed file 2. it stays and Batch done names it → test: own-cleanup
- 1. a worktree lost its `.git` file 2. a commit there is refused 3. one command repairs it and the work is still there → test: lost-worktree
- 1. a run is killed 2. the next sweep removes its temp folder, a running one's stays → test: own-temp
Another person or machine:
- 1. a teammate's branch is merged 2. the sweep does not name or touch it → test: own-cleanup
Leaving and off:
- 1. the knob is off 2. a merge and Batch done remove nothing → test: own-cleanup

## Spec values

1. `trickster worktree add <story> [--at <folder>]`: fetches the base, makes the story's branch from it when it does not exist, else checks it out, in `devEnv.worktreeRoot`/<ref>-<short name> (the ref with its clone letter,
   `a-877`) or the given folder; links `devEnv.linkDirs`; refuses a path over 180 characters, as `trickster doctor` warns today, so that 60 stay for the project's own files; prints the path and, when the project has
   `devEnv.perWorktree`, that command. A branch that is already checked out somewhere: its folder is printed, no second one is made. `trickster worktree remove <story>`: the links go first, then the folder; refused under value 3.
   The skill `worktree` names the two commands instead of its steps.
2. After `trickster merge`, when the merge is on the base branch: the merged story's worktree, its local branch and its GitHub branch go, in this order, each only when value 3 allows it. Both branches are deleted by the sha that
   was merged (`git update-ref -d <ref> <sha>`, `git push --force-with-lease=<branch>:<sha> origin :<branch>`), so a later commit or push keeps the branch. `git branch -d` is not used: it lets an unfinished branch go when it was
   pushed. A failed step is one line and never makes the merge red. Printed: `Cleaned up #<id>: worktree, branch, GitHub branch`, or what stayed with its reason.
   Before cleaning, the merge records `{ story, pr, head, from }` in `<state>/cleanup-kept.json`; a later sweep retries what stayed, keeping its 2-hour wait. The record goes when the folder and branches are gone (`cleanup: local`: the GitHub branch does not count); `off` writes no record.
   Every removal moves `.trickster/handoffs`, every profile's `handoffDir` and top-level `handoff` into the main checkout's current hand-off folder, never over a file and never through a link. Each move prints `Moved <file> to <path>`; a failed move keeps the folder and local branch ([merge-cleanup-loop](merge-cleanup-loop.md), values 1 and 2).
3. A branch may go only when all of this is true: it is the branch linked to the story in this clone's list, and the story's linked PR is the one that merged it (exact PR number and branch, never the name's number); GitHub says that PR
   is merged and its last commit is the branch's tip; that tip is in the freshly fetched base; it is no protected branch and no other open PR builds on it. A squash or rebase merge is named: `kept: merged as a new commit, remove by hand`.
   A merge also accepts the local tip at `from`, before its Version commit; a recorded retry accepts `head` or `from` only while GitHub's merged head equals the recorded `head`. Without a record, the sweep keeps today's exact-tip rule; the old backlog gains no ancestor allowance.
   A worktree may go only when its branch may go, or when it has no branch and every commit in it is also on a branch; and it has no changed or untracked file; no listed agent younger than 12 hours works on its story; no file in it changed in the last 2 hours
   (after a merge by this command: no such wait); and it is not the main folder or the one the command runs from. Other ignored files (an `.env`, local output) go with the folder; the line at the merge says how many.
   A lock stays with its reason except exactly `initializing` with a readable lock file over 1 hour old: after every other check, also the loose folder's commit check, removal rechecks and unlocks it. This exception also applies without a cleanup record; judging alone never unlocks.
   Deleted files alone keep the folder with `only deleted files in it (a removal or checkout stopped halfway): restore or delete it by hand`. Worktree add (including review copies) and remove have a 10-minute time limit ([merge-cleanup-loop](merge-cleanup-loop.md), values 3 and 4).
   When git, GitHub or the story list cannot be read, nothing of that kind goes.
4. The sweep, `trickster cleanup [--dry-run]`, when the line is reached and by hand: value 2 for every merged story of this clone, also those merged on GitHub; worktrees without a branch (value 3); saved versions (value 5); old runs as today
   (`state.retentionDays`). Finished agents that stayed listed go after 12 hours, as today; here one whose story is merged goes at once only when no folder of that story stands after the sweep; while its folder stands it goes after 12 hours, and a listed agent younger than that keeps its story's worktree and local branch (value 3). One line per kind, `<n> removed, <n> kept`, then at most 5 kept ones with their reason and
   `+<n> more`. `--dry-run` prints the same and removes nothing. Two sweeps never run at the same time. The first sweep in a clone only prints the list and the command; when the line is reached an agent's call and Away sweep nothing (#1191); once `trickster cleanup` ran there, the sweep works by itself.
5. Saved versions: the newest 5 stay, the current one, the one before it (`current.json`), and each version that the config of the base or of a standing worktree names, because the hooks there need that copy.
6. A lost `.git` file: a folder git lists as a worktree that exists but has no `.git`. Git commands in it act on the repository around it, for a worktree inside the project the main folder (tried 13-12). `trickster doctor` names such
   folders and `trickster worktree repair <folder>` runs `git worktree repair <folder>`, then prints the branch and the changed files it finds. The shell guard refuses `add`, `commit`, `checkout`, `switch`, `reset`, `restore`, `merge`,
   `rebase`, `stash`, `clean` and `push` when the folder it can read (the session's folder, a leading `cd <folder> &&`, `git -C <folder>`) is such a one: `this folder lost its .git file: git would change <main folder>: run trickster
   worktree repair <folder>`. A folder reached in another way is not seen. `git worktree prune` never runs before this check: it would forget the folder.
7. One temp root: `~/.trickster/tmp/<project key>/<process id>-<start time>/` (in a GitHub job `<RUNNER_TEMP>/trickster/…`: a Windows runner's home is on a slow disk, #1276), the key from the main folder's path. The entry points (`bin/trickster.js`, the lanes, the test helpers) make the run's folder once and set `TEMP`, `TMP` and `TMPDIR` for
   themselves and their children; every `os.tmpdir()` follows, so no other file changes. With `runtime.shortTemp` on: its short form. The root comes from the real home folder, also in tests that fake one. It goes when the run ends.
   A program that outlives its starter (the dashboard, a background check) gets the system's temp values back and makes its own folder. The key is 8 hex characters of the main folder's real path, lower case on Windows; the start time is in milliseconds. `trickster hook`, which runs before every command, makes none.
   When the root cannot be made or lies inside a git repository (read once): the system's folder, as today, and `trickster doctor` says so.
8. The sweep then also removes the run folders whose process is gone: one process list per sweep, the start time compared. It never follows a link and removes nothing outside the root. Old folders in the system's temp folder stay:
   their names cannot be told from other programs' for certain. An empty project folder under the root goes too.
9. `work.profiles.<name>.cleanup`: `on` (default) | `local` (GitHub branches stay) | `off` (only by hand).
10. Four parts, each its own PR, in this order: values 1 to 3 and 9 (the commands and the merge); 4 and 5 (the sweep); 6 (the lost `.git`); 7 and 8 (temp folders).

## Touches

**Files and callers**: part 2: new `scripts/story/cleanup.js`, `scripts/story/cli-cards.js` (Batch done), `scripts/install/update-parts.js`, `scripts/hooks/agents-status.js`, `skills/orchestrate/batch.md`, `bin/trickster.js` (the command and its help line).
**Old tests**: the merge tests that look at branches after a merge; the Batch done tests; found by grep at build time.
**Lanes**: story, merge, lib, unit, docs.
**Build items**: 3, 3, 3 and 2.
**In flight**: #894 and #909 are merged; #906 changes `skills/orchestrate/batch.md` later.

## Alternatives and non-goals

The GitHub setting "delete branches after merge": works for GitHub's own merge button only, and changes the repository for everybody; a project may still use it, the delete then finds nothing to do. Deleting by age only:
declined, age says nothing about unfinished work. A background service: not needed, merge and Batch done are the moments. `git worktree remove --force` and `git branch -D`: never, they are how work gets lost.

## Design probe

Uncovered: a worktree made by hand or by another tool: it belongs to a story when its branch does, else it is only named by `--dry-run`
General form: one list of what may go and why not, used by the merge, the sweep and the command
Wins: no cleaning by hand (12-12: about an hour), no git command on the wrong folder
Cost: two GitHub calls per merge; the sweep reads git and the process list once
Changeability: a new kind of leftover is one more entry in the sweep's list

## Rollout

Part 1 (built): new `scripts/story/worktrees.js` (add, remove), `scripts/story/worktree-rule.js` (what may go, value 3), `scripts/story/worktree-do.js` (the removals and the merge's lines), `scripts/ship/merge.js`, `scripts/ship/train.js`, `scripts/ship/train-github.js` (the cleanup is called last; `ci-merge.js` needed no change), `scripts/lib/config-work.js` (the knob), `scripts/lanes/base-worktree.js` and `scripts/story/clone.js` (one export each), `bin/trickster.js`, `skills/worktree/SKILL.md`, `skills/project-cleanup/SKILL.md`.
Part 3: `scripts/hooks/shell-gates.js`, `scripts/checks/setup.js` (doctor), `scripts/story/worktrees.js` (repair). Part 4: new `scripts/lib/own-temp.js`, `scripts/lib/process-start.js`, `test/helpers/lost-worktree.js`, `bin/trickster.js`, `scripts/lanes/check.js`, `scripts/lanes/short-temp.js`, `test/helpers/project.js`.

The knob is optional, no format step. The first sweep in a clone is a dry run: it prints what would go and the line `trickster cleanup` that does it; when the line is reached Away sweeps nothing (#1191); once that command has run there, the sweep works by itself.

## Contract

New: `trickster worktree add|remove|repair`, `trickster cleanup`, the knob `cleanup`, `~/.trickster/tmp`, one refusal (value 6). Changed: merge and Batch done print the cleanup lines. Kept: `trickster codex` cleans its own clones.

## Test plan

Journey own-cleanup (`test/journeys/own-cleanup.test.js`):
  1. Add for a story → folder, branch, linked folder; a second add → the same path, nothing new
  2. Merge → folder, branch and remote branch gone, the linked folder's contents still in the main folder
  3. A changed file; a commit made after the merge; a push after the merge; a held story; a teammate's merged branch → each stays, with its reason
  4. Batch done: the first time a dry run, after `trickster cleanup` by itself; a PR merged on GitHub is swept, a squash merge is named; `local` and `off`
  5. A teammate's merged `a-12` branch beside this clone's story 12; a fresh branch without a commit; another open PR built on the branch; a commit only a loose worktree holds → each stays; an ignored `.env` → goes with its folder, counted in the line
Journey lost-worktree (`test/journeys/own-cleanup.test.js`):
  1. `.git` removed from a worktree inside the project → commit refused in the folder, with `cd` and with `-C`; doctor names it; repair brings the branch back with its changed file
Journey own-temp (`test/journeys/own-temp.test.js`):
  1. A killed child's folder → gone after the sweep; a live child's folder stays; a link inside is not followed
  2. The root cannot be made → the system's folder, the command works
Rules (unit tests): which versions stay, also one only an old branch's config names; a process id used again by another program; the temp root inside a repository; a fake home.
First real run: `trickster cleanup --dry-run` in this repository, its list compared by hand with `git worktree list` and the open stories.
Test files: `test/journeys/own-cleanup.test.js`, `test/journeys/own-temp.test.js`, `test/unit/own-cleanup.test.js`

## Critique

Scope round 12-12: trickster cleans up by itself after each merge and at Batch done; its own temp folder; a merged story's worktree with uncommitted changes is kept and named.
Critic: spec-reviewer 13-12 at fc4b76d1, 8 findings
- "merged" was not defined, `git branch -d` lets unfinished work go → Spec values 2 and 3
- a loose worktree can hold the only copy of a commit → Spec value 3
- trimming versions could lock out an older branch's hooks → Spec value 5
- three signs of life cannot be read today → Spec values 3 and 4, what can be read
- the guard does not see the folder a command runs in → Spec value 6, what it sees is said
- a name's number can be a teammate's → Spec value 3, the exact linked PR
- the temp part was too big → Spec value 7, set once at the entry points
- the cut was wrong, "asks once" cannot work → Spec value 10; Rollout
Round 13-12: GitHub branches too, by default; the first sweep only shows the list; ignored files go with the folder (the owner's choice over keeping it); four PRs in this order.
Owner: agreed 14-12, values e6b6529d, main bc1685e0b
Build 13-12: the build keeps one more case than value 3 lists: a folder a Claude session was active in during the last 12 hours (the desktop app puts sessions in the worktree folder, and a merge is often started from the main folder); for the owner to confirm.
Build part 2: the sweep and the merge keep and name one more case: an ignored folder that holds its own git repository with commits no remote has (found in part 1's review, filed in #918 with the owner's yes).
Checked: 13-12 at main 651152b13, main 651152b1: the settings uxFindings, planOrder, prepareMinutes and triage stand beside the new cleanup setting; fact-guard and call-log changes do not touch worktrees or branches; no value of own-cleanup.md changes

Critic 14-12 on values 7 and 8: spec-reviewer at f1dc6f7b, 3 findings (a program that outlives its starter loses its temp folder; empty project folders pile up; key and path length open) → Spec values 7 and 8

## Status
agreed 13-12. Part 1 built (values 1, 2, 3 and 9). Part 2 (values 4 and 5, the sweep): built. Part 3 (value 6, lost `.git` file, #919): built. Part 4 (values 7 and 8, own temp root, #920): built.
