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
| Checklist | `steps` of type task; `done`, `doneBy`, `commit`, `from`, `movedTo`; count: record `steps`; "the merge waits for n": record `open` (only in Merge, none for a pull request of only specs) |
| Agent on a line | the job card's title ("parts B and D"), as `trickster story show` reads it |
| Last check | record `check`; ended story: the newest kept try of its branch |
| Codex change | `scripts/dashboard/story-codex.js`; "Full change" is `/codex/<id>/changes` |
| Note | `note` |
| History | `log`, the listed facts, agent runs. Main points: types decision and stage-move, a report with a verdict, hold and resume. A decision is yours, "You decided", unless its `source` or `by` begins with `orchestrator`: then "Decided" |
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
| Merge waits for you | an open pull request in Merge: its check is not red, no line is open | `trickster merge`, a red check, a line open again | Needs you |
| Checklist line | the spec or "Add" | a commit, your tick, moved, dropped | at the merge the card and the window say "n lines still open"; the merge refuses and names them |
| Merge queued | the queue or lock file | the merge, or the lock's program is gone | the record: a dead lock does not count |
| Hold | `trickster story hold` | `after`, `until`, or your yes | with `ask` the workflow asks again; without an end the block says so |
| Red check | a red part | a newer try of the same part, from the same place and system | Now, until then |
| Red of this PC in Now | a red run at the branch's head | that newer try, or a newer commit: it moves to Earlier, marked "older commit", never as passed | Now, until then |
| GitHub not read | a failed read | the next good read, tried each 60 s | the note with its time, on Checks |
| Hole in the kept runs | more than 500 runs since the last read | it gets older than the kept runs | the note "from <time> to <time>" |
| Running try | the start of a check | its end; after 12 hours "lost" (this PC); GitHub's own state | a lost one shows as no result |

## Contract

| New or changed | Shape |
|---|---|
| `GET /api/checks?from=<n>` | read, no key: `now`, `groups` (4), `often`, `main` (as Done's), `github: { readAt, failed, holes: [{ from, to }] }` or none |
| `GET /api/state?checks=all` | goes; the board's `checks` stay |
| `GET /api/state/story/<id>` | adds `view` (the board's record; an ended story has none in `views`, it is made on this read), `proposals`, `others`, `documents`; `facts` no longer cut at 50; `runs[].line` |
| `GET /api/reports/spec/<name>?text&story=<id>` | reads the branch of that story too; only `docs/specs/<name>.md`. `known`: the story numbers in the text that exist. Without `?text`: goes |
| `check` of the board's record | gains `run`, the id `/checks?run=` takes |
| `/checks?run=` | takes a PC check id or `gh-<run id>`; opens the row that holds it, reading older groups when needed |
| agent row of `<state>/runs.jsonl` | gains `line` |

## Rules of the Checks page

A run of GitHub (value 10):

- A round is two lists: the newest 50 of main, as #1194 reads them, and the newest 100 of all branches (of 100 only 20 were main's). Running ones are shown, not kept. For a finished run whose id and attempt are not held, one read of its jobs, at most 20 runs a round, newest first.
- When the oldest run read of all branches is newer than the newest kept one, 500 are read once. Still none in common: the time between is a hole, kept and said until it is older than the kept runs.
- Failing lines: one log read a red job, at most 5 a round, kept by job id and shared with `prChecks` (#965): a job is never read twice. Until then: "Open on GitHub".
- "GitHub not read": the last read failed, or no good one in the last 2 minutes. A read stops after 10 seconds.
- Kept are the newest 500 runs and always the newest 50 of main, none older than `state.retentionDays` (30). A broken file or another repository: starts empty.
- The file holds the repository, `readAt`, and per run: id, attempt, event, branch, pull request, commit, workflow, result, times, address, parts (name, system, result, seconds); per red part the first failing test with its lines, at most 20 lines of 200 characters.
- Result: success is passed; failure, timed out and startup failure are red; anything else is stopped. Red wins over stopped.
- No run and no part is left out. A part that `kindOf` (`scripts/lib/config-ci.js`) calls non-required is shown and counts, with "not required for a merge".
- Skipped jobs are no parts. `plan` and the closing `check (…)` job are none when lane jobs really ran; otherwise each job is a part.
- A red run is never green: when no part is red, its red job is shown as the red part.
- A run whose jobs cannot be read is not kept; the next round tries again. The first read makes no hole.
- A new `readAt` alone does not build the state again: the file is in no signature of `state-cache.js`.

A part (value 13):

- A try is one check record of this PC, or all GitHub runs of one commit. Skipped, reused, cached, stopped, lost or not run is no newer result.
- `lane <name> (<system>)` on GitHub is part `<name>`; the system is kept. Only a run on the same system clears it.
- A run on this PC clears only this PC's parts, and GitHub only its own: a part red on GitHub stays red until GitHub runs it again. The row says where it is red.
- A piece of a split lane (`unit.3of4`) is a part. When the split has changed, it is cleared once all pieces of the newer split passed; the lane unsplit counts the same.
- `lane _all`: the whole run in one job. Passed, it clears every part of its system.
- Main's runs check everything: a newer green one clears a part of its system that no longer exists.

A row (values 12, 13):

- The header, "n of m passed since <day>", sums all groups read.
- The group line counts its rows: stories, then branches without a story. Main is no row of a night; its line in Now says since when it is red.
- Main is `branches.base` in a run that is no pull request run. A pull request's run is listed under its pull request, found by commit, then by branch: a fork's branch may be called main too.
- Red now takes only the choice of branches from `redChecks` (`scripts/dashboard/needs.js`: main, or the branch of an open story) and adds branches with an open pull request. Not its rule for "fixed"; an agent at work hides nothing here.
- A red run of this PC stands in Now only while its commit is the branch's head (`branch-heads.js`, as "Check a story" in `board-cards.md`); for main: main's head. Head not known: it stays in Now.
- Until part F, main's GitHub state is `main` of #1194's reader; "All green" needs its answer. No github.com origin: this PC alone decides.
- Now and Failed look only at the story's newest row.

## Limits

- Checklist: the list's own order while nothing is folded; once lines fold, open first. Up to 6 open lines, then "n more open"; up to 3 done lines stay, more fold into "n done"; a line just ticked stays until the window closes.
- History: 8 entries a day, then "n more on this day".
- Codex change: 5 files, then "n more files".

## Test plan

Files and parts: `story-window-checks.md`.

window-waits:

1. A green open pull request, a question, a hold with `--until`, `--after` and `--ask`, a red check, two proposals → its one block, never "nothing to do"; the board names the same wait
2. A look-only browser → the reason still shown and one sentence with `trickster dashboard --link`; no button that changes anything
3. Red on GitHub only, an agent at work → the red block; a question and a red check → the question
4. A merge in the queue → "Merge is queued", no command; an unread check → the command without "passed"; checks passed and 2 lines open → "Checks passed, 2 lines still open", no command; a red check → the red row, no command
5. Ended by a merge, answered, dropped, put into another → each its words; a decision with source `answer 1` → one proposal left
6. A project's own stage → named in the bar; "Not doing" with an open line → the words of today's command

window-read:

1. Details with a table, `<script>`, a `javascript:` link → a table; the rest is text, no link
2. A spec only on the branch → its text; changed on the branch → the branch's text; on no branch → "not on main yet"; a name outside `docs/specs/` or another story's branch name with `..` → 404
3. A report from the board → no story head, the arrow closes; `#<id>` opens a known story, an unknown one is text
4. Two stories put into this one, one old "Merged from" block → three rows, the details without the block
5. A review with a verdict, a hand-off, neither → state, first sentence, no state

window-lists:

1. Open, ticked, moved, dropped and `from` lines, a question → the list's own order, open first once lines fold; no dropped line, no question; "the merge waits for n" at the merge, not in Building; a tick by hand and its Undo
2. 60 entries, five equal holds, a decision with the source "Yes, keep three", one with "orchestrator; card review" → Main points shows both, the first as "You decided", and "5 times"; Everything all, with the agent runs
3. A run with a `line` and an old one without → its words, "no words kept"
4. A job card for part B with its agent → the agent on that line only

checks-history:

1. A read, a new server, `gh` failing → the same rows, "GitHub not read", no "All green"; the same page without a github.com origin → this PC's rows, no GitHub row and no note
2. A `gh` that hangs, runs kept an hour ago → while it hangs, the kept rows and "GitHub not read" with that time
3. 600 runs, main's newest 50 the oldest of them, one over 30 days old → 500 and those 50 kept, that one gone; a broken file → started again
4. A rerun of a held run → its new result; a job read that fails → read again; a running push on main → in Now
5. A read that finds nothing new → `readAt` has moved on, the state is not built again; a red pull request run from a fork's branch called main → listed under its pull request, main stays green
6. Kept runs, then 300 new ones → one read of 500, all there, no note; 700 new ones → "GitHub not read from … to …", and it stays over a new server
7. 8 red jobs, one already read for `prChecks` → 5 log reads in the first round, 2 in the next, that one never again
8. Main red, then green → Done's words and Now say the same, from one kept list

checks-days:

1. Red then green tries of one story across midnight → one row in "Night to", passed, "2 tries, 1 failed"
2. Main red, a story red on one of a commit's two workflows → both in Now, not in Earlier; the failing test's lines, no passed line
3. `unapproved`, `timeout`, an unknown reason → the words and commands of value 15
4. A story red on GitHub, then every part green on this PC → still red, and it says on GitHub; then green on GitHub → passed
   - 4b (part E). A story and main red on this PC at their heads → both in Now; a new commit on each → both in Earlier, "older commit", still red, not counted as passed; a head that cannot be read → stays in Now
5. A red branch without story or open pull request → in Earlier, not in Now
6. 7 stories in a night → 5 rows and "2 more"; tries 7 and 9 hours apart across 18:00 → one group, two groups; a part with 9 runs → never "fails most"
7. `?run=` of a PC check, with part F of a GitHub run → that row open; Failed leaves out a story that passed in the end; Stop only on this PC, after one question
8. Only `plan` red, every lane skipped → red, `plan` is its red part
9. `unit.3of4` red, then all five pieces of a new split green → passed; a red part of main that is gone, then a green nightly run on the same system → not red
10. Main's reader without an answer, no red here → "GitHub not read", no "All green"; it answers green → "All green"; red on Windows → in Now, "Windows" and "not required for a merge"
11. Main's Ubuntu parts green, one Windows part red → main red, that part with its system

## Status

In `story-window-checks.md`.
