<!-- template: spec v4 -->
# Board: columns scroll on their own, To do follows the Plan panel (#1115)

Goal: two faults of the new Board, seen by the owner on 20-12.

## Root cause
| Fault | Cause | Where |
|---|---|---|
| no column scroll | the new Board (#943) did not carry over #806: a column's cards scroll inside | `dashboard-src/board/cards.css` |
| To do and Plan differ | `Next in the plan` takes the running batch, else the planner's path; the panel lists the goal's steps | `scripts/dashboard/new/state.js` `todoOrder` |

## Use cases
- The owner reads a long To do column without moving the rest of the Board → Spec value 1
- The owner reads the plan, then looks for the same stories in To do → Spec value 2

## User journeys
First and daily:
- To do holds more cards than fit: it scrolls inside, its header stays, the other columns do not move. → test: board-scroll-plan
- The panel's open steps name #64 then #351: `Next in the plan` shows #64 then #351, numbered 1, 2. → test: board-scroll-plan
Failure and recovery:
- No open step names a story in To do: `Next in the plan` is the planner's path, as today. → test: board-scroll-plan
Another person or machine:
- A project with no plan goal sees the planner's path, as today. → test: board-scroll-plan
Leaving and off:
- A live change, `Show more` or a filter leaves the column's scroll where it was. → test: board-scroll-plan

## Behaviour
| Rule | What |
|---|---|
| R1 | Each column's card list (cards, group headings, `Show more`, New ideas) has a greatest height and scrolls inside (`overflow-y:auto`, `overscroll-behavior:contain`); the column header stays; the page still scrolls |
| R2 | The greatest height is the window's height less the Board's head, so a scrolled-to column fills the screen |
| R3 | `Next in the plan` holds the To do stories of the panel's open steps, in the panel's order: a story step by its story, a typed step by each `#<id>` in its text (a range `#a-#b` counts its two ends) |
| R4 | A story not in To do (done, building, hold) is left out; the places count what is shown |
| R5 | No open step gives a To do story: as today (running batch, else the planner's path) |

## Spec values
1. A long column never pushes the other columns out of reach.
2. The Board and the Plan panel name the same next stories in the same order.

## Touches
| What | Files |
|---|---|
| Scroll | `dashboard-src/board/cards.css`, `dashboard-src/board/Columns.jsx`, built `scripts/dashboard/assets/` |
| Order | `scripts/dashboard/new/state.js` |
| Tests | `test/journeys/board-scroll-plan.test.js` and its lane in `trickster.config.json` |
| Docs | `docs/changes/1115-board-scroll-plan.md`, `docs/specs/new-dashboard.md` value 5 |
| Old tests | those that expect the batch first in To do while a goal step is open |

## Alternatives and non-goals
Not done: a new column look; changing the Plan panel or the planner's ranking.

## Design probe
Test: more cards than fit, steps with and without stories, a filter, a phone-width window.
Uncovered: a typed step that names no number is not matched.
General form: any project's Board and plan.
Wins: one next list on the screen.
Cost: typed steps need `#<id>` to show in To do.
Changeability: the height is one CSS rule.

## Rollout
One PR; no settings change, no migration.

## Contract
`/api/state` keeps its shape: `plan.todo` entries `{ id, group }`.

## Test plan
Journey board-scroll-plan (`test/journeys/board-scroll-plan.test.js`): the served sheet's column rules; `plan.todo` with story steps, typed steps, no steps, a step's story outside To do.

## Critique

## Status
Draft, 20-12. Next: critic, Q&A.
