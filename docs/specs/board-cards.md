<!-- template: spec -->
# Board: the story card and Quick look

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
| Needs you with the Plan open (23-12) | stays a section, beside the Plan's own list |

## One record a story (coordinated views)

Its fields, "Stage", "Cost" and "Place": `board-record.md`.

## The card, top to bottom

Rows of `board-cards-values.md`, "Card", in its order. A part without data is not there and leaves no gap.

| Part | Rule | From |
|---|---|---|
| Title | at most two lines, whole in `title` | `short`, else `title` |
| Needs you | small "!" in the corner; what is asked in its `title` and for screen readers. Never the card's edge or fill | an entry of `status.needsList` that is no check and no drift |
| Number line | `#id`, flag and track, or a dashed flag and "No track"; at the end the place, on hold "4 steps" | row, `track`, `place`, `steps.all` |
| Facts | "PR 607 · security"; "Spec not agreed yet"; "Tests written 15 min ago". PR on a moving card or in Checks, Look, Merge | `link.pr`; `route.path`; in Spec without `agreed`; `testsAt` |
| Picture | the newest, its name, "1 of 8"; its place is kept while it loads; "Could not read the picture" | `pictures` |
| Agents | one row each: tile, role, "4 of ~9 min" or "quiet for 14 min"; Codex the same | `agents`, `codex` |
| Check | shield, bar, one line: "2 of 3 passed, now: <part>", "1 of 3 failed: <part>", "Passed" | `check` |
| Reason | pause sign, two lines: "Waits for #973: <title>" while a story in `after` is open, else the reason, else "On hold, no reason given". Its end where it is a day: "until 28 Dec", "ask again 29 Dec"; that day is never cut | `after`, `hold.reason`, `hold.until`, `hold.ask` |
| Steps | list sign, bar of at most 10 pieces, "0 of 2 steps", under it the next step; all done: bar and count only. Every step is a part and one is open: this row is left out | `steps` |
| Parts | "Parts 2 of 8 done", opens. Only while a part is open. Every step is a part: it carries the bar and the next part's name, so nothing is said twice | `parts` |

A round sign is a stage, on hold or done, never a step.

## States

| State | When | Edge and fill | What changes |
|---|---|---|---|
| Moving | an agent, a Codex job or a check works on it | blue | agents and check lead the lower part |
| Red | its newest check failed | red, over blue | also with an agent on it |
| Quiet | every agent on it is quiet | amber | time and running step amber, no blue left. One of two quiet: only its row is amber |
| Waits for the merge | Merge, check passed, nobody on it, not `merging`, no step `open`, no `lows` | none | last line "Passed, waits for your merge"; no steps row; same in the Plan's Now |
| Waits for its steps or lows | the same, but steps are `open` or `lows` stand: the merge refuses until each step is ticked, moved or dropped and each low answered | none | last line "Passed, 2 steps still open", "Passed, 1 low unanswered", both: "Passed, 2 steps still open, 1 low unanswered"; the steps (or Parts) row stays while a step is open; no "!" and no entry in Needs you; the head says "Nobody on it" |
| Red check | the newest check is red | | no merge that waits for the owner: Needs you, the page's count, the card's "!", the column's "Waits for you" and Now agree. A merge's "waits n days" counts from the approval of the branch head; not known: left out |
| Merge queued | `merging` | none | last line "Passed, merge is queued" (check not passed: its own line, then "Merge is queued"), never "waits for you": not on the card, in the column's head, in Now or Quick look. No "!" and no entry in Needs you |
| Merge, check not passed | runs, failed or not read | blue, red, none | the check's own line; not read: no check row. Never "passed" |
| Still | nobody on it | none | done pieces in dimmed green |
| On hold | `hold` | none, title quieter | reason, no steps row; last in its column |
| On hold, agent on it | both | blue | reason stays, the steps row comes back |
| Smallest | no data | none | title and number line |
| Idea | `stage: inbox` | a line, no card | `board-stages-rest.md`, "Idea column" |
| Parts opened | click or Enter on the Parts row | | one row a part: a ticked or an empty box and its name. Stays open over live updates, not over a reload |
| Everything at once | all of it | by the rules above | about 450 px high; drawn in `board-cards-parts.png` |

## Use

| Input | Does |
|---|---|
| Click, Enter | opens the story. The title's link covers the card; the Parts row lies above it |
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
| Steps | a box each, "0 of 2 done"; in Merge with some open: "the merge waits for both". Parts stand in their own group, not here |
| Parts, Ideas | every part with its box; ideas that came from this story (`from`) in their own group with age, never counted |
| Last event | newest entry of the story's log: whole text, who, when |
| Left out | a group with nothing |
| Read | `GET /api/state/story/<id>` when it opens (`checklist`: the record's steps without parts; `log`); the rest is there already. Grey blocks while it reads; failed: one line with "Try again" |

## Data

| What the target needs | Today | Cheapest way | Without it the card shows |
|---|---|---|---|
| Steps without questions, next step's name | `progress` counts every step (`rows.js`) | `steps` of the record; `progress` stays for finished stories only | no steps row |
| Parts | lines "Part 2: …" of the checklist; "parts n/m done" is a ready text | `parts` of the record; the page no longer reads the ready text | no Parts row |
| Steps and lows the merge waits for | only the merge asks (`openLines`, `openOf`) | `open` and `lows` of the record; `needsList` leaves such a story's merge row out | Needs you asks for a merge that is refused |
| Check a story | runs on this PC, by branch; "Checks passed" is written without looking | an open PR takes GitHub's, from the read each minute (`prs.js`); else this PC's newest run of the branch, only while it runs or when its `sha` is the branch head (`branch-heads.js`; not known yet: no check row). A stopped run or one of an older commit is no answer. `needsOf`'s merge line reads the same field | no check row; Needs you says "PR 607 waits to merge", without "passed" |
| Quiet agent | no last sign of life | `doingAt` and `quietMinutes` of `board-agents-checks.md` | the running time |
| Risk word | `route.why` holds a file or a reason | "security" for `route.path: risky`: that route is the one with a security reviewer; `route.why` in `title` | no word |
| Tests written | not in the list | `testsAt` from facts already read | no line |
| Spec not agreed | `agreed` only when it is | in Spec and not `agreed` is the "no"; no new data | |
| Where a picture's content starts | not known | none: 1000 px or wider is drawn twice the card's width from its top left corner, others at full width | |
| Last event | in the story's log, up to 2000 signs | read with the story | the group is left out |
| Small copies of pictures | full files, about 300 KB | none: loaded only near the view (`loading="lazy"`), kept by the browser | |

Reused: `orderOf`, `isAbove`, `displayOf`, `stageOf`, `noTick`, `openLines`, `workFile`, `lowsOf`, `partSteps`, `trustDir` for the record; `source` of `dashboard-src/story/Pictures.jsx` and the story read of `scripts/dashboard/story-data.js` for Quick look.

## Rejected

| Rejected | Why |
|---|---|
| A column Agreed, a column On hold | owner: agreed lasts minutes; on hold stays where it is |
| Orange card for needs-you | owner: what moves leads, needs-you is small |

## Left out of the card

Kind, tag and version, description, branch, dates of change, names of steps on hold, the text of a question. They stand in the story's window.

## Limits

| Not drawn | Rule here |
|---|---|
| Clicks, keys, scrolling | the table "Use" |
| A merge that waits for a missing review | not shown: the card says "Passed, waits for your merge" and the merge names the review |
| The story window's own names ("Review, step 4 of 6") | stay until #1186; it reads the record then |

## Test plan

A "never" case (nothing shown, no row, no word) stands in the same test as its positive twin, so an empty page cannot pass it.

| Journey | Cases |
|---|---|
| board-one-record | each row of the stage table; on hold with a merged PR: Merge; reopened: old facts do not count; a draft: Building; a question, a report, a moved and a dropped line are no steps; a "Part 2:" line is a step and a part; places follow `orderOf`: with a line only above it, none left above: no places, without a line all; the drawn Plan and card of one story say the same stage, steps, parts, place and track |
| board-one-record, cost | 1,000 stories: after a sign of life, a new check and a changed story `viewsOf` starts git 0 times, and `orderOf` runs 0, 0 and 1 times. Counts, never seconds. A hold whose day comes with no file written gets its place |
| board-one-record, merge and check | PR in the queue, in the lock, in a running train: "merge is queued" on card, head, Now and no entry in Needs you; a dead lock, and a queue without a live one, do not count. Open steps in Merge: "2 steps still open", no entry in Needs you; a docs story with no facts, one open step and a changed guide is not in Needs you, the same with only its own spec changed is; files not read: the open step counts. One low unanswered: "1 low unanswered", no "!", no entry in Needs you; answered: it waits for the owner. A reopened story in Merge ignores the look asked before its last merge. A PC run at the branch head shows, a stopped one and one of an older commit do not |
| board-cards | each state of the card; red wins over blue, one of two agents quiet stays blue; "passed" only from a passed check; nothing drawn without data; reasons in their order, with the day; only parts: one row with the bar; parts open and stay open over a live update; keys; markup stays text |
| board-quick-look | Space on focus and pointer, never in a field or on a button; the focus returns; arrows; a failed read |

## Status

- 23-12, last: the critic's findings 1, 2, 6 and 8 (`board-sections.md`, "Critique").
- 23-12, later: the record on today's story model: parts are lines of the checklist, places end at the line, a merge waits for open steps; no worker thread.
- 23-12: written from the accepted target; agreement and state: `board-sections.md`.
