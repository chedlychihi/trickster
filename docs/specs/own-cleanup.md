<!-- template: spec v4 -->
# trickster cleans up after itself: worktrees, branches, temp folders (story #877)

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
Open questions: 3, see the Q&A list under Critique.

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

1. `trickster worktree add <story> [--at <folder>]`: fetches the base, makes the story's branch from it when it does not exist, else checks it out, in `devEnv.worktreeRoot`/<story>-<short name> or the given folder; links
   `devEnv.linkDirs`; refuses a path over 180 characters; prints the path and, when the project has `devEnv.perWorktree`, that command. A branch that is already checked out somewhere: its folder is printed, no second one is made.
   `trickster worktree remove <story>`: the links go first, then the folder; refused under value 3. The skill `worktree` names the two commands instead of its nine steps.
2. After a merge through `trickster merge`, when the merge is on the base branch: the merged story's worktree, its local branch and its GitHub branch go, in this order. Local: `git branch -d` only. GitHub: only the sha that was
   merged (`--force-with-lease=<branch>:<sha>` on the delete), so a later push keeps the branch. A failed step is one line and never makes the merge red. Printed: `Cleaned up #<id>: worktree, branch, GitHub branch`, or what
   stayed with its reason.
3. Never removed, and named with the reason: a worktree with a changed or untracked file that git does not ignore; a branch with a commit the base branch does not hold; the branch or folder of an open or held story; a folder
   a running agent of this session was started in or a live process of trickster works in; the folder the command runs from; the main folder; a protected branch; a worktree on a detached commit made in the last 24 hours; a branch
   that is not a story's branch of this clone (its link, or a shipped fact by this clone). When git, GitHub or the story list cannot be read, nothing of that kind goes.
4. The sweep, `trickster cleanup [--dry-run]`, at Batch done and by hand: value 2 for every merged story of this clone, also those merged on GitHub; worktrees on a detached commit older than 24 hours without changes;
   entries of `agents-active.json` without a sign of life for 2 hours; temp folders (value 8); saved versions (value 5); old runs as today (`state.retentionDays`). One line per kind, `<n> removed, <n> kept`, then at most
   5 kept ones with their reason and `+<n> more`. `--dry-run` prints the same and removes nothing. It never runs while another sweep runs.
5. Saved versions: the newest 5, the current one, the one before it (`current.json`), and each one a live process runs from.
6. A lost `.git` file: a folder git lists as a worktree that exists but has no `.git`. Git commands in it act on the repository around it, for a worktree inside the project the main folder. The shell guard refuses a git command that
   writes, run in such a folder: `this folder lost its .git file: git would change <main folder>: run trickster worktree repair <folder>`. `repair` runs `git worktree repair <folder>` and prints the branch and the changed files
   it finds. `trickster doctor` names such folders. `git worktree prune` is never run before this check: it would forget them.
7. One temp root: `~/.trickster/tmp/<clone id>/<process id>-<start time>/`. Every product file that makes a temp folder asks `scripts/lib/own-temp.js` for one; it goes when the process ends. The lanes pass it to their children
   as `TEMP`, `TMP` and `TMPDIR`, with `runtime.shortTemp` on in its short form; the test helpers do the same for a test file run by hand. When the root cannot be made or is inside a git repository: the system's folder, as today.
   A test fails when a product file uses `os.tmpdir()` to make a folder outside that helper.
8. The sweep removes a temp folder when no process with that id and start time lives. It never follows a link and removes nothing outside the root. Trickster's old folders in the system's temp folder (`trickster-*`) go once, when
   older than 24 hours; others are not touched.
9. `work.profiles.<name>.cleanup`: `on` (default) | `local` (GitHub branches stay) | `off` (only by hand).
10. Two parts, each its own PR: part 1 values 1 to 6 and 9, part 2 values 7 and 8.

## Touches

**Files and callers**: part 1: new `scripts/story/worktrees.js` (add, remove, repair, what stays), new `scripts/story/cleanup.js` (the sweep), `scripts/ship/merge.js`, `scripts/ship/ci-merge.js` (after the merge), `scripts/story/cli-cards.js` (Batch
  done), `scripts/install/update-parts.js` (versions), `scripts/hooks/agents-status.js` (old entries), `scripts/git-guard.js` (the lost folder), `scripts/checks/setup.js` (doctor), `scripts/lib/config-work.js` (the knob), `bin/trickster.js`,
  `skills/worktree/SKILL.md`, `skills/project-cleanup/SKILL.md`, `skills/orchestrate/batch.md`.
  Part 2: new `scripts/lib/own-temp.js`; `scripts/codex/tree.js`, `scripts/install/plugin-update.js`, `scripts/install/source.js`, `scripts/lanes/base-worktree.js`, `scripts/lanes/shoot.js`, `scripts/lanes/slowest.js`, `scripts/lanes/short-temp.js`,
  `scripts/lib/browser.js`, `scripts/lib/traps.js`, `scripts/ship/dev-release.js`, `scripts/ship/merge-gate.js`, `scripts/ship/merge.js`, `scripts/ship/train-red.js`, `test/helpers/project.js`.
**Old tests**: the merge tests that look at branches after a merge; the Batch done tests; found by grep at build time.
**Lanes**: story, merge, lib, unit, docs.
**Build items**: 5 in part 1, 3 in part 2.
**In flight**: after #894 (`config-work.js`) and #909 (`main-checkout.js` is read here); #906 changes `skills/orchestrate/batch.md` later.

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

The knob is optional, no format step. The first Batch done after the update prints the dry run and asks once before it removes; afterwards it runs by itself.

## Contract

New: `trickster worktree add|remove|repair`, `trickster cleanup`, the knob `cleanup`, `~/.trickster/tmp`, one refusal (value 6). Changed: merge and Batch done print the cleanup lines. Kept: `trickster codex` cleans its own clones.

## Test plan

Journey own-cleanup (`test/journeys/own-cleanup.test.js`):
  1. Add for a story → folder, branch, linked folder; a second add → the same path, nothing new
  2. Merge → folder, branch and remote branch gone, the linked folder's contents still in the main folder
  3. A changed file; a commit made after the merge; a push after the merge; a held story; a teammate's merged branch → each stays, with its reason
  4. Batch done after a merge on GitHub → swept; `--dry-run` first names the same and removes nothing; `local` and `off`
Journey lost-worktree (`test/journeys/own-cleanup.test.js`):
  1. `.git` removed from a worktree inside the project → commit refused, doctor names it, repair brings the branch back with its changed file
Journey own-temp (`test/journeys/own-temp.test.js`):
  1. A killed child's folder → gone after the sweep; a live child's folder stays; a link inside is not followed
  2. The root cannot be made → the system's folder, the command works
Rules (unit tests): which versions stay; which sign of life keeps an entry; a process id used again by another program; the source check for `os.tmpdir()`.
First real run: `trickster cleanup --dry-run` in this repository, its list compared by hand with `git worktree list` and the open stories.
Test files: `test/journeys/own-cleanup.test.js`, `test/journeys/own-temp.test.js`, `test/unit/own-cleanup.test.js`

## Critique

Scope round 12-12: trickster cleans up by itself after each merge and at Batch done; its own temp folder; a merged story's worktree with uncommitted changes is kept and named.
Open for the round: 1. ask once before the first sweep, or run at once; 2. GitHub branches too in every project, or only where the owner says so; 3. two parts, commands first.

## Status
draft 13-12. Next: the critic.
