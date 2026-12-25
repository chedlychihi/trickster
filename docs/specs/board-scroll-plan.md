<!-- template: spec v4 -->
# Board: columns scroll on their own, To do follows the Plan panel (#1115)

Replaced in part (#965): the new board replaced "Show more" and pictures 1 and 2; see `docs/specs/board-sections.md`.

Goal: two faults of the new Board, seen by the owner on 20-12.

## Root cause
| Fault | Cause | Where |
|---|---|---|
| no column scroll | the new Board (#943) did not carry over #806: a column's cards scroll inside | `dashboard-src/board/cards.css` |
| To do and Plan differ | `Next in the plan` takes the running batch, else the planner's path; the panel lists goal steps and track stories | `scripts/dashboard/new/state.js` `todoOrder` |

Targets: `docs/specs/pictures/board-scroll-plan-1.png@0f7c37f`, `-2.png@58f5e2b` (owner confirmed)

Compare list: the To do list scrolls inside its column; every full column does the same with its own scrollbar; the header stays above the list; a short column and a rail do not move; cards are not squeezed.

## Order of work
| Step | What | Waits for |
|---|---|---|
| 1 | column scroll (R1, R2) | the confirmed target |
| 2 | To do order (R3, R4) | #1117 (`trickster story next-list`) |

Reuse: step 2 reads the one next list of #1117; no second computation.

## Use cases
- The owner reads a long To do column without moving the rest of the Board → Spec value 1
- The owner reads the plan, then looks for the same stories in To do → Spec value 2

## User journeys
First and daily:
- To do holds more cards than fit: it scrolls inside, its header stays, the other columns do not move. → test: board-scroll-plan
- The next list names #64 then #351: `Next in the plan` shows #64 then #351, numbered 1, 2. → test: board-scroll-plan
Failure and recovery:
- The next list names no story in To do: `Next in the plan` is not drawn; tracks and Other follow. → test: board-scroll-plan
Another person or machine:
- A project with no plan goal sees its own next list (blockers and track stories). → test: board-scroll-plan
Leaving and off:
- A live change or `Show more` leaves the column's scroll where it was. → test: board-scroll-plan

## Behaviour
| Rule | What |
|---|---|
| R1 | Each column's card list (cards, group headings, `Show more`, New ideas) sits in one wrapper that scrolls inside (`overflow-y:auto`); cards keep their height; the column header stays; the page still scrolls, also with the wheel over a column at its end |
| R2 | The list's greatest height is `calc(100vh - 140px)`; this replaces #806's five-card height |
| R3 | `Next in the plan` holds the first 6 To do stories of the next list (#1117), in its order; a main story stands for itself and its To do parts; tracks and Other follow as today |
| R4 | A story not in To do is left out; the places count To do stories, not the filtered ones |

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
| Old tests (step 2) | `test/unit/dashboard-new-todo.test.js:19,31,41`, `test/journeys/new-board-view.test.js:151-190` |

## Alternatives and non-goals
Not done: a new column look; changing the planner's ranking; phones (`new-dashboard.md` excludes them).

## Design probe
Test: more cards than fit, a filter, a short window.
Uncovered: a filter may move a column's scroll (a column with no match becomes a rail).
General form: any project's Board and plan.
Wins: one next list on the screen.
Cost: the order half waits for #1117.
Changeability: the height is one CSS rule.

## Rollout
One PR for step 1, one for step 2; no settings change, no migration.

## Contract
`/api/state` keeps its shape: `plan.todo` entries `{ id, group }`.

## Test plan
Journey board-scroll-plan (`test/journeys/board-scroll-plan.test.js`), cases 1-4:

1. Board markup: every column has one card-list wrapper holding cards, headings, `Show more` and New ideas.
2. Screenshot and measure: more cards than fit, the list scrolls, the header stays, the page scrolls past the column's end.
3. A live change and `Show more` keep the list's scroll.
4. Step 2: `plan.todo` for a next list with stories in and outside To do, a main with parts, and an empty list.

## Critique
| # | Finding | Result |
|---|---|---|
| 1 | open panel steps include every track story | taken: first 6 (R3); value 5 of `new-dashboard.md` changes, owner question |
| 2 | typed steps and `#a-#b` ranges | taken by R3: the next list of #1117 parses steps once |
| 3 | main story with parts | taken: R3 |
| 4 | old tests and owner value not named | taken: Touches, Reuse |
| 5 | no target; CSS test | taken: target before build; test plan 2 is a screenshot |
| 6 | `overscroll-behavior:contain` blocks the page | taken: dropped |
| 7 | height and markup not given | taken: R1, R2 |
| 8 | filter scroll claim unsupported | taken: claim dropped |

## Status
Step 1 implemented, 20-12; journey tests pass, picture comparison pending (Chrome cannot start in the sandbox). Step 2 waits for #1117.
Step 1 tests first: the commit "Tests first: board columns scroll (failing)".
