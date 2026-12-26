<!-- template: spec v4 -->
# Old branches and folders go once (story #1396)

Feature: one list of every old branch and story folder, removed after your yes; a story branch opens only when you turn it on.
Goal: finished work stops piling up; nothing unsaved or unmerged is lost.
Concepts: problem resource leak, data loss; design preview before destructive action; implementation reachability check, lazy creation; code cleanup verdict (`judge`)
What it is: you see every old branch and folder, then one command removes the ones you confirmed.
Why: at main `f47d7d2d` this PC has 155 worktrees (146 in temporary folders), 212 local branches (148 wholly in main) and 23 `story/` branches on GitHub.
How it works for you: ask to tidy up, read the list, say yes.
What changes: the pile goes; no empty story branches.
Who: you, once; later any project.

Flow:
1. You ask to tidy → `trickster cleanup --list` prints progress lines and the numbered list, writes `<state>/cleanup-list.md` (sent to you) and ends with `Remove these: trickster cleanup --remove <code>`. The skill runs it, and `--remove`, in the background.
2. You say yes, or name rows → `trickster cleanup --remove <code> [--keep 3,7] [--release 5]` asks: `Remove <n> folders and <n> branches from the list of <time> (code <code>), keeping <numbers>?`
3. Each listed row, and no other, is checked again → progress lines, then `removed <n>, kept <n>` with reasons and an undo line per removed branch.

Who can do what: `--list` and a plain `cleanup` never ask. `--remove` from your session needs your Allow (`ask-gate`); it refuses from an agent, in a night run and in Away. Typed in your own terminal by day, the command is the yes; in a night run it refuses there too.
Created / changed: `cleanup-list.json` and `.md` at `--list`; removals and `<state>/cleanup-removed-<code>.json` at `--remove` only.
Ends / cleanup: the next `--list` overwrites the list; a removal record goes `state.retentionDays` (30) after its last change (`cleanState`, `scripts/lib/retention.js`).
Settings: none new; `work.profiles.<name>.cleanup: local` keeps GitHub branches off the list; `off` limits only the automatic cleanup.
Notifications: none.
Reuse: extends `judgeTree`, `listTrees`, `scan`, `statusOf` (`worktree-rule.js`), `dropFolder`, `removeFolder`, `removeBranch`, `removeRemote` (`worktree-do.js`), `trickster cleanup` (`cleanup.js`), `gate` (`scripts/hooks/ask-gate.js`), `open` (`scripts/ship/story-branch.js`). The list: new `scripts/story/cleanup-list.js` (none exists).
Not included: codex clones; others' branches; a schedule; new automatic removals.

Open questions: none. Answered 26-12: a story branch on GitHub is never created unless turned on (Spec value 6).

## Use cases

- You want to see every old branch and folder first → Spec value 1
- You want unsaved or unmerged work kept → Spec value 2
- You want old merged branches found → Spec value 3
- You want a folder in use left alone → Spec value 4
- You want some rows kept or released → Spec value 5
- A project's owner wants nothing opened before work starts → Spec value 6
- You want codex clones gone → Not included

## User journeys

First and daily:
- 1. `--list` 2. you say yes 3. the listed merged folders and branches are gone → test: tidy-list
Failure and recovery:
- 1. a file changes after the list 2. `--remove` 3. that row stays with its reason → test: tidy-changed
- 1. a program works in a folder 2. it stays whole 3. a new list later takes it → test: tidy-changed
Another person or machine:
- 1. a teammate's GitHub branch is merged 2. it is never listed → test: tidy-list
Leaving and off:
- 1. you say no 2. nothing was removed → test: tidy-list

## Spec values

1. **The list.** One row per branch, with its folder: number, story, branch, merged (date and PR, `no PR` without one), folder, unsaved work (`no`, or what), ignored files. No size column. Removable rows first, then kept ones with their reason. A branch no story links is marked `no story`; one whose name carries an open story's number stays.
2. **What never goes:** a changed or untracked file; unmerged commits; a hand-off that cannot be moved; an unsaved drawing; an open story's branch; `branches.protected` and the remote's default branch; a branch an open PR uses; the main folder and its branch. For `--list` and `--remove`, a folder with an ignored file stays, the names as the reason; you can release a named row. Files are judged one by one (`git ls-files --others --ignored --exclude-standard -z`), not counting the hand-off sources `dropFolder` moves, links, and `node_modules` at any depth. This check lives in `cleanup-list.js`: the cleanup after a merge and a plain `cleanup` keep taking ignored files ([own-cleanup](own-cleanup.md) value 3).
3. **Merged** means the tip is in the freshly fetched `origin/<base>`, at any age, or a PR with state MERGED, the project's base branch as its base and a head sha equal to the tip (squash, rebase). `--list` reads the PR list page by page (not tried); a failed page counts as a cut list, and a cut or unread list keeps such a row. `overlap.js` (part D) counts a branch merged when its tip is in the base and not on the base's first-parent line, else it asks the PR list.
4. **Folders.** Only a folder git lists as a worktree of this repository, whose `.git` points back, is removed: never its parent, a neighbour or a codex clone. It stays when `judgeTree` refuses it (locked, session or agent, changed in the last 2 hours, repository inside). A folder under `.claude/worktrees/` is listed as kept, `a Claude session's own folder`, and goes only when you release its row. While any listed agent under 12 hours old runs, folders no story links stay: `an agent runs; try again when none does`. A detached folder also stays when its commit is only on a branch this run removes.
5. **Confirmation.** The code covers each row's number, name, sha, folder and verdict. `--remove` takes only listed rows, minus `--keep`; `--release` frees a row kept for ignored files or as a session's own folder, nothing else. A list over 24 hours old or a wrong code removes nothing. A changed row stays; what appeared after the list is not touched. `--remove` holds the sweep's lock (`cleanup.js`), writes each row to the record before removing it and marks it after.
6. **A story branch on GitHub** is never created unless you turn it on for the story (`--story-branch on`), screen stories included (reverses 01-12). The branch of a pull request is always created, as today. A branch already linked keeps working. Work starts with the first file written for the story: the spec draft, or a fix's tests; ideas, questions, planning and `story set --branch` open nothing.

## Windows

| Case | Behaviour |
|---|---|
| Junction or link in a folder | unlinked first, never followed |
| Path over 260 characters | `git -c core.longpaths=true`; a failed read keeps the folder (not tried) |
| A program works in the folder | `askInUse`: nothing is deleted |
| A removal stops halfway | the folder stays: `only deleted files in it` |

## Threat model

An agent or a stale list deletes work kept nowhere else.

| Attack or accident | Stopped by |
|---|---|
| Agent runs `--remove` | the call log names the caller and the command refuses; `ask-gate` asks the main conversation |
| Work added after the list | rows judged again; branches deleted by the listed sha |
| A look-alike folder or a link out | two-way worktree pointer; links unlinked first |
| A tag with the branch's name | `removeRemote` pushes `:refs/heads/<name>` (today the short name can delete the tag, also in merge cleanup) |
| GitHub branch moves during removal | listed sha as lease; a `story/` delete the push guard refuses uses the refs API after a sha read, a short race accepted for branches wholly in main |

## Parts

| Part | One concern | Build items |
|---|---|---|
| A | list and confirmed removal of folders and local branches; full ref in `removeRemote`; ships alone | 4 |
| B | no `story/` branch without your `on` | 2 |
| C | GitHub branches in the list, after B (else they reopen): linked by a story of this clone, or the `story-branch` fact holds exactly origin's sha (30 days after a drop); removing a `story/` one clears the link and records `story-branch-dropped` | 3 |
| D | `overlap.js` asks git before the PR list | 1 |

## Touches

**Files and callers**

| File | Change | Callers |
|---|---|---|
| `scripts/story/cleanup-list.js` (new) | build, save, remove the list; ignored-file and session-folder checks; refuse agent, night, Away | `cleanup.js` |
| `scripts/story/cleanup.js` | `--list`, `--remove`, `--keep`, `--release` | `bin/trickster.js`, `orchestrate.js` |
| `scripts/story/worktree-rule.js` | long paths | `cleanup.js`, `cleanup-kinds.js`, `daily.js`, `worktree-do.js`, `worktrees.js` |
| `scripts/story/worktree-do.js` | long paths, full ref | `merge.js`, `train.js`, `train-github.js`, `cleanup.js`, `worktrees.js` |
| `scripts/story/overlap.js` (D) | git before the PR read | card save and brief, ship |
| `scripts/hooks/ask-gate.js`, `scripts/lib/asks.js` | `cleanup --remove` asks, other `cleanup` never | every Bash call |
| `scripts/lib/workflow-mode.js` | `held` (night or Away) moves here from `ask-gate.js` | `ask-gate.js`, `cleanup-list.js` |
| `scripts/story/call-log.js` (256 lines) | log and match `cleanup --remove`; an unmatched call outside Claude Code is yours | `fact-guard.js`, `callerAgent` users |
| `scripts/hooks/fact-guard.js` | logs it; refuses a subagent's `cleanup --remove` in words | every Bash call |
| `scripts/lib/retention.js` | removal records expire | `lanes/check.js`, `cleanup-kinds.js` |
| `scripts/ship/story-branch.js`, `scripts/story/branch-setting.js` | `open` and `showLine` need `on` or a link; frozen rule and a reopened story keep working | `cli-cards.js`, `cli.js`, `store.js`, `typed-set.js`, `watcher.js` |
| `usage.js`, skills `project-cleanup`, `feature-build` | help, list first, when a folder opens | agents |

**Gone or changed**: changed automatic story branch for screen files (B); `storyBranchOf` knows only the switch and screen files.

**Old tests**

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/story/story-branches.test.js`, `story-branches-journey.test.js`, `test/ship/story-branch-gates.test.js` | update | set `on` where screen files alone opened a branch | B |
| `own-cleanup*`, `merge-cleanup-loop*` tests | keep | verdicts unchanged | A |
| `test/unit/card-readers.test.js` | update | screen files alone no longer open a story branch | B |
| `test/story/overlap-draft.test.js` | keep | unchanged | D |

**Lanes**: by files.
**Build items**: 10.
**In flight**: #1412, #1415 and #1199 declare `scripts/story/*` files; the second to build rebases.
**Docs**: `own-cleanup.md`, `story-branches.md`, `merge-cleanup-loop.md` part B (replaced).

## Alternatives and non-goals

Chosen: a list, one code, one question. Not: a wider automatic sweep (no list first), a question per row, PR records alone (a limit hides old ones).

## Design probe

Uncovered: a clean, merged, linked folder of a session with no record and no change for 2 hours is found gone: Spec value 4. Stashes survive: Not included.
General form: the existing verdict plus a saved list a yes points to.
Wins: A alone clears most of the pile.
Cost: one status and ignored-file read per folder (155 here, time not tried), so progress lines and a background run; one paged PR read per `--list`.
Changeability: what may go stays in `worktree-rule.js`.
Loop: `--list` opens, `--remove` closes; an unused list expires.

## Rollout

- New optional state files; an older pinned copy ignores them: no migration.
- Undo, printed per removed branch from the record: a tip in the base `git branch <name> <sha>`; one merged only by its PR `git fetch origin refs/pull/<n>/head:<name>` (not tried). Released ignored files are gone.

## Contract

| Item | Change |
|---|---|
| `trickster cleanup`, `--dry-run` | kept |
| `trickster cleanup --list`, `--remove <code> [--keep <n>] [--release <n>]` | new |
| Story branch for screen files | changed: needs `--story-branch on` |

## Test plan

Journey tidy-list (`test/ship/tidy-once.test.js`):
  1. Merged branch with folder, squash-merged one, `no story` one, unmerged one, open story's one → columns shown; `--remove` takes only the first three; hand-off moved, linked folder's contents stay.
  2. Stays: a PR merged into a story branch; a failed PR page; a same-named tag; the default and a protected branch; a `.claude/worktrees/` folder (goes with `--release`). A folder with only hand-offs goes; one with `.trickster/notes` too stays (goes with `--release`).
  3. Refused: wrong or 25-hour-old code, night run (also typed in a terminal), Away, agent → reason, nothing removed. Typed in a terminal by day → removed. `--keep 1` keeps row 1; a teammate's GitHub branch is never listed; `local` lists none.

Journey tidy-changed (same file):
  1. After the list: a new file, a commit, a running program, a new branch → each stays; the rest goes. A listed agent → no-story folders stay. A removal that stops halfway → its row is in the record, unmarked.
  2. Cleanup: a `story/` branch removed → link cleared, `card brief` opens no new one.

Journey tidy-open (`test/story/tidy-open.test.js`):
  1. A card naming a screen file, `card brief` → no branch on GitHub; with `on` → opened as today.

Rules (unit tests): row verdicts, the list's code, `--keep` parsing, overlap on a merged branch (not on the first-parent line) and an empty one.
Test files: `test/ship/tidy-once.test.js`, `test/story/tidy-open.test.js`, `test/unit/tidy-rules.test.js`

## Critique

Critic: spec-reviewer 26-12 at 370d8d96c, 8 findings

- 1: Ignored files go with the folder unseen → Spec value 2
- 2: `removeRemote` can delete a same-named tag → Spec value 2
- 3: A same name and sha is no proof a GitHub branch is this clone's → Spec value 2 (Part C rule)
- 4: A PR merged into another branch is not merged → Spec value 3
- 5: A running agent may use a folder no story links → Spec value 4
- 6: The yes is not bound to what is removed → Spec value 5
- 7: Story branches do not open by size; reader files missing → Spec value 6
- 8: A higher PR limit only moves the cut → Spec value 3
Builder's read (`Pass: builder`) 26-12 at ae291a840, 8 findings, all taken

- Builder 1: The ignored-files rule would also change the cleanup after a merge → Spec value 2
- Builder 2: Refusing agents and night needs the call log and a shared `held`; own terminal unsaid → Spec value 5 (Who can do what, Touches)
- Builder 3: The sha undo fails for a tip merged only by its PR → Spec value 3 (Rollout)
- Builder 4: The removal record had no own file, order, expiry or lock → Spec value 5
- Builder 5: A Claude session's folder could be removed unnamed → Spec value 4
- Builder 6: Ignored folders were not judged file by file → Spec value 2
- Builder 7: `overlap.js` is its own concern → Spec value 3 (part D)
- Builder 8: Size walk, silent long run, cut PR list, full recheck → Spec value 1

Answer 26-12 to the open question: "Yes, only if turned on" → Spec value 6
Owner: agreed 26-12, values 1410c220, main f47d7d2de

## Status

Critique and builder's read taken 26-12; open question answered; not agreed. Nothing built, nothing deleted.
