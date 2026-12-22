<!-- template: spec -->
# Board: the story card and Quick look (#965)

Part of `board-sections.md`, which holds the agreement, the parts and the files. Accepted by the owner on 23-12 ("ok for screens").
Pictures and pages: `docs/specs/pictures/board-cards-1` to `-5` and `board-cards-parts` (.png, .html). Sizes, type and colours: `board-cards-values.md` and `docs/specs/pictures/board-cards.css`, never by eye. The columns around the cards: `board-stages-rest.md`.

## Spec values

Every section below, up to the Test plan.

## What the owner said (22 and 23-12)

| Question | Answer |
|---|---|
| What is the kanban for | my main view of the work; I look at it to see the work moving |
| What leads on a card | what moves; needs-you is a small sign |
| On hold | stays in its stage, with its reason |
| Idea | a small unsorted thought, before To do |
| To do, Spec | To do: accepted, no spec yet. Spec: being specced or agreed. No Agreed column |
| Quick look (Space) | only extra; nothing is found there alone that the work needs |
| Risk | one word, only where there is one; no icons |
| Wanted on the card | track, place in the plan, steps, parts |
| Done | later, its own story |
| Plan and kanban | two views of the same information: same track, place, steps, parts and stage name |

## One record a story (coordinated views)

`viewsOf(state)` in new `scripts/dashboard/story-view.js` gives each open story one record. `/api/state` sends them as `views: { [id]: record }`. Cards, Quick look, the Plan's Now, Next and opened tracks, and the stage line read this record and count nothing themselves; `/api/plan` rows name the story by id only.

| Field | Is | Made from |
|---|---|---|
| `from`, `stage` | the row's own stage; the column | table "Stage" |
| `hold` | true | stage `hold` |
| `track` | `{ id, name }` | the active track with the story, else with its parent |
| `place` | 1, 2, 3 … | table "Place" |
| `group` | `next`, `loose`, `later`, `punch`, `hold` (To do only) | `board-stages-rest.md`, "Groups in To do" |
| `steps` | `{ done, all, next }` | `item.steps` of type `task` that keep a tick (`stepCount` of `scripts/story/steps.js`); questions are no steps. `next`: text of the first open one, without "Part A: ", at most 120 signs |
| `parts` | `{ done, all }` | stories with this `parent` that pass `part` of `mains.js` (no idea, none dropped). Steps called "Part A" are steps, never parts |
| `check` | `{ state, done, all, part, at, from }` | table "Data" |
| `testsAt` | time | newest `tests-written` fact, only in stage Tests |

A left-out field means "none". A row that arrives before its record (`from` is not the row's stage) stands in its own stage until the next read, as `placed` does today. `placed` and `plan.todo` go. Kept per state like the plan data: no git start, no file read on a redraw. `trickster story status` in the terminal is unchanged.

**Stage**, first match wins, for a story on hold as if it were not:

| A story that | Stands in |
|---|---|
| is an idea, not asleep | Idea |
| is finished | no column (a project's own stage after Merge keeps it) |
| has an open PR | Merge; Look while the owner's look is asked |
| has tests or a build | Tests, Building, Checks or Look, by its newest fact, as today (`displayOf`) |
| is agreed, was read by the critic, has or had a spec-reviewer or ux-reviewer on it, or has work on its branch and a kind with a Spec stage | Spec |
| has work on its branch | Building |
| is anything else | To do |

**Place** (the plan's order, never changed here):

| Rule | Text |
|---|---|
| Who has one | a story of the plan, or a part of one, in To do and not on hold; without a plan: the steps trickster works out |
| Order | `orderOf` of `scripts/story/next-list.js`: a part right after its story |
| Words | "Next" for 1, then "2nd", "3rd"; "2nd in plan" where the group does not say it (part rows, Quick look) |
| Same list | the Plan's Next shows exactly the stories with a place |

## The card, top to bottom

Rows of `board-cards-values.md`, "Card", in its order. A part without data is not there and leaves no gap.

| Part | Rule | From |
|---|---|---|
| Title | at most two lines, whole in `title`. A part drops its story's name at the front | `short`, else `title` |
| Needs you | small "!" in the corner; what is asked in its `title` and for screen readers. Never the card's edge or fill | an entry of `status.needsList` that is no check and no drift |
| Number line | `#id`, flag and track, or a dashed flag and "No track"; at the end the place, on hold "4 steps" | row, `track`, `place`, `steps.all` |
| Part of | "Part of <story>", a link; its number in `title`. Not when it hangs under that story | `parent` |
| Facts | "PR 607 · security"; "Spec not agreed yet"; "Tests written 15 min ago". PR on a moving card or in Checks, Look, Merge | `link.pr`; `route.path`; in Spec without `agreed`; `testsAt` |
| Picture | the newest, its name, "1 of 8"; its place is kept while it loads; "Could not read the picture" | `pictures` |
| Agents | one row each: tile, role, "4 of ~9 min" or "quiet for 14 min"; Codex the same | `agents`, `codex` |
| Check | shield, bar, one line: "2 of 3 passed, now: <part>", "1 of 3 failed: <part>", "Passed" | `check` |
| Reason | pause sign, two lines: "Waits for #973: <title>" while a story in `after` is open, else the reason, else "On hold, no reason given" | `after`, `hold.reason` |
| Steps | list sign, bar of at most 10 pieces, "0 of 2 steps", under it the next step; all done: bar and count only | `steps` |
| Parts | "Parts 2 of 8 done" and the stage signs of the open ones with their number, furthest first, at most three stages, else two and "+4". Only while a part is open | `parts`; open rows with this `parent` |

A round sign is a stage, on hold or done, never a step.

## States

| State | When | Edge and fill | What changes |
|---|---|---|---|
| Moving | an agent, a Codex job or a check works on it | blue | agents and check lead the lower part |
| Red | its newest check failed | red, over blue | also with an agent on it |
| Quiet | every agent on it is quiet | amber | time and running step amber, no blue left. One of two quiet: only its row is amber |
| Waits for the merge | Merge, check passed, nobody on it | none | last line "Passed, waits for your merge"; no steps row (they close with the merge); same in the Plan's Now |
| Merge, check not passed | runs, failed or not read | blue, red, none | the check's own line; not read: no check row. Never "passed" |
| Still | nobody on it | none | done pieces in dimmed green |
| On hold | `hold` | none, title quieter | reason, no steps row; last in its column |
| On hold, agent on it | both | blue | reason stays, the steps row comes back |
| Smallest | no data | none | title and number line |
| Idea | `stage: inbox` | a line, no card | `board-stages-rest.md`, "Idea column" |
| Part under its story | same column and group | hangs under it, joined by a line | track only where it differs, no "Part of" |
| Parts opened | click or Enter on the Parts row | | one row a part that does not hang below: stage sign, title, agent, where it stands ("Later", "On hold", "6th in plan", a stage); "3 below" says the rest. Stays open over live updates, not over a reload |
| Everything at once | all of it | by the rules above | about 450 px high; drawn in `board-cards-parts.png` |

## Use

| Input | Does |
|---|---|
| Click, Enter | opens the story. The title's link covers the card; the Parts row, part rows and "Part of" lie above it |
| Tab | card, then its own controls; the next card after them. A focus ring on the card |
| Pointer or focus | lighter card; "Space" shows in the number line in the place's stead |
| Space | opens Quick look of the focused card, else of the one under the pointer. In a field or on a button Space stays what it is; without a card the page scrolls |
| Live update | only the changed card is drawn again. A new order waits while the pointer or the focus is in the column |

## Quick look

A preview beside the card, read only (a dialog named by the title; the board behind it stays usable).

| Item | Rule |
|---|---|
| Opens | 12 px beside the card on the side with more room; no room: at the window's edge. A card half out of view slides in first |
| Closes | Space, Escape, Close, a click outside; the focus goes back to the card |
| Keys | left and right: pictures; up and down: the next card of the column; Enter: the story |
| Head | title, number, stage, track, "3rd in plan"; second line only with a PR or a risk |
| Picture | newest first, name, "1 of 8", "Full size" (Escape goes back). None: the narrow form |
| Now | who works, what waits for the owner in full, the check. All passed: one sentence, no bar |
| Steps | a box each, "0 of 2 done"; waiting for the merge: "both close with the merge" |
| Parts, Ideas | open parts with where they stand; ideas under the story in their own group with age, never counted as parts |
| Last event | newest entry of the story's log: whole text, who, when |
| Left out | a group with nothing |
| Read | `GET /api/state/story/<id>` when it opens (steps, log); the rest is there already. Grey blocks while it reads; failed: one line with "Try again" |

## Data

| What the target needs | Today | Cheapest way | Without it the card shows |
|---|---|---|---|
| Steps without questions, next step's name | `progress` counts every step (`rows.js`) | `steps` of the record; `progress` stays for finished stories only | no steps row |
| One part count | the track list and the story's list count differently (31 of 33, 40 of 43) | `parts` of the record, one filter; the Plan's "parts n/m merged" text is no longer read by the page | no Parts row |
| Check a story | runs on this PC, by branch; "Checks passed" is written without looking | the newest answer: an open PR takes GitHub's, from the read each minute (`prs.js`); else this PC's newest run of the branch. `needsOf`'s merge line reads the same field | no check row; Needs you says "PR 607 waits to merge", without "passed" |
| Quiet agent | no last sign of life | `doingAt` and `quietMinutes` of `board-agents-checks.md` | the running time |
| Risk word | `route.why` holds a file or a reason | "security" for `route.path: risky`: that route is the one with a security reviewer; `route.why` in `title` | no word |
| Tests written | not in the list | `testsAt` from facts already read | no line |
| Spec not agreed | `agreed` only when it is | in Spec and not `agreed` is the "no"; no new data | |
| Where a picture's content starts | not known | none: 1000 px or wider is drawn twice the card's width from its top left corner, others at full width | |
| Last event | in the story's log, up to 2000 signs | read with the story | the group is left out |
| Small copies of pictures | full files, about 300 KB | none: loaded only near the view (`loading="lazy"`), kept by the browser | |

Reused: `orderOf`, `displayOf`, `stageOf`, `stepCount`, `part`, `isPunch` for the record; `source` of `dashboard-src/story/Pictures.jsx` and the story read of `scripts/dashboard/story-data.js` for Quick look.

## Rejected

| Rejected | Why |
|---|---|
| Columns and Plan each work out steps, parts and stage | that is today's fault: two answers about one story |
| A column Agreed, a column On hold | owner: agreed lasts minutes; on hold stays where it is |
| Orange card for needs-you | owner: what moves leads, needs-you is small |

## Left out of the card

They do not change what the owner does next: kind, tag and version, description, branch, dates of change, names of steps on hold, the text of a question, the date to ask again. They stand in the story's window; steps and question also in Quick look.

## Limits

| Not drawn | Rule here |
|---|---|
| Clicks, keys, scrolling | the table "Use" |
| The story window's own names ("Review, step 4 of 6") | stay until #1186; it reads the record then |

## Test plan

| Journey | Cases |
|---|---|
| board-one-record | each row of the stage table, on hold too; a question is no step, an idea no part, "Part A" no part; places follow `orderOf` with a part after its story; the drawn Plan and the drawn card of one story show the same stage, steps, parts, place and track |
| board-cards | each state of the card; red wins over blue, one of two agents quiet stays blue; "passed" only from a passed check; nothing drawn without data; reasons in their order; parts open and stay open over a live update; keys; markup stays text |
| board-quick-look | Space on focus and pointer, never in a field or on a button; the focus returns; arrows; a failed read |

## Status

- 23-12: written from the accepted target; agreement and state: `board-sections.md`.
