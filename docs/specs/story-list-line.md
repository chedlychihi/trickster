<!-- template: spec v4 -->
# One list with a line (#1191)

Feature: all stories stand in one order, and a line in it says how far tonight or this week goes. The batch, the typed goal steps, the computed rank and `plan.json` go.
Targets: none (no screen change). The dashboard keeps its look and its code in `dashboard-src`; only the data behind it changes (value 8).
Threat model: a sloppy agent, never a hostile one. Bug classes: an entry lost or doubled in the update, a line that moves by itself, an agent that moves work into the plan, a start below the line, two orders that disagree.
Goal: the user, 23-12: "i dont get why story management is so sloppy"; "the one list is the plan".
Who: the user and the main conversation, every day; agents only read. Notifications: value 7. Settings: value 10.
Shared rules: `story-model-rules.md`. Tables: `story-list-line-data.md`. Why and what is lost: `story-model.md`. Second story: `story-three-things.md`.
Reuse: `moveStory`, `slots` of `scripts/story/stories.js`; `clashesOf`, `mergedOf`, `parallelNow` of `planner.js`; `nightOn` of `scripts/lib/switches.js`; the update's `backUp` and `restore`. New: none exists for the line, `scripts/story/one-list.js`.
Not included: main stories, parts, ideas, triage and small finds stay as they are (`story-three-things.md`); one shared line for two clones; the new board (#965).

## Use cases
- Puts a story first and sees it start next → Spec value 1
- Says how far tonight goes → Spec value 2
- Sees how much of it is done → Spec value 3
- Sees why a story above the line does not start → Spec value 4
- Lets it run at night and finds no unplanned build → Spec value 7
- Is there when the line is reached and picks the next stretch → Spec value 7
- Files a new story without disturbing the plan → Spec value 5
- Opens the dashboard and finds everything where it was → Spec value 8
- Runs the update in the morning and reads what it did → Spec value 9
- Goes back to the older version → Spec value 9
- Types an old command → Spec value 6

## User journeys
First and daily:
- 1. `story move 12 first` 2. #12 is the next start; the dashboard's Plan names it as Next. → test: one-list
- 1. `story line after 12 --goal "Safe agents"` 2. "0 of 3 done" 3. one merges: "1 of 3 done", the line has not moved. → test: one-list
Failure and recovery:
- 1. The first story above the line is on hold, the second shares a file with running work 2. the third starts; both say why. → test: next-start
- 1. The update finds other counts than before 2. it puts the copy back and says which count. → test: list-update
Another person or machine:
- 1. A subagent moves a story or the line 2. refused, nothing written. → test: one-list
- 1. A second clone updates later 2. its own list becomes one order with its own line. → test: list-update
Leaving and off:
- 1. `story line none` 2. no line: the whole list is the plan, no start is refused. → test: one-list
- 1. A story is filed after the update 2. the user goes back to the older version 3. the old list, batch and tracks are back; the output names the saved copy that holds the new story. → test: list-update

## Spec values
1. **One order.** Every entry that is no idea has a different whole number `order`; smaller comes first. Done stories keep theirs. `story list`, the start, ship, the merge train and the dashboard read this one order.
2. **The line** is `line: { order, goal, until, at }` on the list: `order` lies between two stories, `goal` one sentence (at most 120 characters), `until` free text that is only shown, `at` when this stretch began. Moving the line keeps `at`. A line set when there was none, when nothing open stood above it, or with `--new`, begins a stretch.
3. **The count**: "38 of 50 done". All: open stories above the line, plus the done ones. Done: above the line, ended as done, finished after `at` (`doneAt`, else the time of its merged fact). Dropped, duplicate and moved ones count nowhere. A main story counts once, its parts not. Same number in the terminal, the status line and the dashboard.
4. **Next start**: the first story above the line in stage To do or Spec with an agreed spec, that is not held, waits for no open story, shares no file with running work and finds a free place. At night the reasons "risky route" and "needs you" stay. The others keep their place and say why, the first reason that is true, in this order: "on hold: …", "waits for …", "no agreed spec", "shares <file> with …", "all places taken".
5. **New stories** go below the line, after the last open story of their track; without a track last. A part goes right after its main story's last part. Its track is the one it was filed in, never worked out from its main story. No idea gets an end date any more and none is applied: `expireIdeas` goes. A story or part that comes above the line one by one after `at` gets `joined: { at, why }` (a detour); stories that come above because the line itself moved do not.
6. **Commands.** Only the main conversation changes order, line and track, with the batch's refusal today.
   - `story line` shows it; `line after <id> [--goal "…"] [--until "…"] [--new]`; `line none`.
   - `story move <id> first`, `--before <id>`, or `above --why "<reason>"` (last place above the line). A main story takes its parts along.
   - `story set <id> --track <track>` or `--track none`. `track add | set | list | retire` stay.
   - A start below the line is refused for builder, test-writer and Codex: `#12 is below the line: trickster story move 12 above --why "<reason>"`. As today a blocker, a hotfix and a story with its own open PR start anyway.
   - With a line set, two refusals stay as they are with an open batch: `story add` ("new work goes through story idea"), and an agent adding a part to a story above the line.
   - Old commands (`story-list-line-data.md`, "Old commands") print the new one, change nothing and exit 1, for one release.
7. **Line reached**:
   - the user is there, and nothing above it is open: "Line reached: 50 of 50 done. Next in the list: <five stories with their estimates>." The main conversation proposes a stretch and asks once.
   - night run on or Away, and nothing above it runs or can start: "Line reached: no new build. Write the specs of <the next three without an agreed spec>." The start check refuses builders by value 6.
8. **The dashboard stays the same.** `/api/state` and `/api/plan` keep every field and its meaning; only where it comes from changes (`story-list-line-data.md`, "Dashboard"). No file under `ui.files` changes. "Next in the plan" stays the first six To do stories. A track's number and its rows stay as today.
9. **The update** alone converts the saved state (`story-list-line-data.md`, "Conversion"). It counts before and after and refuses its own result when a count differs.
   - Other code works the new form out on read. While `format.json` is older, it refuses to write: "run /trickster:update".
   - At night it stops and waits, as for every format step. In the morning the user runs `/trickster:update` and reads the counts (`story-list-line-data.md`, "What the user sees").
   - `version` in `trickster.config.json` rises by one, to commit in a PR as at every format step.
   - `prune` spares the last backup of an older format, so the way back stays open after later updates.
10. **Settings**: `planSize`, `planOrder`, `prepareMinutes` and `findings.inboxDays` are still accepted and do nothing. No config is edited, no new key.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The new form, worked out on read | 3 |
| B | All readers use it | 4 |
| C | Commands and the start check write it | 4 |
| D | The update and the way back | 4 |
| E | Old code out | 3 |
| F | Texts | 2 |

Six parts in a row (**expand and contract**); the suite is green after each. Their build items: `story-list-line-data.md`.

## Touches
**Files and callers**:
- A: new `scripts/story/one-list.js`; `scripts/story/store.js`, `scripts/story/stories.js`
- B: `scripts/story/planner.js`, `scripts/story/next-list.js`, `scripts/story/needs-you.js`, `scripts/story/orchestrate.js`, `scripts/ship/story.js`, `scripts/ship/train.js`, `scripts/story/status.js`, `scripts/story/plan-computed.js`, `scripts/story/cli-status.js`, `scripts/story/status-print.js`, `scripts/story/drift.js`, `scripts/checks/doctor.js`, `scripts/story/next.js`, `scripts/story/stale-specs.js`, `scripts/dashboard/data.js`, `scripts/dashboard/status-band.js`, `scripts/dashboard/state-cache.js`
- C: `scripts/story/cli.js`, `scripts/story/cli-cards.js`, `scripts/story/cli-more.js`, `scripts/story/tracks.js`, `scripts/story/typed-set.js`, `scripts/story/inbox.js`, `scripts/story/findings.js`, `scripts/story/cards.js` (`batchRefusal`; callers `scripts/hooks/agents-status-recover.js`, `scripts/codex/jobs.js`), `scripts/hooks/fact-guard.js`, `scripts/story/archive.js`, `scripts/story/list-notes.js`, `scripts/story/learn.js`, `scripts/story/daily.js`, `scripts/ship/away-merge.js`, `scripts/story/sweep-apply.js`, `scripts/story/triage-state.js`, `scripts/story/triage-proofs.js`, `scripts/story/cli-inbox.js`, `scripts/story/related.js`, `scripts/story/call-log.js`
- D: `scripts/lib/migrations.js`, `scripts/lib/config.js`, `scripts/install/backup.js`, `scripts/story/store.js`, `scripts/story/placement-migration.js`
- E: deleted `scripts/story/batch.js`, `scripts/story/goal-steps.js`, `scripts/story/placement.js`; start gate and blocker test move to `one-list.js`
- F: `skills/orchestrate/batch.md`, `skills/orchestrate/plan.md`, `skills/orchestrate/list.md`, `skills/checkup/SKILL.md`, `skills/session-end/SKILL.md`, `docs/rules/team-playbook.md`, `docs/checks.md`, `skills/orchestrate/modes.md`, `scripts/story/short.js`; new `docs/changes/1191-one-list.md`

**Old tests**: about 45 files; by part in `story-list-line-data.md`
**Lanes**: story, unit, dashboard, ship, merge, lib, docs, install
**Build items**: 20
**Route**: risky (state format, start check)
**In flight**: #1189, #1101, #1151 and #1010 go before; `story-model-start.md`, "Other stories"

## Alternatives and non-goals
| Rejected | Why |
|---|---|
| Keep the batch and name it "the line" | two orders stay, and they drift: 120 changes in 4 days |
| A drawn line on the dashboard | the user, 23-12: the look stays |

## Design probe
Uncovered: two clones with one common line → Not included.
General form: a prioritised backlog with a cut line, in one file.
Wins: one answer; about 1,000 lines fewer.
Cost: one conversion.
Changeability: a new reason not to start is one row and one function.

## Rollout
- The next FORMAT and list format 4; one step in `scripts/lib/migrations.js`.
- The step runs under the list's lock: read, convert, count, save the list, then remove `plan.json`. A left-over `plan.json` is ignored.
- A list of format 3 is still read (part A), so a restored copy works.
- Going back saves the newer state first, before it restores, and names its folder. A released older version restores without that save.
- Way back and the trial on the real list: `story-model-start.md`.

## Contract
| Item | Change |
|---|---|
| list | new `line`, `tracks`, `needs`; gone `batch`, `lastBatch`, `trackPlacement`; story: new `track`, `joined`, `order` without doubles; gone `feature`, `filedInBatch`, `outsideBatch` |
| `plan.json` | gone |
| commands, config | values 6, 10 |
| lines | "Line reached: …", "#n is below the line: …"; status line "◆ <goal> · 38 of 50 · next: #<id> <title>" |
| `/api/state`, `/api/plan` | kept, every field |

## Test plan
Journey one-list (`test/story/one-list.test.js`):
  1. The main conversation moves #12 first → next start and `story list` begin with it; a main story takes its parts along
  2. A line, a merge, a drop, a move of the line, a new stretch → the counts of value 3, the line's place unchanged by a merge
  3. A story added with and without a track, a part above the line → their places; `joined` only for the part
  4. Refused: a subagent moves story, line or track, or adds a part above the line; `story add` with a line → the file is byte for byte the same
  5. Race: two moves at the same second → both kept, no double number
  6. `line none` → no refusal of a start; an old command → the new one is named, exit 1
Journey next-start (`test/story/next-start.test.js`):
  1. Held, waiting, no spec, shared file, no free place → each reason, and the first that can start
  2. A start below the line by the start hook, its recovery and a Codex job → refused with the command; a blocker, a hotfix and a story with its own open PR start
  3. Line reached by day → five stories with estimates; night run and Away, with only stories above that cannot start → three specs, no build; one still running → not reached
Journey list-update (`test/install/list-update.test.js`):
  1. A project with batch, tracks, parts, notes, typed steps, a listed idea with parts and a part with its own track → each row of "Conversion", the counts printed
  2. Failure: a count differs, or the process dies before the save → the old state is back, `plan.json` still there
  3. No batch, no `plan.json`, an unreadable `plan.json` → no line; no tracks; refused with the file's name
  4. A story filed after the update, two more updates, then the older version → the old list is back, the saved copy holds the new story; a second update converts again
  5. The new version on an older `format.json` → reads work, each write is refused, the file is unchanged
Journey same-dashboard (`test/dashboard/one-list-dashboard.test.js`):
  1. The tests-first commit saves today's `/api/state` and `/api/plan` of one project (`test/fixtures/one-list-dashboard.json`) → the same after the change, and again after an add, a move and a merge; one track holds a main story whose part is in no track list: its number and rows stay (the saved answers and this comparison went with #1192)
  2. On this story's branch, the files changed since main → none under `ui.files` (`isScreenChange`); on another branch skipped, an unreadable diff fails
Rules (`test/unit/one-list.test.js`): `convert` twice gives the same; no order twice; `countOf` with a done story that has no `doneAt`; ideas never get a place
Texts (`test/docs/one-list-texts.test.js`): no skill or rule names a gone command
Test files: `test/story/one-list.test.js`, `test/story/next-start.test.js`, `test/install/list-update.test.js`, `test/dashboard/one-list-dashboard.test.js`, `test/unit/one-list.test.js`, `test/docs/one-list-texts.test.js`

## Critique
Critic: spec-reviewer at e01b94d60a5911088de8c689222066e01fd553d0, 8 findings
- 1 taken: ideas ended by a date nobody sees, a part lost its own track → value 5
- 2 taken: a config edit in the same PR, and what the user reads → values 9, 10
- 3 taken: the way back was pruned away → value 9, Rollout
- 4 taken: parts of a listed idea fell below the line → `story-list-line-data.md`, "Conversion"
- 5 taken: more than one place converted → value 9
- 6 taken: gates that would have opened → value 6
- 7 taken: "line reached" at night with stories that cannot start → values 4, 7
- 8 taken: too many parts, too much beside the point → Parts, Test plan
Owner: recommended answers, unattended 23-12, values 10cf7a7e, main ed1924cc1

## Status
- 23-12: after the second critic; the 8 findings of the first are in too. Agreed.
- 23-12: tests first: commit "Tests first: one list with a line (failing)", six test files of the Test plan.
- 23-12: parts A to F built. Tried on a copy of this repository's own list: 972 entries before and after, 59 stories and 36 ideas open, the same order, and a second run changes nothing. The whole `trickster update` was tried on a copy too: 973 entries before and after, and going back gives the old files byte for byte. Next: the real update, and `trickster.config.json` to format 22 in its own PR.
