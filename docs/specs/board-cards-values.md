<!-- template: spec -->
# Board: values of the accepted drawing (#965)

Sizes, type and colours for the builders of `board-cards.md`, `board-stages-rest.md` and `board-look.md`. The pages lie in `docs/specs/pictures/`, open without a server and hold no script. `board-cards.css` there holds every value; this file says what is what. If the two differ, `board-cards.css` and the picture are right. For a rule or a data source the specs win over this file.

| Page | Window | Shows |
| --- | --- | --- |
| board-cards-1.html | 1440 x 900 | Plan closed |
| board-cards-2.html | 1920 x 1080 | Plan closed |
| board-cards-3.html | 1920 x 2060 | Plan open above the columns |
| board-cards-4.html | 1440 x 900 | Scrolled to the columns |
| board-cards-5.html | 1440 x 900 | Example: a red check and a quiet agent in Checks |
| board-cards-parts.html | 900 wide | Every part in its states |

`board-cards.css` in order: the product's styles as they are, its tokens, the board sections, the stage columns and Quick look, the Plan's stage sign and step bar, and last a block for these drawings only (do not build that one). Class names starting with `k` are the drawing's own; rename them freely.

## Spec values

Every section below, up to the Test plan.

## Colours: one meaning each

| Colour | Token | Means |
| --- | --- | --- |
| Blue #5e9bf5 | `--blue` | Works now |
| Green #4cb782 | `--green` | Done, passed. On a card nobody works on: 72 % for steps, 42 % for a check |
| Red #eb5757 | `--red` | Failed |
| Yellow #f2c94c | `--amber` | Agent is quiet: edge, fill, time and the running step |
| Orange #f2994a | `--you` | Waits for the user |
| Violet #a78bfa | `--violet` | Reviewer's tile. Builder blue, Codex green |
| Accent #7b8cff | `--accent` | Focus, the Next chip (22 % fill, text #c3caff) |
| Grey | `--b-support` #a9aeb8, `--b-todo` | Second lines; titles that wait |

A round sign is a stage, on hold or done, never a step. Card fills: blue 9 %, red 10 %, `--yellow-soft`.

## The row and its columns

| Part | Size and spacing | Type | Reads |
| --- | --- | --- | --- |
| Stage column | 290 wide, 12 between, radius 10, line `--line2`; cards 8 from the edge, 8 between | | `stage` of the record (`board-cards.md`), on hold too |
| Idea column | 240 wide | | `stage: inbox` |
| Empty stage | 56 wide, 58 high | 12/16 | no record with the stage |
| Column height | As high as the window under head and stage line; scrolls inside; bar 6 wide | | |
| Column head | 56 high, text 23 from the left, sign 16 | Name 15/22 600, count 13 600, second line 12.5 | counts, agents, checks |
| Pieces under the head | 24 x 4, 4 between; over ten cards: shares | | one a card that moves: red, yellow, blue |
| Stage line | 40 high, eight equal stages, radius 10 | 12.5 | counts, agents, checks |
| Part of the row in view | Border #5a606c, white 5.5 % | | scroll position |
| Group line | 36 high (first 28) | Name 12.5 700 capitals, .09em | `group` of the record |

**Opens on:** the last stage that moves stands whole at the right. A story that waits for its merge counts as moving. Nothing moves: at the left. Measure the room without the page's scrollbar (6 px), else Merge is cut at 1440.

**Groups in To do:** Next in the plan, Not in a track, Later, Punch lists, On hold.

## Card, from top to bottom

272 wide in a stage column; edge left 3, radius 8, inside 14. Between card blocks 9.

| Part | Size | Type | Reads |
| --- | --- | --- | --- |
| Title, at most 2 lines | 18 a line; 22 free at the right when it needs you | 13/18 600; on hold 450 | `short`, else `title`; a part drops its story's name |
| Needs you | 14, corner, 11 from the top | | `status.needsList`; words on pointing |
| Number line | 20 high, 8 between | 12.5 450 | `id` |
| Track | Flag 13, 6 to the name; "No track" with a dashed flag | 12.5 | `track` of the record. Under its story only when it differs |
| Place in the plan | Chip 18 high, 7 inside, radius 5, right end | 11.5 500; Next 600 | `place` of the record. Not on a moving card, on hold, an idea |
| Steps on hold | Same place, "4 steps" | 12 | `steps.all` of the record |
| Part of … | Line of 20, underlined | 12.5 | `parent`; the number on pointing. Not when it hangs under the story |
| Facts | Line of 20, only with a fact | 12.5 | `link.pr` on a moving card; the risk word when `route.path` is `risky`; "Spec not agreed yet": `stage` and `agreed`; "Tests written 15 min ago": `testsAt` of the record |
| Picture | 124 high, full width inside, radius 6; name line 24 | 12/24 | `pictures`: newest, label, count |
| Agent | Row of 20, tile 20 (sign 12), 8 to the name | 13 600, time 12.5 | `agents`: `role`, `since`, `usual` |
| Check | Shield 16, bar 5, words under it | 12.5 | `check` and `merging` of the record |
| Reason on hold | Pause sign 16, at most 2 lines | 12.5/18 | `hold.reason`, or "Waits for #n" from `after` |
| Steps | List sign 16; bar 5, at most 10 pieces, 3 between; count at the right; name under it | count 12, name 12.5/18 | `steps` of the record: `done`, `all`, `next` |
| Parts | Row of 20 over a hairline; signs 13 | 12 | `parts` of the record; signs: records of the open rows with this `parent` |
| Part, open | Row of 26: stage sign 14, title, agent's tile, place | 12.5, place 12 | `stage`, `place`, `hold` of the part's record |

| Rule | |
| --- | --- |
| Order under the line | Agents, check, reason, steps, parts |
| Waits for the merge | No steps row, and none in the Plan's Now. Quick look has them: "0 of 2 done, both close with the merge" |
| All steps done | Bar and count, no name |
| On hold | No steps row until an agent works on it |
| Parts line | Only while a part is open. Up to three stages with their number, the furthest first; more: two and "+4" |
| Parts of a story in the same group | Hang under it: 14 in, 6 between, line 1.5. Opened, the story lists only the others and says "3 below" |
| Card edge and fill | Red over blue; all agents quiet: yellow; on hold: no fill |
| Pointer, focus | `--card-h`; outline 2 `--accent`. "Space" shows then in the number line |

## Idea column

| Group | Form |
| --- | --- |
| New today | Title 13 600, two lines; number and age |
| This week | Two lines, 12.5; days at the right |
| Older | One line, 12.5; days at the right |

Reads `addedAt`. A "[Word] " before the title is not shown.

## Quick look

| Part | Value |
| --- | --- |
| Size | 860 at 1440, at most 1240; without a picture 388. Radius 12, `--shadow-pop` |
| Head | 56; title 15; number, stage, track, "3rd in plan"; second line only with PR or risk |
| Right side | 312: Now, Steps, Parts, Ideas, Last event. A group with nothing is left out |
| Steps | Boxes 16, radius 3, rows of 26: green with a tick, blue with a dash, empty |
| Ideas | Own group with age; not counted as parts |
| Checks that passed | One sentence, no bar |
| Keys | Space opens and closes, left and right change the picture, up and down the card, Enter opens the story |

## Plan section, what changed

| Part | Now |
| --- | --- |
| Head | "34 of 43 stories done" (was: steps) |
| Now | Stage sign of the column, 18. "Checks, stage 4 of 6". Beside the number: list sign 13, bar 72 wide, "2 of 2 steps" |
| Next (was: Steps) | "6 stories", same order as To do. Next chip on the first. "part of #n", "after #n" only while #n is open |
| Tracks, opened | Stage sign of the column before each story |
| Needs you | Longest wait first, as in the closed row |

All else in the sections: `board-look.md`.

Data the product lacks: `board-cards.md`, "Data".

## Real and example

| Real, read 22-12 at 20:02 UTC | Not real |
| --- | --- |
| Titles, numbers, tracks, stages, counts, reasons, ideas, Ux-reviewer on #965 | Everything in board-cards-5.html on #1184 and #1178; board-cards-parts.html where it says "example"; PR 612 |
| #973 waits for its merge | The same read still listed two reviewers on #973. Left out, as decided: it cannot be reviewed and wait |
| | #1086 as third row under Now: a reading of the plan, not stored |

Not tested: clicks, keys, scrolling, a window under 1440.

## Test plan

Sizes, colours and places are not tested by code: pictures of the built board beside the targets show them. What the lists and lines do: `board-lists.md`.

## Status

- 23-12: written from the accepted target; agreement and state: `board-sections.md`.
