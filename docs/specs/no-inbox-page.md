<!-- template: spec v4 -->
# No separate Inbox page (#1021)

Goal: the dashboard has the Board and Checks. New ideas are sorted in chat.

## Root cause
| Cause | Where |
|---|---|
| a page was built for a step the owner does in chat | `dashboard-src/inbox/`, `scripts/dashboard/new/page.js` |

## Use cases
- The owner opens the dashboard → Spec value 1
- The owner opens an old Inbox bookmark → Spec value 2
- The owner writes a new idea on the Board → Spec value 3

## User journeys
First and daily:
- open the dashboard: the menu has Board and Checks, no Inbox, no "Old ideas" link. → test: no-inbox-page
Failure and recovery:
- `/inbox`, `/sweep` or `#inbox` opens the Board, never an error page. → test: no-inbox-page
Another person or machine:
- a clone on the older version keeps its page until it updates; no stored data changes. → test: no-inbox-page
Leaving and off:
- ideas filed while away stay in the Inbox list and are brought up in chat as today. → test: no-inbox-page

## Behaviour
| Rule | What |
|---|---|
| R1 | The menu, the Board and every page have no Inbox entry, count or link |
| R2 | `/inbox`, `/new/inbox`, `/sweep` and `#inbox` lead to the Board |
| R3 | The page's write route `/api/inbox/<id>/triage` is gone |
| R4 | The header's "new idea" button stays |
| R5 | The story list's Inbox stage and `trickster story triage` do not change |

## Spec values
1. No separate Inbox page: the Board only.
2. Old addresses still land somewhere useful.
3. Writing a new idea from the dashboard still works.

## Touches
`dashboard-src/inbox/` (only what the new-idea button needs stays), `main.jsx`, `router.jsx`, `shared/menu.js`, `shared/Frame.jsx`, `board/Columns.jsx`, `scripts/dashboard/new/page.js`, `routes.js`, `server.js`, `actions.js`, `rows.js` with `inbox-data.js`, the built assets, `docs/changes/1021-no-inbox-page.md`, the dashboard docs that name the page.

## Alternatives and non-goals
Not chosen by the owner: a count on the Board; an Ideas column. Not decided: the Checks page.

## Design probe
Uncovered: an owner who sorted ideas by clicking now does it in chat.
General form: fewer pages for every project.
Wins: less code and fewer screens to keep in step.
Cost: no list of new ideas on screen.
Changeability: the page is in git history if wanted back.

## Rollout
One PR; no migration, no stored data changes.

## Contract
`GET /inbox` redirects to `/`; `POST /api/inbox/<id>/triage` returns not found.

## Test plan
Journey no-inbox-page (`test/journeys/no-inbox-page.test.js`): a started server answers the addresses as R2 and R3, and the page has no Inbox link. The Inbox page's own tests (`new-inbox*.test.js`, `inbox-look.test.js`) are removed with it.

## Status
Draft, 20-12. Owner 20-12: no separate page, "Nothing, chat only", spec now.
