<!-- template: spec -->
# Board: one record a story

Part of `board-sections.md`, which holds the agreement, the parts and the files. The card that draws the record: `board-cards.md`, whose "Data", "States" and "Limits" this text names.

## Spec values

Every section below, up to the Test plan.

## One record a story (coordinated views)

`viewsOf(state)` in new `scripts/dashboard/story-view.js` gives every row that `/api/state` sends one record, a finished one too where a project's stage after Merge still draws it. They go out as `views: { [id]: record }`. Cards, Quick look, the Plan's Now, Next and opened tracks, and the stage line read this record and count nothing themselves; `/api/plan` rows name an open story by id only; Done and Detours have no row, so they keep `short`, `title` and `pr`.

| Field | Is | Made from |
|---|---|---|
| `from`, `stage` | the row's own stage; the column (none: finished) | table "Stage" |
| `hold` | true | stage `hold` |
| `track` | `{ id, name }` | the story's `track`, while that track is active |
| `place` | 1, 2, 3 … | table "Place" |
| `group` | `next`, `loose`, `later`, `hold` (To do only) | `board-stages-rest.md`, "Groups in To do" |
| `steps` | `{ done, all, next }` | the whole checklist: `item.steps` of type `task`, without moved and dropped ones (`noTick` of `scripts/story/steps.js`) and agents' reports. Parts and wishes from other stories ("from #12: …") count; questions do not. `next`: text of the first open one, without "Part 2: ", at most 120 signs |
| `parts` | `[{ text, done }]` | the lines "Part 2: …" among those steps (`partSteps` of `scripts/story/spec-parts.js`), without that front; at most 120 signs each |
| `open` | number | steps the merge waits for (`openLines` of `steps.js`), only in Merge. Left out for a pull request of only specs, judged by its changed files as the merge does (`workFile` of `scripts/story/facts.js`, the files from `prs.js`). Files not read: the open steps count |
| `lows` | number | reviewers' lows without an answer (`lowsOf` of `scripts/story/verdict-lows.js`, from facts already read), only in Merge, for a pull request of only specs too: the merge waits for them |
| `check` | `{ state, done, all, failed, part, at, from }` | table "Data" |
| `merging` | true: its merge is queued or running | the merge lock `<git folder>/trickster/merge` is live (its `pid` runs) and names the PR, or a file of it waits in `<git folder>/trickster/merge-queue/`; or it stands in a running train (`heldByTrain`). A queue without a live lock does not count: nobody takes it. Folder: `trustDir`, no git start |
| `testsAt` | time | newest `tests-written` fact, only in stage Tests |

A left-out field means "none". A row that arrives before its record (`from` is not the row's stage) stands in its own stage until the next read. Part 5 adds `views` beside `placed` and `plan.todo`; part 7 switches the page to it and removes both.

**Stage.** The base is the stage the store derives on each read (`stageOf` of `scripts/story/stages.js`, `displayOf` of `scripts/story/history.js`); the record never works it out a second way. One change there, one line at the top of `displayOf`: only the facts after the last merge of real work count, for the stage "merge" too, so a reopened story starts anew for every reader.

First match wins:

| A story that | Stands in |
|---|---|
| is on hold | the row below that fits when the same two functions run again without the hold; "finished" becomes Merge |
| is an idea | Idea |
| is finished | no column (a project's own stage after Merge keeps it) |
| has a draft PR | Building |
| has an open PR, by the store or GitHub's list | Merge; Look while the owner's look is asked |
| has the derived stage Tests, Building, Checks or Look | that one |
| is agreed, was read by the critic, has or had a spec-reviewer or ux-reviewer on it, or has the derived stage "doing" and a kind with a Spec stage | Spec |
| has the derived stage "doing" | Building |
| is anything else | To do |

**Cost.** The order is only the list's own now (`orderOf` reads no spec files any more): 0.3 ms for the 1,026 entries of this repository, read 23-12. So no worker thread and no git for the record.

| Worked out | Kept until | Costs a redraw |
|---|---|---|
| `place`, `group`, `steps`, `parts`, `track` | stories, facts, view or config change, or the To do ids that are not on hold change (part of the key: a hold ends on its day with no file written; `todoOrder` does it so today). Not `agents-active.json`: a sign of life leaves the order alone | nothing |
| `plan.shares`, `tracks[].waiting`, `.working` | nothing: counted from `views` and `needsList` on each redraw, outside the kept `planOf` | a count |
| `check`, `merging`, agents, `stage` by GitHub's list | the state changes; never with the order, whose key (`filesSignature`) has no checks and no PRs. The state's key (`signature` of `state-cache.js`) gets the merge queue, the lock and the branch heads, before its `if (config)`: the page's version (`versionIn`) calls it without a config. So a queued merge shows at once | at most 100 ms at 1,000 stories |
| branch heads | `branch-heads.js` (`board-agents-checks.md`, "Agents") reads them beside the page; a new head changes the key | no git start |

**Place** (the list's order, never changed here):

| Rule | Text |
|---|---|
| Who has one | a story in To do, not on hold and above the line (`isAbove`). No line: every story in To do that is not on hold |
| Nothing left above the line | no story has a place; those below stand in "Later": they are not started until the line moves |
| Order | `orderOf` of `scripts/story/next-list.js` |
| Words | "Next" for 1, then "2nd", "3rd"; "2nd in plan" where the group does not say it (Quick look). Without a line "2nd" alone |
| Same list | the Plan's Next shows exactly the stories with a place |

## Data the board does not have yet

| What | For |
|---|---|
| Failed lines of a GitHub part | open check |
| Time per check part, usual time of a run | parts, "3 of ~18 min" |
| Waiting since, per item | "1 day"; where it comes from: `board-lists.md`, "Contract" |
| Quiet since, model, last commits, usual time per role | Agents, Now |
| Codex job files | Codex card |
| Stories ready, checks passed today | quiet headers |
| Steps without questions, parts, one stage, a check a story | `board-cards.md`, "Data" |
| Which documents are new to the reader | "3 new": the opened ones are kept in the browser |
| Finished detours apart from Done | the two lists and their counts |

Sample values in the pictures: log lines, commit subjects, usual and quiet times, Codex files, "14:05", which stories have a check running.

## Test plan

`board-cards.md`, "Test plan" (journey board-one-record).

## Status

- 23-12: cut out of `board-cards.md` and `board-look.md`, which were over the size limit; nothing changed in it.
