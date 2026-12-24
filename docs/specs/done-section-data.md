<!-- template: spec -->
# Done section: answers of the server, ends, main's words, tests

Part of `done-section.md`, which holds the agreement, the parts and the tests.

## Spec values

Every section below, up to the Test plan.

## Contract

| New or changed | Shape |
|---|---|
| `doneHead` in `/api/state?since=<ms>` | `{ since, merged, total, open: { all, waits }, newest, rev }`; without `since` the last 24 hours. `newest`: the newest of kind New since then, else the newest. `rev` changes with the list, a recap line, the `open` list, the newest report (`dir`, `name`, `at`) and main's answer: an open section reads again, without a merge too, at most a minute after the answer or the report is there |
| `GET /api/done?since=<ms>` | `{ since, merged, closed, kinds: { new, better, fixed, none }, fixed (two `what`), rows, days, dayTotal, open: [{ id, title, short, stage, hold, waits }], report, main }` |
| `rows` | 20: New, Better, then without a line; `{ id, title, short, pr, prUrl, at, recap, pictures }`, `pictures` a count |
| `days` | 20, newest first: `{ day, merged, closed, what: [{ id, text }] }`; `day` is `2026-12-21`, or `none` |
| `report`, `main` | `{ dir, name, title, at }`; `{ state (red, green, unread), system, since, runs, passed, capped, url }`; absent: nothing to say |
| `GET /api/done?list=<results, fixed, merged, closed or days>` with `since` or `day`, `after=<id or day>` | the next 20: `{ rows, total }`; an unknown list or day: no rows |
| `/api/find` | kept, in the new order |
| `/api/reports/<dir>/<name>` | `dir` may be `wt-<worktree>`, night reports only. These folders are sources of `listReports`, which `signature` of `scripts/dashboard/state-cache.js` follows: a new report counts as a change, and that file stays as it is |
| gone | `doneSince`, `numbers` in `/api/state`; `after=<doneAt>,<id>` |

## What opens and closes each thing

| Thing | Opens | Closes | Who notices when it does not |
|---|---|---|---|
| "New" on a story | its merge or end is written down | the next visit | you: the number stays |
| "Not described yet" | a merge without a line | `story recap <id>` | you, by the group; the next `/recap` names it |
| Not finished | one of the facts under "Worked on", or a job that runs now | its merge or end; a next visit without either | its card in the column; Needs you when it waits for you |
| Merged, not written down | GitHub says merged | the watcher writes it | `trickster story status` |
| Report "New" | a report is written | you open it, or the next visit | nobody: a night without a report shows no block |
| Main red | a failed run | the next passed run; "green again" leaves with the next visit | you, at each visit while it is red |

## Worked on

One of these facts since you last looked: `agent-started`, `agent-resumed`, `agent-stopped`, `codex-started`, `codex-done`, `codex-red`; or an agent or Codex job that runs now. The log of ended runs is not read.

## Main's words

Finished runs of `branches.base`; runs of event `pull_request` are left out, cancelled and skipped ones say nothing. Red: a workflow's newest finished run failed. Counted: the runs of the red workflow since its last pass.

| Case | Words |
|---|---|
| red, no pass since you last looked | "Main is red on Windows", "14 runs, none passed" |
| red, a pass inside the time | "red since 18:21, 4 runs" |
| red, no run since you last looked | the same words, with its real start |
| two workflows red | the one with the newest failure |
| green, red at some time since you last looked | "Main is green", "again since 16:11": the first pass after it |
| never red since you last looked | no block |
| the last pass is older than the newest 50 runs, which is all that is read | "the last 50 runs, none passed" |
| GitHub not read; no GitHub | "Main not read"; no block |

## Test cases

An "is not there" case stands in one test with a case that must show: with no section at all it fails.

| Journey | Cases |
|---|---|
| done-section 1 | a story of each row of value 1, one merged on GitHub and not written down (time: its `mergedAt`), a fact without `data.at` (its own time): there once. In the same test: one reopened, one in a project's stage after Merge: not there; none in Drift, which still shows another gap |
| done-section 2 | 13 merged and 1 started: the closed head's words and pieces; 25: shares; nothing new: "None since"; nothing new and 1 unfinished, also on a first visit: "None since" with its piece and words; no story ever: does not open |
| done-section 3 | lines of all kinds, some, none: the groups and their order; two names and "and 5 more"; closed ones with target, with reason, with neither |
| done-section 4 | a line written while the section is open: the story moves; scrolled: only the counts change |
| done-section 5 | 45 rows: 20, 40, 45, none twice; a failed read: "Try again", the rows stay; markup in a title, a line and a reason stays text |
| done-section 6 | the Plan's button opens Done and leaves the Plan as it was; every line has one link to its story; Space on a row opens its "After" pictures |
| done-visit 1 | reload, second tab, 29 minutes: the same visit; 31 minutes: a new one, read again without a reload; the Checks page starts none; a page opened on a story's address starts one only when its window is closed |
| done-visit 2 | first visit, an old number, a broken value, no storage: the last 24 hours |
| done-visit 3 | a merge from before the last look, written down after it: new; one GitHub shows and nobody has written down: new; one written down before it: an earlier day |
| done-went 1 | a report in the checkout, in a worktree, in both: shown, shown, the newer; in the same test one older than the last look and one behind a link: not shown; one written while the section is open, without a merge, in the checkout and in a worktree: shown; opened: "New" is gone |
| done-went 2 | one and three unfinished: title; list; one on hold: its stage; one that waits: orange; a start without a stop: listed; in the same test one in Spec: not listed |
| done-went 3 | fake `gh`: each row of "Main's words"; red on two systems: no system named; a cancelled newest and a red `pull_request` run beside a red one that counts; main turns red while the section is open, without a merge: shown; one read a minute, none on a redraw; a foreign address is no link |
| done-days 1 | days across midnight and a change to summer time, only closed ones, no date: one row each, "none merged", "No date" last |
| done-days 2 | 45 days: 20, 40, 45; one day open at a time: its stories, the rest, its closed ones; names in the day's line open their story |

## Old tests

`test/dashboard/new-board-done.test.js` goes. Changed: `test/dashboard/light-board.test.js`, `test/dashboard/light-weight.test.js`, `test/story/light-read.test.js` (shape of `/api/done`), `test/dashboard/new-data-fields.test.js` (`numbers`), `test/dashboard/new-story-window.test.js`, `test/dashboard/new-titles.test.js`, `test/unit/dashboard-new-board.test.js` (range buttons), `test/dashboard/plan-panel-tiles.test.js` (Drift), `test/dashboard/status-reports.test.js` (sources), `test/helpers/light.js`, `test/helpers/new-board-sample.js`

## Test plan

Journeys and files: `done-section.md`. Here: "Test cases".

## Status

- 23-12: written with the test plan; nothing is built.
