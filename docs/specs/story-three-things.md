<!-- template: spec v4 -->
# Idea, story and track are the only things, and a merge leaves nothing behind (#1192)

Feature: main stories, parts, triage and sweep go; a story has a checklist, a merge waits for it, and Done means built. It builds on "One list with a line" (#1191).
Targets: none (no screen change). No file under `ui.files` changes; what each control then does: `story-three-things-data.md`, "The page".
Threat model: a sloppy agent, never a hostile one. Bug classes: a lost wish, a false Done, a merge that waits for ever, an entry lost in the update, a reader that still expects a parent.
Goal: the user, 22-12, about a story that counted as done: "I thought it was implemented".
Who: the user and the main conversation, every day; reviewers and builders by their reports. Notifications: none new. Settings: value 9.
Shared rules: `story-model-rules.md`. Conversion: `story-three-things-data.md`. Why and what is lost: `story-model.md`. First story: `story-list-line.md`.
Reuse: `partSteps` of `scripts/story/spec-parts.js`; `reopen.js`; `check`, `ends`, `release` of `waits.js`; `mergeStories`; the folded-wish line of #1189 (`from #<id>: …`); `replaced()` of `scripts/story/cli-line.js` for the old commands; `VERSION_FILES` of `scripts/lib/source.js`.
Not included: small finds at the review (#1151); finding doubles by their words; the look of the board. The new board's lines (#965): the data file, "The page".

## Use cases
- Sees "Done" and can believe it → Spec value 1
- Merges a story of which one line is not built → Spec value 2
- Puts a wish into another story and finds it built → Spec value 3
- Finds a held story moving again by itself → Spec value 4
- Keeps the rest of a big result without remembering it → Spec value 5
- Says an idea without a home → Spec value 6
- Works without GitHub → Spec value 1
- Updates a project with main stories and parts → Spec value 8
- Cleans up a list of a hundred entries once → Spec value 10

## User journeys
First and daily:
- 1. Three lines are ticked, one is open 2. the merge says which 3. the line is moved to the track 4. it merges. → test: merge-waits
- 1. `story put 1132 into 1186` 2. #1132 is ended, #1186 has the line "from #1132: …" 3. the merge of #1186 waits for it. → test: put-into
Failure and recovery:
- 1. A PR is closed unmerged, or reverted later 2. the story is Building again and says why. → test: real-done
- 1. A story was ended by mistake 2. `story reopen` brings it back. → test: put-into
Another person or machine:
- 1. A project without GitHub merges a branch in git 2. the story is Done; a new empty branch is not. → test: real-done
- 1. A subagent ends or moves a story 2. refused. → test: put-into
Leaving and off:
- 1. A story is dropped while it holds wishes of others 2. each is named and must be moved or dropped. → test: put-into

## Spec values
1. **Done is real.** The rows of `story-model-rules.md`, "Done" and "When it goes back". The merge of a specs-only PR leaves the story where it was.
   - Code: a merged PR with a file besides specs, `VERSION_FILES` and `docs/changes/`. Kind docs: any file except its own spec; `docs/changes/` alone never counts.
   - One function `isWork(fact)` in `facts.js` answers every reader of a merged fact. `files: "specs"` ends nothing: no Done, count, tick or first use. The view's MERGED counts only when no fact says "specs".
   - Stories done before this update stay done; those without a PR show "no PR".
2. **The merge waits for the checklist.** One check beside `lows` in `scripts/ship/review-refusal.js`: `ready()` prints it with the other reasons, and it is asked again right before the merge (`mergePr`, the train's `stillMay`), at night too. It prints each open line with its three commands (a PR of only specs ends nothing and is not held):
   - `story tick <id>.<n> <commit>`: the commit must be on the story's branch. A tick on the page is "ticked by you", without a commit. The card review confirms the ticked lines against the diff. The merge ticks nothing by itself any more (`tickParts` goes).
   - `story step move <id>.<n> --to <story>` or `--to track`: the main conversation only; a line "from #x" never to a track (`story reopen <x>` instead).
   - `story step drop <id>.<n> --why "<text>"`: the main conversation only, never a line "from #x".
   - A new yes to the spec: a line whose text changed is unticked, a removed one ends as "spec changed".
   - A merge past the gate (by hand on GitHub), after the update: an open line "from #x" opens #x again, as today; the others stand under "Needs you". The ticks by the words "merge" and "ship" and the "Step home" question go.
   - A line is an open step of type `task` without an end (`isLine` in `steps.js`); reports, questions, "No verdict" and "Round cap" are none; older ones are moved to the log first. A line shows its running agent: the job card's part names it.
3. **Put X into Y**: `story put <x> into <y>` ends X and adds `from #<x>: <title>` to Y's checklist, once. X keeps its texts, steps and pictures and stays readable; its own open lines count as in that line: the tick means all of X. Refused: Y is ended or an idea, X is running (agent, open PR), X is Y. A spec's yes is refused while a story on its `Grouped in:` line still stands alone, with that command.
4. **A hold names its end**: `--after <id>`, `--until <date>` or `--ask`. Free text alone is refused. "On hold" on the page means `--ask`. A merge or an end of the held story clears it.
5. **A track keeps "still to do"**: up to 30 lines, `story track todo <track> "<text>"`; `story add --from-track <track>.<n>` makes a line a story and ticks it at that story's merge. Shown by `story track list`.
6. **An idea** needs only its text; `--file` is optional. `--why` is optional too. `story accept <id>` makes it a story below the line. No date ends it; `story status` shows the number of ideas beside the line. `--gap` marks a workflow gap: "Line reached", by day and at night, names every open one before its stories, until it is put into a story or ended.
7. **One way to end** without a merge: `story end <id> answered | dropped --why "<text>"`. "Not doing" on the page ends with its reason, as today; a `milestone` it sends is accepted and ignored. The page's button stays off while a line is open, as today: then `story end`.
   - `end`, `put`, `accept`, `step move` and `step drop` are refused for an agent by the guard that refuses `drop` and `resolve` today. In Away an end, a put or an accept is only a proposal, as today.
   - Old commands (`done`, `drop`, `resolve`, `delete`, `triage …`, `sweep …`, `main …`, `upkeep`, `merge`, `milestones`, `step-done`, `step-undo`, `set --parent | --tag | --milestone | --size | --aim | --gain`) print the new one, change nothing and exit 1, for one release. `tag` keeps one value: `set <id> --tag ship-blocker | none` works, and the update keeps that mark on an open story.
8. **The update** alone converts, once (`story-three-things-data.md`), with counts before and after as in the first story. A list of format 4 is not worked out on read: "run /trickster:update". Only a restore of an older copy converts, by the same function.
9. **Settings**: `triage` of each work profile, `stories.caps.inFlightPerMain`, `sweep.quickWins` and `sweep.perSection` are still accepted and do nothing. No new one.
10. **The clean start** and the old small finds: `story-model-start.md`, once per project, with the user's yes to a table that shows both counts first.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Done is real | 4 |
| B | The merge waits for open lines | 4 |
| C | Put into, ends and holds | 4 |
| D | Track's still to do, ideas | 4 |
| E | Story side without main stories | 4 |
| F | Dashboard side without main stories | 3 |
| G | Old code out | 4 |
| H | The update | 3 |
| I | Texts and clean start | 4 |

What each part holds: `story-three-things-data.md`, "The parts".

**Order:** A + C, B + D, H + I, E + F, G: at most two builders at once. A file named in both parts of a step belongs to the first; the second hands over its lines.

## Touches
**Files and callers** (each once; later parts: the data file):
- A: `scripts/story/stages.js`, `scripts/story/view.js`, `scripts/story/links.js`, `scripts/story/watcher.js`, `scripts/story/reopen.js`, `scripts/story/facts.js`, `scripts/story/sync.js`, `scripts/story/store.js`, `scripts/story/one-list.js`, `scripts/story/status.js`, `scripts/story/planner.js`, `scripts/story/changes.js`, `scripts/story/resolve.js`, `scripts/story/check-invariants.js`, `scripts/story/look-back.js`
- B: `scripts/ship/merge.js`, `scripts/ship/review-refusal.js`, `scripts/ship/train.js`, `scripts/story/steps.js`, `scripts/story/spec-parts.js`, `scripts/story/needs-you.js`, `scripts/story/cli.js`, `agents/card-reviewer.md`
- C: `scripts/story/cli-line.js`, `scripts/story/cli-inbox.js`, `scripts/story/cli-more.js`, `scripts/story/spec-agree.js`, `scripts/story/extras.js`, `scripts/story/waits.js`, `scripts/story/round-cap.js`, `scripts/story/management-facts.js`, `scripts/story/overlap.js`, `scripts/hooks/agent-verbs.js`
- D: `scripts/story/tracks.js`, `scripts/story/inbox.js`, `scripts/story/next-start.js`
- E: `scripts/story/mains.js`, `scripts/story/cards.js`, `scripts/story/stale-specs.js`, `scripts/story/orchestrate.js`, `scripts/story/plan-computed.js`, `scripts/story/drift.js`, `scripts/hooks/agents-status-recover.js`, `scripts/ship/ship.js`
- F: `scripts/dashboard/needs.js`, `scripts/dashboard/actions.js`, `scripts/dashboard/actions-panel.js`, `scripts/dashboard/status-band.js`
- G: deleted `triage-pass.js`, `triage-state.js`, `triage-proofs.js`, `sweep.js`, `sweep-apply.js`, `related.js`, `upkeep.js`, `parent-repair.js`, `criteria.js` in `scripts/story` (the Codex sweep stays); `bin/trickster.js`, `scripts/hooks/fact-guard.js`, `scripts/lanes/history.js`, `scripts/story/stories.js`, `scripts/story/cli-status.js`. `scripts/story/list-notes.js` (`punchList` goes)
- H: new `scripts/story/three-things-migration.js`; `scripts/lib/migrations.js`, `scripts/lib/config.js`, `scripts/story/one-list-migration.js`, `scripts/story/migrate-types.js`, `scripts/story/cli-moves.js`, `scripts/story/restore.js`; `trickster.config.json` in its own PR right after the update
- I: `skills/triage/SKILL.md` (goes), `skills/regroup/SKILL.md`, `skills/orchestrate/list.md`, `skills/orchestrate/idea.md`, `skills/feature-build/SKILL.md`, `skills/session-end/SKILL.md`, `rules/story-writing.md`, `agents/tracker.md`, `docs/rules/team-playbook.md`; new `docs/changes/1192-three-things.md`

**Old tests**: by part in `story-three-things-data.md`.
**Lanes**: story, unit, ship, merge, dashboard, codex, lib, docs, install
**Build items**: 34
**Route**: risky (merge gate, state format)
**In flight**: `story-model-start.md`, "Other stories"

## Alternatives and non-goals
| Rejected | Why |
|---|---|
| Keep main stories only for very big results | a thing that is story and theme at once is where "is it done?" gets lost |
| Only warn about an open line | that is today: 6 of 427 merged stories had one and nobody saw it |
| End ideas after 30 days | nothing may vanish silently |

## Design probe
Uncovered: a wish only said in chat → Not included.
General form: work leaves the list only by being built, moved or ended with a reason.
Wins: Done can be believed.
Cost: at a merge someone answers each open line; about 1,500 lines fewer.
Changeability: a new end is one row and one function.

## Rollout
- FORMAT 23 and list format 5, in a new `scripts/story/three-things-migration.js`: a step `{ to: 23, report: true }` after step 22, with its lock, counts, save and backup. Older formats run 22, then 23.
- Part A keeps the file list of a PR in its merged fact; for older merges it is read once from git by the merge commit. Unknown: the story stays done.
- The way back is that of the first story. The newer list is kept aside, because the version gone back to already has that code (#1191).

## Contract
| Item | Change |
|---|---|
| story | gone `parent`, `level`, `mainState`, `mergedFrom`, `tag`, `milestone`, `size`, `aim`, `gain`, `note`, `exit`, `expiresAt`; `resolution.kind` is done, answered, put into, dropped; hold always with `after`, `until` or `ask` |
| step | new `from`, `movedTo` |
| fact `merged` | new `files: "work" | "specs"` |
| commands | values 2 to 7 |
| `/api/state` | kept; `parent`, `level` are no longer sent and read as "no bigger story" |
| lines | "#n waits for its checklist: …", "#x stands alone: trickster story put x into y" |
| config | value 9 |

## Test plan
Journey real-done (`test/story/real-done.test.js`):
  1. Merged PRs with code, only specs, only version files, a document of a docs story → Done, not, not, Done
  2. Closed unmerged, reverted, reopened → the status and the words of the table; an old PR no longer counts
  3. No GitHub: own commits merged, an empty branch, a squashed branch → Done, not, asked once for the commit
Journey merge-waits (`test/merge/merge-waits.test.js`):
  1. An open line at a single merge, in the train, by auto-merge at night → refused with the three commands; after each of them it merges
  2. A tick without a commit, or with one of another branch → refused; a line reworded at a new yes → open again; a removed one → ended "spec changed"
  3. A merge by hand on GitHub → the open lines under "Needs you"
  4. A question or a report among the steps → does not stop it
Journey put-into (`test/story/put-into.test.js`):
  1. X into Y → X ended, one line in Y, also when run twice; the yes for a spec with a lone story → refused, then accepted
  2. Refused: X running; Y ended; a subagent with `end`, `put`, `accept` and `step move`, each by the hook and by the command → nothing written; in Away each is a proposal
  3. Race: Y merges while X is put into it → one of the two is refused
  4. Y dropped with wishes, X reopened → both named, the line is gone from Y
Journey holds (`test/story/holds-end.test.js`):
  1. Each of the three ends; words alone → refused; a merge and an end clear it
Journey track-todo (`test/story/track-todo.test.js`):
  1. A line, a story from it, its merge → ticked; the 31st line → refused; an idea without a home, accepted → below the line; two gaps open, one put into a story → "Line reached" names only the other, by day and at night
Journey three-update (`test/install/three-things-update.test.js`):
  1. A project with each row of "Conversion", and one main that fits two rows → the first wins; the counts; running work the same; every ended part has its line
  2. A count differs → the old state is back; the older version → the old list
Page (`test/dashboard/three-things-page.test.js`): "On hold" asks, "Not doing" ends with its reason, a sent milestone changes nothing, a tick is "ticked by you", also without a branch; on this story's branch no file under `ui.files` changed
Rules (`test/unit/three-things.test.js`): `convert` twice gives the same; Done from files; which steps are lines
Texts (`test/docs/three-things-texts.test.js`): no skill, rule or agent names a gone command or a main story
Test files: `test/story/real-done.test.js`, `test/merge/merge-waits.test.js`, `test/story/put-into.test.js`, `test/story/holds-end.test.js`, `test/story/track-todo.test.js`, `test/install/three-things-update.test.js`, `test/dashboard/three-things-page.test.js`, `test/unit/three-things.test.js`, `test/docs/three-things-texts.test.js`

## Critique
Critic: spec-reviewer at e01b94d60a5911088de8c689222066e01fd553d0, 8 findings
- 1 taken: controls of the page that would break → values 4, 7; `story-three-things-data.md`, "The page"
- 2 taken: open mains that would have ended → `story-three-things-data.md`, "Conversion"
- 3 taken: ideas under a main → `story-three-things-data.md`, "Conversion"
- 4 taken: new verbs an agent could have used → value 7
- 5 taken: a tick proved nothing; a wrong count → value 2, "Alternatives"
- 6 taken: a line after a changed spec → value 2
- 7 taken: Done for documents, version files → value 1
- 8 taken: too many parts, two forms on read → Parts, value 8

Critic: spec-reviewer 2026-12-23 at 63a9cefbaf4916fdb3e4737206a0a0400826f97a, 8 findings, all taken
- 1: older updates and older copies → value 8, Rollout, data "The update"
- 2: a specs-only merge read as merged → value 1, data "Done"
- 3: a merge past the gate, the second check → value 2
- 4: put, ends and holds left open → value 3, data "Ends and holds"
- 5: command forms → values 2, 6, 7, data "Command forms"
- 6: missing callers, two wrong files → Touches
- 7: order of the parts, old tests → Parts, data "Old tests"
- 8: today's stories with open lines → value 2, data "Conversion"
Owner: recommended answers, unattended 23-12, values cad95489, main 335f9faac

## Status
- 23-12: built (parts A to I) and tried on a copy of the real list: 980 entries kept, 36 stories and 40 ideas open before and after, no story left "merged, not done". Next: the reviews, the owner's yes, the update on the owner's clone, then the clean start of the list.
