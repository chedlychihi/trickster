<!-- template: spec v4 -->
# No separate Inbox page: ideas are cards in To do (#1021)

Goal: the dashboard has the Board and Checks. New ideas show on the Board and are sorted in chat.

## Root cause
| Cause | Where |
|---|---|
| ideas live on their own page, so the Board does not show them | `dashboard-src/inbox/`, `dashboard-src/board/data.js` (`stage === "inbox"` skipped) |

## Use cases
- The owner looks at the Board and sees what is waiting, ideas included → Spec value 1
- The owner opens an old Inbox bookmark → Spec value 2
- The owner writes a new idea on the Board → Spec value 3

## User journeys
First and daily:
- open the Board: To do holds accepted stories not yet specced and, after them, new ideas marked "idea"; the menu has Board and Checks. → test: no-inbox-page
Failure and recovery:
- `/inbox`, `/new/inbox` or `/sweep` opens the Board, never an error page. → test: no-inbox-page
Another person or machine:
- a clone with an older page sees the same story list, nothing is rewritten. → test: no-inbox-page
Leaving and off:
- ideas filed while away are cards at return and are brought up in chat. → test: no-inbox-page

## Behaviour
| Rule | What |
|---|---|
| R1 | No Inbox page, menu entry, count or "Old ideas" link |
| R2 | A new idea (stage Inbox) is a card in To do, after the accepted stories under a "New ideas" head, marked "idea" at the top right of the card. Ideas have their own limit of 3 before "Show more". A snoozed idea is not shown until its date |
| R3 | An idea card opens the story window like any card; it has no accept or decline buttons, and its sentence says ideas are sorted in chat |
| R4 | To do's count includes the ideas; the filter counts and "Needs you" do not change |
| R5 | `/inbox` and `/new/inbox` stay readable and redirect to `/`; `/sweep` redirects to `/`; `/#inbox` loads the Board |
| R6 | The write route `/api/inbox/<id>/triage` is gone |
| R7 | The header's "new idea" button stays; its sentence says the idea appears in To do |
| R8 | The stage name, the story list and `trickster story triage` do not change; Checks looks the same |

## Spec values
1. The Board shows ideas and unspecced stories together, in To do.
2. Old addresses still land on the Board.
3. Writing a new idea from the dashboard still works.

## Parts
| Part | What |
|---|---|
| A | all of it, one PR |

Reuse: `Idea.jsx` and the Board's card and label; `held`, the frame, search and idea styles move to `shared/`.

## Touches
| Area | Files |
|---|---|
| Page | `dashboard-src/inbox/` (only `Idea.jsx` stays), `main.jsx`, `router.jsx`, `shared/`, `board/data.js`, `board/Columns.jsx`, `board/Card.jsx`, `story/Stage.jsx`, `story/Actions.jsx`, built assets |
| Server | `scripts/dashboard/new/page.js`, `routes.js`, `server.js`, `actions.js`, `rows.js`, `inbox-data.js` |
| Tests | `new-inbox*.test.js`, `inbox-look*.test.js` removed (the new-idea window test moves); `new-base`, `new-finish*`, `new-titles`, `new-actions`, `new-story-actions`, `dashboard-routes`, `dashboard-new-board`, `helpers/inbox-controls.js`, `shared/controls.json`; their rows in `trickster.config.json` |
| Docs | `docs/changes/1021-no-inbox-page.md`, `docs/rules/dashboard-look.md`, `docs/specs/inbox-look.md` marked replaced |

## Alternatives and non-goals
Not chosen by the owner: buttons on the card; chat only with nothing on the Board; an own Ideas column. Not decided: the Checks page.

## Design probe
Uncovered: many ideas can push To do long; it already shows five and "Show more".
General form: one Board for every stage, in any project.
Wins: one place to look, less code.
Cost: no sorting by clicking.
Changeability: the page is in git history if wanted back.

## Rollout
One PR; no migration.

## Contract
`GET /inbox` redirects to `/`; `POST /api/inbox/<id>/triage` returns not found.

## Test plan
Journey no-inbox-page (`test/journeys/no-inbox-page.test.js`): a started server answers R5 and R6, the menu has no Inbox, and the state puts a new idea in To do with its mark and leaves a snoozed one out.

## Critique
- 1 taken: shared parts move to `shared/`
- 2 taken: tests and config rows in Touches
- 3 taken: a target picture before the build
- 4 taken: R3, R7, R8
- 5 taken: R5
- 6 taken: journeys, docs, Parts, Reuse

## Status
Agreed 20-12: critic done, the owner confirmed the target picture. Built. tests first: 65c62980

## Targets
Targets: `docs/specs/pictures/no-inbox-page-1.png@661eedb` (owner confirmed 20-12)

| Region | Target |
|---|---|
| Menu | Board and Checks only, no Inbox entry or count |
| To do head | no "Old ideas" link; the count includes the ideas |
| Ideas group | after the accepted stories, under "New ideas", at most 3 before "Show more" |
| Idea card | dotted inbox glyph, number, "idea" chip top right, title, first sentence, kind icon and age; grey edge, no buttons |
| Rest | unchanged |
