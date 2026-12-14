<!-- template: spec v4 -->
# The new dashboard's data (story #404, part 1 of docs/specs/new-dashboard.md)

Feature: the server gives the new pages every fact and every address they need, before a page is drawn. The old pages look and work as before.
Goal: the critic of 14-12: the new screens name data and addresses that do not exist. One place computes each number, so the menu, the Board and the tab never disagree.
Who: the new pages; the owner sees nothing new, except short titles in the list.
Flow:
  1. `/api/state` gets the new fields, its changes come over `/api/events` as today
  2. The worker writes each part's output to a file while it runs; the page reads the newest piece
  3. Undo and "run again" get their addresses
Who can do what: reading as today, every program on this PC; `undo` and `rerun` need the key like every change.
Created / changed: `<state>/checks/<id>.<lane>.log`; the story field `short`; the undo record of the last change per story, in the server's memory.
Ends / cleanup: a log goes with its run's record; undo records go when the server stops.
Settings: none new.
Notifications: none.
Reuse: `rows.js` (fields, differences), `state-cache.js`, `needsYou` of `board.js`, `openRedRuns` of `shell.js`, `run-rows.js`, `agent-runs.js`, `check-record.js` (its scrub of secrets and its retention), `actions.js` (the `expect` guard), `schedule.js` (the order of the parts), `trickster check --lane`.
Not included: any drawing; a change of what the old pages show.
Open questions: none.

## Use cases

- The owner wants one number for what waits for them when they look at any page → Spec value 2
- The owner wants a title they can read at a glance when a story's name is long → Spec value 3
- The owner wants to take a choice back when they pressed the wrong key → Spec value 4
- The owner wants to follow a running part when a check is slow → Spec value 5
- The owner wants to run only what failed when a check is red → Spec value 6
- The owner wants to see how a story went when they open it → Spec value 1
- A user wants no secret on a page when a check prints one → Spec value 5

## User journeys

First and daily:
- 1. a story gets a question 2. the state's count goes up once, with its kind and its address 3. it is answered and goes down → test: dashboard-needs
- 1. an idea is sorted 2. undo puts it back → test: dashboard-undo
Failure and recovery:
- 1. an agent changed the story after the choice 2. undo is refused with the reason, nothing is lost → test: dashboard-undo
- 1. a part fails 2. its line and its whole output are there 3. the failed parts run again → test: dashboard-check-log
Another person or machine:
- 1. an older version opens a list with `short` 2. it keeps the field → test: dashboard-needs
Leaving and off:
- 1. the server starts again 2. undo is gone, the page is told so → test: dashboard-undo

## Spec values

1. New fields, each computed once, in `/api/state` unless named otherwise:
   | What | From | Rule |
   |---|---|---|
   | `short`, `about` per story | the story; its details | `about`: the first sentence, cut at a word with "…" over 80 characters |
   | `usual` per check part | check records | middle of the last 5 green runs of that part, any branch; none under 2 |
   | per part: `tail`, `reason`, `startedAt`, `failCount`, `batch` | check record, `schedule.js` | parts of one batch run side by side |
   | per part: `line` | check record | the first line the failure reader marks, else the last line |
   | per agent: `usual` | agent runs | middle of the last 10 finished runs of that role; none under 3 |
   | `plan` | `status-band.js` | its model as data: tracks, done, all |
   | `numbers`: finished, runs, caught | list, agent runs | of today, 7 days and 30 days; caught = CHANGES and BLOCKED verdicts of reviewers |
   | `life` (only `/api/state/story/<id>`) | facts, log, agent runs | written, agreed, tests, built, sent back with its reason, PR, merged, each with its time; what is unknown is left out |
   `/api/state` on a list of 750 stories answers in 0.3 s at most once the cache is filled.
2. `status.needs` is one list, from one function, used by the old pages' count too:
   | Kind | From | The row offers | Address |
   |---|---|---|---|
   | question | a story's `needs` | its choices, or a text | `/api/story/<id>/answer` |
   | round cap | an open round-cap question | its four answers | the same |
   | look | stage Look | Look OK, Needs changes | `/api/story/<id>/look` |
   | merge | stage Waiting merge, not held by the merge train | the command to copy | none |
   | Codex | a finished job with changes | see the changes; the command to copy | `/codex/<id>/changes` |
   | check | the newest run of a branch is red, its story is not done and has no agent | open, run again | value 6 |
   A story gives one row, the first kind in this order. The old pages keep their own rows; only their number comes from here.
3. `short`: at most 60 characters, one line, plain text; `trickster story add` and `story set` take `--short "<text>"`, an empty one removes it. `trickster story list` prints it in place of the title; without one nothing changes. A title that changes keeps its short one, and the command says so.
4. Undo: `POST /api/story/<id>/undo` with the number the change gave back. It works for answer, sorting, look, move, edit and not doing, for the last change of that story, as long as nothing else changed the story (409 with the reason otherwise) and no other story was changed by it in a way that cannot be put back. It writes a log entry; the old entries stay.
   One key in the Inbox needs no second question. To do: under the main story of its proposed home, else the last one used by this browser; not doing: the reason "not doing (owner, at the dashboard)"; later: in 14 days; same as another: the proposed one. No home and none used yet: the page asks once. The state gives the proposals per idea.
5. The log: while a part runs the worker also writes its output to `<state>/checks/<id>.<lane>.log`, cleaned of secrets line by line, at most 2 MB (the beginning 200 KB and the end stay, a line in between says how much is missing). `GET /api/checks/<id>/log/<lane>?from=<byte>` gives at most 64 KB from there and the new position; the page asks each second while the part runs. The run's number has the known form and the part's name must stand in that run's record: no path is ever taken from the address. A log that cannot be written never fails the check.
6. `POST /api/checks/<id>/rerun` runs the failed parts of that run again, on the same branch and folder, as `trickster check` with those parts: an argument list, no shell, no window, one at a time (409 when one runs). It refuses when the folder is gone or its commit is another one, and says so. It asks for no approval in place of the owner: a part that needs one is named.
7. The stream of `/api/events` carries the new fields as it does the old; no second connection.

## Touches

**Files and callers**: `scripts/dashboard/rows.js`, `state-cache.js`, `server.js`, `routes.js`, `actions.js`, `board.js`, `shell.js`, `run-rows.js`, new `scripts/dashboard/needs.js`, `scripts/dashboard/numbers.js`, `scripts/dashboard/undo.js`, `scripts/dashboard/check-log.js`; `scripts/lanes/worker.js`, `scripts/lib/check-record.js`; the story commands add, set and list; `docs/specs/dashboard-base.md`.
**Old tests**: the state, rows, events, worker and check record tests; none changes its meaning.
**Lanes**: dashboard, unit, checks, story.
**Build items**: 4: fields and the needs list; `short`; the log; undo and run again. Two jobs: the first two, then the last two.
**In flight**: nothing on these files.

## Alternatives and non-goals

Each page computes its own numbers: today's three different counts. The output in the run's record while it runs: the record is written again and again, 64 KB each time. A stream per log: the server allows 20 streams in all. Undo by a full copy of the list: it would take back other people's changes.

## Design probe

Uncovered: a change made by a command outside the dashboard has no undo
General form: every number has one function; every change has an address, a guard and a way back
Wins: pages only draw
Cost: more bytes in the state; one more file per part of a check
Changeability: a new kind that needs the owner is one row in `needs.js`
Not applied: a stored undo history

## Rollout

Works with the next version; old pages go on. Undo: `trickster update --rollback`; an older version keeps `short` and ignores the logs.

## Contract

New: the fields of value 1, `status.needs` as a list beside today's number (kept under its name until the finish), `/api/story/<id>/undo`, `/api/checks/<id>/log/<lane>`, `/api/checks/<id>/rerun`, `short` with `--short`. Kept: everything else.

## Test plan

Threat model: an address that reaches a file outside the checks folder; a secret in a log; a page without the key that starts a run or takes a change back; a part's name or a branch that becomes a command; undo that overwrites an agent's work.
Journey dashboard-needs (`test/journeys/dashboard-needs.test.js`): the real server on a sample list: each kind once, one row per story, the count goes down; a red run with an agent on its story does not count; `short` given, changed, removed and listed; a list with it read by the old reader.
Journey dashboard-undo (`test/journeys/dashboard-undo.test.js`): each change and its undo; one after an agent's change is refused; a second undo too; after a restart; the four keys' defaults.
Journey dashboard-check-log (`test/journeys/dashboard-check-log.test.js`): a slow part is followed piece by piece; a failed one has its line; a secret is cut also when it comes in two pieces; over 2 MB; a record that goes takes its log along; run again runs the failed parts only, refuses a second, a missing folder and another commit.
Rules (unit tests): a run number or a part name with `..`, a slash or a drive is refused; undo and rerun without the key get 403; the time of value 1 on 750 stories.
First real run: the owner's list: the size and time of `/api/state` before and after, in the PR.
Test files: `test/journeys/dashboard-needs.test.js`, `test/journeys/dashboard-undo.test.js`, `test/journeys/dashboard-check-log.test.js`

## Critique

Scope: the critic's findings of 14-12 on new-dashboard.md (1, 6, 7, 8, 9, 11).

## Status

14-12: draft. Waits for its own critic.
