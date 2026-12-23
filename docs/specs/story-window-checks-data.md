<!-- template: spec -->
# Story window and Checks page: data, rules, limits (#1186)

Belongs to `story-window-checks.md` (agreement, values, build). "Record" is the board's one record a story, `viewsOf` of `board-cards.md` (#965).

## Spec values

None here: `story-window-checks.md`.

## Threat model

| Can go wrong | Held by |
|---|---|
| "Nothing to do" while you are waited for; "passed" without a check | the record and `needsList`, never a second rule in the window |
| Red shown as grey or green | results count per part, "A part" |
| Old GitHub data shown as now | `readAt` and "GitHub not read"; "All green" needs a read |
| A page that waits for GitHub | a request reads the file only |
| Text run as markup (details, reports, GitHub's names and lines) | page nodes, never an HTML string; links only `https:`, GitHub addresses only `https://github.com/` |
| A read outside its folder | spec: the name must be `docs/specs/<name>.md`, the branch comes from the story, never from the request; other reports: today's check of the listed files |
| A branch or file name read as an option | git and `gh` get argument arrays and full refs (`refs/heads/…`) |
| A huge file or answer | every read stops at 200 KB and says that it was cut |

## Where each value comes from

| Shown | Source |
|---|---|
| Stage, track, place, risk, agents, check, `merging` | record |
| Named stages | `columns` of `/api/state` without Ideas, To do, Done |
| Order of what waits | `needsList` (`scripts/dashboard/needs.js`), then record `merging` and `check`, then the hold |
| Proposals | `openProposals` (`scripts/story/needs-you.js`), text and `at` |
| Hold | `hold.reason`, `hold.at`; it ends when a story or pull request is merged (`after`), on a day (`hold.until`), or when you say so (`hold.ask`: "asks you again on 29-12") |
| How it ended | `resolution`: done, answered, put into (`to`), dropped (`reason`) |
| From other stories | stories with `resolution.kind` "put into" and `to` this one, their text from the store, archived too; also the "Merged from #n: …" blocks an older version wrote into `details`, which then leave the details |
| Checklist | `steps` of type task; `done`, `doneBy`, `commit`, `from`, `movedTo`; count: record `steps`; "waits for n": `openLines` (`scripts/story/steps.js`) |
| Agent on a line | the job card's title ("parts B and D"), as `trickster story show` reads it |
| Last check | record `check`; ended story: the newest kept try of its branch |
| Codex change | `scripts/dashboard/story-codex.js`; "Full change" is `/codex/<id>/changes` |
| Note | `note` |
| History | `log`, the listed facts, agent runs. Main points: types decision and stage-move, a report with a verdict, hold and resume. "You decided" only where the entry's source is you, the dashboard or an answer; else "Decided" |
| Documents | `allDocuments` (`scripts/dashboard/documents.js`), the hand-off folder. State: spec from its fact `spec-agreed`, review from that role's newest `verdict`, hand-off its first sentence; else none |

## On a sheet, but no data gives it

Left out, never guessed.

| Sheet | Drawn | Built |
|---|---|---|
| top | a clock time for a hold | the day: a hold keeps only its day |
| lists | who ticked an old line | nothing; only a commit or "by you" is said |
| documents | a report's "from what", links on red parts | when it was made; `#<id>` and `https:` links only. The report itself: #844 |
| story | who wrote the note | the note and its time |
| story | "Full change on GitHub" | the page of the change on this PC |
| checks | `trickster approve` with one piece of a split lane | the lane's own name, the only one the command takes |

## What opens and what closes

| Thing | Opened by | Closed by | Who notices when it stays open |
|---|---|---|---|
| Question, look, blocker, round cap | an agent or a tool | your answer | Needs you on the board, in the same words |
| Proposal | an agent's log entry | an answer in the chat (`answer <n>`) | Needs you; "waits n days" here |
| Merge waits for you | a passed check | `trickster merge` | Needs you; with open lines the command refuses and names them |
| Merge queued | the queue or lock file | the merge, or the lock's program is gone | the record: a dead lock does not count |
| Checklist line | the spec or "Add" | a commit, your tick, moved, dropped | the merge refuses |
| Hold | `trickster story hold` | `after`, `until`, or your yes | with `ask` the workflow asks again; without an end the block says so |
| Red check | a red part | a newer try that ran the part | Now, until then |
| GitHub not read | a failed read | the next good read, tried each 60 s | the note with its time, on Checks |
| Running try | the start of a check | its end; after 12 hours "lost" (this PC); GitHub's own state | a lost one shows as no result |
| Opened reader, row, "n more" | a click | arrow, Esc, second click | nothing is stored |

## Rules of the Checks page

A run of GitHub (value 10):

- One `gh run list --limit 100` a round. Running ones are shown, not kept. For a finished run whose id and attempt are not held, one read of its jobs, at most 20 runs a round, newest first; the failed lines once a red part.
- The newest 500 runs are kept, none older than `state.retentionDays` (30). A broken file or another repository: started again empty.
- The file holds the repository, `readAt`, and per run: id, attempt, event, branch, commit, workflow, result, times, address, parts (name, system, result, seconds); per red part the first failing test with its lines, at most 20 lines of 200 characters, found by the same function as `prChecks` (#965).
- Result: success is passed; failure, timed out and startup failure are red; anything else is stopped. Red wins over stopped.
- A generated workflow that no gate asks for is left out, as `kindOf` (`scripts/lib/config-ci.js`) does for the pull requests.
- Skipped jobs are no parts. `plan` and the closing `check (…)` job are none when lane jobs really ran; otherwise each job is a part.
- A red run is never green: when no part is red, its red job is shown as the red part.
- A run whose jobs cannot be read is not kept; the next round tries again. The first read fetches the last 100 runs, none older.
- A read that changes only `readAt` does not build the state again: the file is in no signature of `state-cache.js`; `/api/checks` reads the time itself.

A part (value 13):

- A try is one check record of this PC, or all GitHub runs of one commit. Skipped, reused, cached, stopped, lost or not run is no newer result.
- `lane <name> (<system>)` on GitHub is part `<name>`; the system is kept. Windows does not clear a red Ubuntu part.
- A green run on this PC clears a red GitHub part of the same name on Ubuntu.
- A run on a Windows PC counts as this PC: a red GitHub Windows part stays red until GitHub runs it on Windows again.
- A piece of a split lane (`unit.3of4`) is a part. When the split has changed, it is cleared once all pieces of the newer split passed; the lane unsplit counts the same.
- `lane _all`: the whole run in one job. Passed, it clears every part of its system.
- Main's runs check everything: a newer green one clears a part that no longer exists.

A row (values 12, 13):

- The header, "n of m passed since <day>", sums all groups read, and grows with "Older days".
- The group line counts its rows: stories, then branches without a story. Main is no row of a night; its line in Now says since when it is red.
- Main is the base branch in a run that is no pull request run: a fork's branch may be called main too.
- Red now is `redChecks` (`scripts/dashboard/needs.js`: main, or the branch of an open story) plus branches with an open pull request; an agent at work does not hide it here.
- Now and Failed look only at the story's newest row.

## Limits

- Checklist: the list's own order while nothing is folded; once lines fold, open first. Up to 6 open lines, then "n more open"; up to 3 done lines stay, more fold into "n done"; a line just ticked stays until the window closes.
- History: 8 entries a day, then "n more on this day".
- Codex change: 5 files, then "n more files".

## Old tests

Changed with their part: what still holds is kept, a check of the old look alone goes. In `test/dashboard/`:

| Part | Files |
|---|---|
| A | `new-story-window` (also `-review`, `-codex`), `new-story-actions`, `story-window-look`, `new-titles`, `dashboard-needs`, `three-things-page` |
| B | `picture-diff`, `what-changed`, `new-story-window-codex`, `new-story-data` |
| C | `new-story-data`, `story-window-look`, `three-things-page`; `test/story/agent-reports-grammar.test.js` |
| D | `story-spec-text`, `new-plan-docs`, `status-reports` |
| E | `new-checks` (also `-edge`), `check-log-address`, `dashboard-check-log`, `new-data-fields`, `new-finish` (also `-edges`), `one-list-dashboard` |
| new files | `section-folders` (the list of files and links between sections) |

Helpers: `test/helpers/new-story-window.js`, `test/helpers/checks-controls.js`.

## Test plan

Files and parts: `story-window-checks.md`.

window-waits:

1. A green open pull request, a question, a hold with `--until`, `--after` and `--ask`, a red check, two proposals → its one block, never "nothing to do"; the board names the same wait
2. A look-only browser → no button that changes anything
3. Red on GitHub only, an agent at work → the red block; a question and a red check → the question
4. A merge in the queue → "Merge is queued", no command; an unread check → no "passed"; open lines → "the merge waits for 2 lines"
5. Ended by a merge, answered, dropped, put into another → each its words; a decision with source `answer 1` → one proposal left
6. A project's own stage → named in the bar; "Not doing" with an open line → the words of today's command

window-read:

1. Details with a table, `<script>`, a `javascript:` link → a table; the rest is text, no link
2. A spec only on the branch → its text; changed on the branch → the branch's text; on no branch → "not on main yet"; a name outside `docs/specs/` or another story's branch name with `..` → 404
3. A report from the board → no story head, the arrow closes; `#<id>` opens a known story, an unknown one is text
4. Two stories put into this one, one old "Merged from" block → three rows, the details without the block
5. A review with a verdict, a hand-off, neither → state, first sentence, no state

window-lists:

1. Open, ticked, moved, dropped and `from` lines, a question → the list's own order, open first once lines fold; no dropped line, no question; "the merge waits for n" only with an open pull request; a tick by hand and its Undo
2. 60 entries, five equal holds, one decision of the user, one of the orchestrator → Main points shows both decisions, one as "You decided", and "5 times"; Everything all, with the agent runs
3. A run with a `line` and an old one without → its words, "no words kept"
4. A job card for part B with its agent → the agent on that line only

checks-history:

1. A read, a new server, `gh` failing → the same rows, "GitHub not read", no "All green"; no github origin → this PC only
2. A `gh` that never answers → the page and `/api/checks` still answer
3. 600 runs, one over 30 days old → 500 kept, that one gone; a broken file → started again
4. A rerun of a held run → its new result; a job read that fails → read again; a running push on main → in Now
5. A read that finds nothing new → the state is not built again; a pull request run whose branch is called main → main stays green

checks-days:

1. Red then green tries of one story across midnight → one row in "Night to", passed, "2 tries, 1 failed"
2. Main red, a story red on one of a commit's two workflows → both in Now, not in Earlier; the failing test's lines, no passed line
3. `unapproved`, `timeout`, an unknown reason → the words and commands of value 15
4. A story red on GitHub, then a PC check that ran only docs green → still red; the story green on this PC → passed
5. A red branch without story or open pull request → in Earlier, not in Now
6. 7 stories in a night → 5 rows and "2 more"; tries 7 and 9 hours apart across 18:00 → one group, two groups; a part with 9 runs → never "fails most"
7. `?run=` of a PC check, with part F of a GitHub run → that row open; Failed leaves out a story that passed in the end; Stop only on this PC, after one question
8. Only `plan` red, every lane skipped → red, `plan` is its red part
9. `unit.3of4` red, then all five pieces of a new split green → passed; a red part of main that is gone, then a green nightly run → not red

## Status

In `story-window-checks.md`.
