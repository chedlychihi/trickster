<!-- template: spec -->
# Story model: where everything of today goes

Part of `story-model.md`. From reading `scripts/story`; something missing here is a mistake of the draft, not a decision.

## Spec values

Every section below, up to the Test plan. Stays = same meaning; becomes = kept in another form; goes = no replacement.

## Kinds

| Today | Tomorrow | Why |
|---|---|---|
| Main story (83 ever) | goes: its goal is a track, its result is a story | it is a story and a theme at once; that is why "is it done?" has no answer |
| Sub-story, part (295 with a parent) | becomes a checklist line, or a story of its own | one result, one PR |
| Step | becomes a checklist line; the unbuilt rest of a big result goes to the track's "still to do" | reports and questions no longer live among them |
| Idea, Inbox | stays, as **idea** | "Inbox" was a second name |
| Track | stays; stored on the story, not in a second file | today two files must agree, with repair code for when they do not |
| Batch | goes: the top of the list | the plan and the batch drift apart |
| Plan (goal, goal steps) | becomes the part above the line and its one sentence | the third order |
| Punch list (10) | goes | a find is fixed, an idea, or not reported (`story-model-rules.md`, "A small find") |
| Gaps run | goes | a gap is an idea, or a normal story when it has one result |
| Foreign entry (another clone's merged story) | stays, read only | see `story-model-start.md` |
| Kind of work (feature, fix, docs, chore) | stays | decides which statuses apply |

## Fields on an entry

| Today | Tomorrow | Why |
|---|---|---|
| `id`, `title`, `short`, `gist`, `details`, `kind`, `log`, `by`, `addedAt`, `updatedAt`, `touchedAt`, `doneAt`, `link`, `linkedAt`, `pictures`, `after`, `doneWhen`, `needs`, `route`, `archived`, `storyBranchRule` | stay | wanted, or evidence |
| `order` | stays, and is the only order; the line has a number in it too | one answer to "what is next" |
| `steps` | stays as the checklist: text, ticked, and where a line was moved to | the running agent is read from the job card, not stored |
| `hold` | stays, and must name its end: a story, a date, or "ask the user" | free text never ends |
| `nextStep`, `progress`, `stageLog` | go | computed |
| `resolution` | becomes the end: merged, answered, put into another, dropped | five kinds become four |
| `reopened`, `reopenedAt`, `reopenedPr` | stay | an end can be wrong |
| `from` | becomes "found while", on ideas | |
| `inbox`, `exit`, `expiresAt` | become one mark, "is an idea" | ideas do not end by date |
| `parent`, `level`, `mainState`, `mergedFrom`, `freed` | go; one text line keeps the old parent | no story inside a story |
| `tag` (88), `milestone` (32), `size` (7), `aim`, `gain` (0) | go; a tag is kept as text | hardly used |
| `feature`, `filedInBatch` | go | batch only |
| `note` (87) | becomes a log line | |
| `agent`, `session`, `merge`, `probe`, `factsSeen`, `factsDecided` | stay for now | not looked at closely |
| new: `track`; on ideas `files` | | |

On the list itself: `next` and `foreign` stay; `batch`, `lastBatch`, `trackPlacement` go; `line` and `tracks` (name, sentence, still to do) come. `plan.json` goes; its "needs you" notes move to the list.

## Commands

| Today | Tomorrow |
|---|---|
| `add`, `show`, `list`, `log`, `hold` (an end is required), `resume`, `restore`, `picture`, `fact`, `watch`, `clone`, `pr-name`, `card …`, `check`, `catch-up`, `spec-ready`, `estimate`, `retro`, `learn`, `lessons`, `handoff`, `look-shown`, `reopen`, `round`, `decision`, `orchestrate`, `answer`, `short` | stay |
| `set` | stays, with the fields that stay |
| `idea` | stays; `triage accept` becomes accept, `decline` becomes drop |
| `move --before` | stays; also "first" |
| `next-list`, `plan --path`, `plan <minutes>`, groups of `list` | become one `list`, with the line and each story's estimate; what fits in some minutes is no longer worked out |
| the rank that ship reads (`ship/story.js:56`) | becomes the place in the list |
| `batch set / add / remove / order / done / show / line / clear` | go; new: `line` (after which story, goal, until) |
| `status step …` (goal steps) | goes |
| `status`, `status need` | stay: the line, running, needs you |
| `track add / set / list / retire` | stay; new: add a "still to do" line, make a line a story |
| `track order / move / remove / loose / keep / decline` | go: a story's track is set on the story |
| `main add / rename / merge / retire`, `set --parent`, `spec-ready --split`, `upkeep` | go with the main stories |
| `step add`, `tick`, `untick` | stay as the checklist; `step-done` was a double |
| `resolve <kind>`, `drop`, `done` | become one `end` with three kinds; "merged" is not one of them |
| `merge` (two entries into one) | becomes "put X into Y": ends X, writes its wish as a line of Y |
| `triage pack / check / apply / undo / snooze`, `sweep`, `sweep apply` | go; the clean start uses `end` and `reopen` |
| `notes --for / --take`, `note`, `note-answered` | go with the punch lists; ideas on the same files are shown instead |
| `milestones`, `release-import`, `set --tag / --size / --aim / --gain / --milestone / --release` | go |
| `delete` | goes: an end with a reason instead |
| `check-tests`, `refact`, `of` | stay for now: not looked at closely |

## Gates

| Gate today | Tomorrow |
|---|---|
| Tests first; no spec, no build; critic before the yes | stay |
| Merge: green, review, security review, look | stay, untouched |
| Protected branches, `--no-verify`, secrets, pinned copy | stay, untouched |
| Files clash at the start | stays |
| Limit of stories in flight (work profile) | stays; the second limit per main story goes |
| "Not in the open batch" refuses a start | becomes "below the line": the main conversation moves it above first, and says so |
| At most 3 features in a plan (`planSize`) | goes: the line says how much |
| One story, one PR | stays; 11 PRs carry two or more stories today |
| Too big for the night; round cap | stay |
| A story needs "Done when" | stays (about one open entry in five has it) |
| Story check: parents, batch, placement rules | go with what they check |
| new | a merge waits for an unanswered find (from #1151) |
| new | a merge waits while a checklist line is open |
| new | the spec's yes is refused while a story on its `Grouped in:` line still stands alone |

## Settings

| Key | Tomorrow |
|---|---|
| `work.profiles.<name>.planSize`, `planOrder`, `prepareMinutes`, `triage` | go |
| `stories.caps.inFlightPerMain` | goes; `stories` of the work profile stays |
| `sweep.quickWins`, `sweep.perSection` | go |
| `findings.inboxDays` | goes |
| `tests.onFinding` | stays; the value `story` becomes `report` |
| `waitDays` | stays: when "ask the user" is asked again |
| `tracks` (which files belong to which track) | stays: proposes a new story's track |
| `planner.*` (files clash) | stays |

A key that goes is still accepted and does nothing; no config is edited for it.

## The 18 decisions of 05-12

| # | Decision | Now |
|---|---|---|
| 1 | Status is computed, never stored | holds; five functions that each do it become one |
| 2 | Done = merged PR; other ends have a name and a reason | changed: a real change on the main branch, or a document as the result; "answered" added; duplicate and moved are one: put into another |
| 3 | Safe breaks repair themselves, the rest is one line for the user | holds, with far fewer kinds of break |
| 4 | New entries wait until kind and home are set | changed: an idea needs neither; a story needs a kind |
| 5 | An idea during a batch is visible, joins only by hand | changed: "batch" is now "above the line" |
| 6 | A main story ends through its parts | no longer needed |
| 7 | Old "done" without a PR: search proof, ask the rest once | changed: 66 stay done, marked "no PR"; nobody is asked |
| 8 | All five parts before the first project moves | no longer needed: that wait was lifted |
| 9 | A main with no merged part stays open | no longer needed |
| 10 | A main stays open until each "Done when" line is met | no longer needed |
| 11 | Work outside the batch only after adding it | holds, for the line |
| 12 | A parent closed by its own PR stays closed | no longer needed |
| 13 | Typed links are a story of their own (#693) | no longer needed: only "waits for", "put into" and "found while" are left |
| 14 | At the update an open step that is real work becomes a "Done when" line | changed: it stays a checklist line |
| 15 | A "Done when" tied to a test is met by a green run | holds, may come later |
| 16 | Only the main conversation or a hook repairs | holds |
| 17 | The user's tap on Allow is the proof of a yes | holds; at night a prompt would stop the run, so none is asked then |
| 18 | Agents are careless, not hostile | holds |

Built since then: a log of every write (#696), computed status with old ones flagged (#1111). Both stay.

## The board (#965)

The board stays one story, one PR, with eight checklist lines. One record a story (`viewsOf` in `board-cards.md`) reads this model and adds nothing of its own.

| Record field | From this model | Change to #965's spec |
|---|---|---|
| `stage`, `hold` | the one status function and the hold mark | rows about parts of a main story go |
| `track` | the field on the story | "No track" stays |
| `place` | position among the To do stories above the line | not cut at six |
| `group` | `next` above the line, `later` below it, `hold` | `loose` and `punch` go |
| `steps` | the checklist | each line also gives its running agent |
| `parts` | goes | "Part of", "Parts opened", "a part under its story", "Group by: Bigger story" go; group by track instead |
| `check`, `merging`, `testsAt` | unchanged | none |
| Detours | stories moved above the line after it was set, from the log | "planned join" goes |
| Idea column | the ideas | "big ones too" goes |

The look accepted on 23-12 stays, and nothing new is drawn:

| Thing | Where it shows |
|---|---|
| The line | where Next ends, in the Plan and in the group "Next in the plan" of To do |
| Its count | the Plan's head, "34 of 43 stories done": counted since the line was set |
| Its goal | the Plan's title |
| A track's "still to do" | not on the board; `story track list` shows it |

Until #965 is built, today's board runs on the new data without a change to its pages: `story-list-line-data.md`, "Dashboard", file by file.

## Test plan

Covered by the journeys of the two specs; no test of its own.

## Status

- 23-12: third draft; from reading `scripts/story`, the skills and rules, and the log of #689.
