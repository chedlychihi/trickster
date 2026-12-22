<!-- template: spec -->
# Board: the stage columns (#965)

Part of `board-sections.md`, which holds the agreement, the parts and the files. The cards in the columns: `board-cards.md`.
Pictures and pages: `docs/specs/pictures/board-cards-1` to `-5`, `board-cards-parts` (.png, .html). Sizes and colours: `board-cards-values.md`, "The row and its columns".

Replaces the text of 21-12. Kept from it: fixed widths, sideways scroll, 20 cards and then more on scroll, live updates never move what is read, slim empty stages, a project's own columns and limits. Overtaken: 300 px columns, ideas under To do, one heading a track, the "Show more" button, the hold list below the columns, the stop at 800 cards.

## Spec values

Every section below, up to the Test plan.

## Order on the page

Sections, stage line with View at its right, columns, Done as today.

| Column | Holds |
|---|---|
| Idea | every idea that is not asleep, big ones too |
| To do | accepted, no spec yet |
| Spec | being specced, or agreed |
| Tests, Building, Checks, Look, Merge | by the record's stage |
| A project's own stages | at their place, with their limit |

A story on hold stands in its stage. No Agreed column, no list "On hold". Which story stands where: `board-cards.md`, "Stage"; the page never decides it.

## Stage line (overview and detail)

One line with all stages in equal widths; it stays under the page's head while the columns scroll.

| Part | Rule |
|---|---|
| A stage | sign, name, count; fainter with nothing in it |
| Moves there | one piece a moving card (red, amber, blue) and at the right how many: red first, else quiet, else at work |
| Part in view | a frame over the whole stages that are in view; dragging it moves the row |
| Click, Enter on a stage | the row moves until that column stands whole |
| Opens on | the last stage that moves stands whole at the right edge; a story that waits for its merge, queued or not, counts as moving. Nothing moves: at the left. Once, when the page opens; after that only the owner moves it |
| Names | `nav` "Stages"; each stage is a button named "Checks, 3 stories, 1 red" |

## A column

| Item | Rule |
|---|---|
| Width | fixed (`--k-col`, Idea `--k-col-idea`); the row scrolls sideways, the page does not; a fade at a cut edge |
| Height | as high as its cards, at most the window under head and stage line; then its cards scroll inside. At a list's end the page scrolls on |
| Head | sign, name, count ("3 of 5" with a limit), second line; stays while the cards scroll; no control |
| Line under the head | one piece a moving card, over ten cards shares; a hairline while nothing moves |
| Empty | a slim column with sign and name at its place, each for itself. While an answer of the owner is on its way a column stays, with "Nothing here now" (as today) |
| Order | To do: the groups below. Others: red, quiet, at work, still, on hold; within each the plan's order |
| Parts | directly under their story when both stand in the same column and group |

Second line of the head:

| Column | Text |
|---|---|
| Idea | "4 new, 26 over a week old" |
| To do | "6 next in the plan, 6 on hold" |
| Spec | "4 agreed, all on hold"; with work: as below |
| Others | "1 red, 1 quiet, 1 at work"; "Waits for you", all with a queued merge: "Merge is queued"; "Nobody on it"; "All on hold" |

## Groups in To do

One line with name and count; the group's name stays under the head while its cards pass. A group with nothing is left out; one group alone has no line.

| Group | `group` | Holds |
|---|---|---|
| Next in the plan; without a plan "Next" | `next` | places 1 to 6 |
| Not in a track | `loose` | in no active track, without a place |
| Later | `later` | everything else; places from 7 first, then track by track |
| Punch lists | `punch` | `isPunch` of `scripts/story/list-notes.js` |
| On hold | `hold` | on hold, whatever else is true |

First match in the order `hold`, `next`, `punch`, `loose`, `later`. This replaces the track headings of `tracks-tidy.md`: the track stands on every card.

## Idea column

| Group | Added | Form |
|---|---|---|
| New today | today | two lines, bold; number and age under it |
| This week | in the last 7 days | two short lines, days at the right |
| Older | before | one line, days at the right |

Newest first (`addedAt`). A "[Word] " at the front is not shown. Click opens the idea, Space Quick look with its whole text. No colours, no track.

## 20 at a time

| Rule | Text |
|---|---|
| First draw | 20 cards, a part under its story counts as one; group lines do not count; ideas 20 lines |
| More | near the list's end the next 20, from data the page has: no request, no loading line |
| Footer | the board's one footer (`ListFoot`): "29 more" is what lies below the view; a click scrolls on by one view and draws; at the end "Back to top" |
| Kept over a live update | the scroll place of row and column, how many are drawn, opened parts. A shorter list draws what is left |
| Starts again at 20 | when the filter changes |

## View menu

Filter and "Group by: Bigger story" work as today; the chips of an active choice stand left of View. Grouped by bigger story every column has the group lines above, a group folds, and all its cards are drawn. The legend of edge colours goes: a card says its state in words. With a filter the counts and the stage line follow the filter; the empty answer stays ("No story matches …", "Show every story").

## Limits

| Not drawn | Rule here |
|---|---|
| A window under 1440 | same columns, more sideways scroll |
| Extension columns, limits, chips beside View | the rules above, in the look of the others |
| Counts in the pictures | samples of 22-12: a story on hold with a spec draft stood in To do there; by the rule it stands in Spec |

## Test plan

| Journey | Cases |
|---|---|
| board-columns | 45 cards: 20, 40, 45 on scroll, no request; a shrink and a filter; the opening place with and without movement; the groups of To do, a punch list on hold; no plan: places over all of To do; idea groups by day; a project's own stage with a limit; no order change under the pointer |

## Status

- 23-12: written from the accepted target; agreement and state: `board-sections.md`.
