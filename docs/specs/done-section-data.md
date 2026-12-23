<!-- template: spec -->
# Done section: answers of the server, ends, old tests

Part of `done-section.md`, which holds the agreement, the parts and the tests.

## Spec values

Every section below, up to the Test plan.

## Contract

| New or changed | Shape |
|---|---|
| `doneHead` in `/api/state?since=<ms>` | `{ since, merged, total, open: { all, waits }, newest, rev }`; without `since` the last 24 hours. `newest`: the newest of kind New since then, else the newest. `rev` changes with the list or a recap line: the page reads again |
| `GET /api/done?since=<ms>` | `{ since, merged, closed, kinds: { new, better, fixed, none }, fixed (two `what`), rows, days, dayTotal, open: [{ id, title, short, stage, hold, waits }], report, main }` |
| `rows` | 20: New, Better, then without a line; `{ id, title, short, pr, prUrl, at, recap, pictures }`, `pictures` a count |
| `days` | 20, newest first: `{ day, merged, closed, what: [{ id, text }] }`; `day` is `2026-12-21`, or `none` |
| `report`, `main` | `{ dir, name, title, at }`; `{ state (red, green, unread), system, since, runs, passed, capped, url }`; absent: nothing to say |
| `GET /api/done?list=<results, fixed, merged, closed or days>` with `since` or `day`, `after=<id or day>` | the next 20: `{ rows, total }`; an unknown list or day: no rows |
| `/api/find` | kept, in the new order |
| `/api/reports/<dir>/<name>` | `dir` may be `wt-<worktree>`, night reports only |
| gone | `doneSince`, `numbers` in `/api/state`; `after=<doneAt>,<id>` |

## What opens and closes each thing

| Thing | Opens | Closes | Who notices when it does not |
|---|---|---|---|
| "New" on a story | its merge or end is written down | the next visit | you: the number stays |
| "Not described yet" | a merge without a line | `story recap <id>` | you, by the group; the next `/recap` names it |
| Not finished | a run on an open story | its merge or end; a next visit without a run | its card in the column; Needs you when it waits for you |
| Merged, not written down | GitHub says merged | the watcher writes it | `trickster story status` |
| Report "New" | a report is written | you open it, or the next visit | nobody: a night without a report shows no block |
| Main red | a failed run | the next passed run; "green again" leaves with the next visit | you, at each visit while it is red |

## Old tests

`test/dashboard/new-board-done.test.js` goes. Changed: `test/dashboard/light-board.test.js`, `test/dashboard/light-weight.test.js`, `test/story/light-read.test.js` (shape of `/api/done`), `test/dashboard/new-data-fields.test.js` (`numbers`), `test/dashboard/new-story-window.test.js`, `test/dashboard/new-titles.test.js`, `test/unit/dashboard-new-board.test.js` (range buttons), `test/dashboard/plan-panel-tiles.test.js` (Drift), `test/dashboard/status-reports.test.js` (sources), `test/helpers/light.js`, `test/helpers/new-board-sample.js`

## Test plan

Journeys done-section, done-went and done-days in `done-section.md`.

## Status

- 23-12: written with the test plan; nothing is built.
