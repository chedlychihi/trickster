<!-- template: spec v4 -->
# The new dashboard's data (story #947, part 1 of the new dashboard #404)

Feature: the server gives the new pages every fact they need, before a page is drawn. The old pages stay as they are, except one number that becomes right.
Goal: the critic of 14-12: the new screens name data that does not exist. One place computes each number, so the menu, the Board and the tab never disagree.
Who: the new pages; the owner, who reads short titles in `trickster story list`.
Flow:
  1. `/api/state` gets the new fields, its changes come over `/api/events` as today
  2. The worker writes each part's output to a file while it runs; the page reads the newest piece
Who can do what: as today: every program on this PC may read. No new address that writes.
Created / changed: `<state>/checks/<id>.<n>.log`, n the part's place in the record; the story field `short`.
Ends / cleanup: the log of a green part goes when the part ends, a red one with its run's record.
Settings: none new.
Notifications: none.
Reuse: `rows.js` (fields, differences), `state-cache.js`, `needsYou` of `board.js`, `openRedRuns` of `shell.js`, `run-rows.js`, `agent-runs.js`, `check-record.js` (scrub, retention), `schedule.js` (the order of the parts).
Not included: any drawing; undo (the page waits 8 seconds before it sends a choice, so nothing written has to be taken back: #939 and #941); a button that starts a check (the row gives the command to copy, as merge and Codex do).
Open questions: none.

## Use cases

- The owner wants one number for what waits for them when they look at any page → Spec value 2
- The owner wants a title they can read at a glance when a story's name is long → Spec value 3
- The owner wants to follow a running part when a check is slow → Spec value 4
- The owner wants to know at once why a part failed when a check is red → Spec value 1
- The owner wants to see how a story went when they open it → Spec value 1
- A user wants no secret on a page when a check prints one → Spec value 5
- The owner wants a page that stays quick when a check is running → Spec value 6

## User journeys

First and daily:
- 1. a story gets a question 2. the count goes up once, with its kind and its address 3. it is answered and goes down → test: dashboard-needs
- 1. a part runs 2. its output comes piece by piece → test: dashboard-check-log
Failure and recovery:
- 1. a part fails 2. its line and its log are there after the run → test: dashboard-check-log
Another person or machine:
- 1. an older version opens a list with `short` 2. it keeps the field → test: dashboard-needs
Leaving and off: none: nothing is switched on or off

## Spec values

1. New fields, each computed once:
   | What | From | Rule |
   |---|---|---|
   | `short`, `about` per story | the story; its details | `about`: the first sentence, cut at a word with "…" over 80 characters |
   | per check part: `usual` | the check records already read | middle of its last 5 green whole runs, any branch; none under 2; runs of affected files only do not count |
   | per check part: `tail`, `reason`, `startedAt`, `failCount`, `batch` | the record; `check.js` writes the last two into it | parts of one batch run side by side |
   | per check part: `line` | the record | the first failed test's name with its file, else the last line of the output |
   | per agent: `usual` | agent runs | middle of the last 10 finished runs of that role; none under 3 |
   | `plan` | `status-band.js` | its model as data: tracks, done, all, and `todo`, the ordered `{ id, group }` of the To do stories (group `next`, a track's id or `other`), worked out once per change from the planner's ranking |
   | `numbers`: finished, runs, caught | list, agent runs (all rows, not the newest 50) | today, 7 days, 30 days; caught: CHANGES or BLOCKED of the card, security, isolation, spec and ux reviewer, one per story and round |
   | `life`, only in `/api/state/story/<id>` | facts, log, agent runs | written, agreed, tests, built, sent back, PR, merged, each with its time; what is unknown is left out |
2. `status.needsList` is one list from one function (`needs.js`); its length is the number on every new page and the old Checks badge and band use it as well:
   | Kind, in this order | From | Address |
   |---|---|---|
   | blocker, round cap, question | a story's `needs` text | `/api/stories/<id>/answer`; the four answers of a round cap come along |
   | look | stage Look | `/api/story/<id>/look` |
   | merge | stage Waiting merge, not held by the merge train | the command to copy |
   | Codex | a finished job with changes | `/codex/<id>/changes`, the command to copy |
   | proposal | a story's open proposals | the story |
   | check | the newest run of a branch is red and no agent works on its story; main counts too | the run, the command to copy |
   A story gives one row, its first kind. Each row has the story's `updatedAt`, which every answer must send. `status.needs` stays a number as it is, until the finish.
3. `short`: at most 60 characters, one line, plain text; `trickster story add`, `idea` and `set` take `--short "<text>"`, an empty one removes it. Every place that shows it falls back to the title cut at a word with "…" at 60 characters. `trickster story list` prints it; the old pages do not. It is an optional field, so the list's format keeps its number. The orchestrator writes one for each open story when the Board part ships.
4. The log: while a part runs the worker writes its output to the file, whole lines only, up to 2 MB, then one line "stopped at 2 MB" and nothing more; the end of the output stands in the record as today. It only ever grows, so a reader's place stays right. `GET /api/checks/<id>/log/<n>?from=<byte>` gives at most 64 KB from there, the new place and whether the part still runs. The run's number has the known form and n is a place in that run's record: no path and no name is taken from the address. A log that cannot be written never fails the check.
5. Secrets: each line goes through the scrub before it is written. From a line that begins a private key to the line that ends it, at most 100 lines, one line "key removed" stands instead. A line without an end is written after 16 KB; a piece cut that way is scrubbed with the last 200 characters before it.
6. Speed: `/api/state` answers within 0.3 s on 750 stories once it has been read, also while a check runs. `plan`, `life`, `numbers` follow the story, fact and agent files, never the checks folder.

## Touches

**Files and callers**: `scripts/dashboard/rows.js`, `state-cache.js`, `server.js`, `routes.js`, `board.js`, `shell.js`, `status-band.js`, `run-rows.js`, new `scripts/dashboard/needs.js`, `scripts/dashboard/numbers.js`, `scripts/dashboard/check-log.js`; `scripts/lanes/worker.js`, `runner.js`, `check.js`, `scripts/lib/check-record.js`, `agent-runs.js`, `retention.js`; the story commands add, idea, set and list; `docs/specs/dashboard-base.md`.
**Old tests**: the state, rows, events, worker and record tests stay; those of the band's and the badge's number change where they left out a kind.
**Lanes**: dashboard, unit, checks, story.
**Build items**: 4, in two jobs: fields, the needs list and `short` first; then the log.
**In flight**: nothing on these files.

## Alternatives and non-goals

Each page computes its own numbers: today's four different counts. Undo on the server: sorting and looks are facts that are replayed, a restored story would change back. A button that runs a check: the first address that starts a process, for one copied line. The running output in the record: 64 KB written again each second.

## Design probe

Uncovered: a program that prints a secret in a form the scrub does not know
General form: every number has one function; the pages only draw
Wins: one count everywhere; a failure is readable while it happens
Cost: more bytes in the state; up to 2 MB for each red part until its record goes
Changeability: a new kind that needs the owner is one row in `needs.js`
Not applied: a stream per log: the server allows 20 in all

## Rollout

Works with the next version. Undo: `trickster update --rollback`; an older version keeps `short` and ignores the logs.

## Contract

New: the fields of value 1, `status.needsList`, `/api/checks/<id>/log/<n>`, `short` with `--short`. Kept: everything else.

## Test plan

Threat model: an address that reaches a file outside the checks folder; a secret or half a key in a log; a log that fills the disk; a slow page while a check runs.
Journey dashboard-needs (`test/journeys/dashboard-needs.test.js`): the real server on a sample list: each kind once, one row per story, the count goes down after an answer; a red run on main counts, one with an agent on its story does not; `short` given, changed, removed, listed and cut; a list with it read and written by the old reader.
Journey dashboard-check-log (`test/journeys/dashboard-check-log.test.js`): a slow part is followed piece by piece with nothing lost or twice; a failed one has its line and its log; a green one leaves none; over 2 MB; a secret in two pieces; a key over several pieces; a line without an end; a record that goes takes its logs along; a folder that cannot be written.
Rules (unit tests): `..`, a slash, a drive, a name or a place outside the record is refused; each field of value 1 from sample records; the time of value 6 with a record that changes each second.
First real run: the owner's list: size and time of `/api/state` before and after, also during a check, in the PR.
Test files: `test/journeys/dashboard-needs.test.js`, `test/journeys/dashboard-check-log.test.js`

## Critique

Scope: the findings of 14-12 on the screens' plan about data (1, 6, 7, 8, 9, 11).
Critic: spec-reviewer 14-12 at d7057b131, 8 findings
- Undo cannot put facts back → Spec value 2: answers are sent late by the page, no undo on the server
- A log cut in the middle moves every reader's place → Spec value 4: it only grows
- Keys and long lines pass the scrub → Spec value 5
- Run again has no folder and starts a process → Spec value 2: the command to copy
- Most titles stay long → Spec value 3: the cut as fallback, written for open stories
- The old counts differ, blockers and proposals missing → Spec value 2
- The state is slow while a check runs → Spec value 6
- Too big for two jobs → Build items: undo and run again are out
Owner: recommended answers, unattended 14-12, values 3c68598d, main 40089ee2c

## Status

14-12: the critic's findings are in. tests first: 3b624d6b. Job A (fields, needs list, short) and job B (the log) are built.
