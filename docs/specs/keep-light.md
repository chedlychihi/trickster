<!-- template: spec v4 -->
# Trickster keeps itself light (#1175)

Feature: a fast board however old the project is; old texts and backups go by themselves.
Targets: none yet; two pictures are needed (Screens).
Goal: the owner, 22-12: "the more data the more slower and sloppy it became"; load when needed, archive, self-maintaining.
Who: the owner, all day; every command that reads the story list. Notifications: none.

## Measured
Throwaway copy of this repository's state, 22-12: 955 stories (844 done), 18,838 facts, 650 check records (121 MB), 148 branches. Real HTTP requests on a free port.

| `GET /api/state` | Today | Today's code, done stories deleted | Trial of part A, all stories kept |
|---|---|---|---|
| first after the server starts | 7.7 to 8.9 s (5 runs) | 10.8 to 12.1 s (2, PC busier) | 2.7 to 3.2 s (3) |
| first after a change, a tab open | 2.1 to 2.6 s (15) | 2.1 to 3.8 s (6) | 0.55 to 0.81 s (9) |
| the next one | 0.10 to 0.15 s | 0.08 to 0.44 s | 0.11 to 0.16 s |
| size | 625 KB | 93 KB | 625 KB |

**The amount of old stories does not cause the wait.** In the real dashboard's log, 1,047 reads: median 1.0 s, one in ten over 3.5 s, the longest 14.4 s.

| Where the time goes | First | After a change |
|---|---|---|
| Two finished Codex jobs: git clones each one to answer "has it changes?" | 5.4 s | 0 |
| Spec files of open stories read from git, twice, 35 git processes | 1.8 s | 1.7 s |
| Check records copied whole, with every test output | 0.8 s | 0.3 s |
| With a tab open: every record read and hashed again to say "changed" | 0 | 0.7 s |
| All stories and facts: read, history, rows, JSON | 0.2 s | 0.15 s |

- The reported 7.3 s fits a first read after a server start. A plain change on a busy PC took up to 4.9 s.
- What old stories cost: 532 KB per read, and a 6 MB list written and copied on every change.

## Use cases
- The owner opens the board after a change and does not wait → Spec value 1
- The owner opens the board of a project with thousands of done stories → Spec value 2
- The owner scrolls to Done, or presses "finished since you left" → Spec value 3
- The owner searches a story finished months ago → Spec value 4
- Anyone opens or reopens an old story: all its texts are there → Spec value 6
- The owner never cleans up by hand; a rollback still works → Spec value 8
- A builder makes the board heavy again: a test fails → Spec value 10

## User journeys
First and daily:
- 1. Open the board: open stories and the Done count 2. scroll down, Done loads 30 3. "Show more" loads 30 more. → test: light-board
- 1. Search a word of an old title 2. it shows under the open matches 3. open it, its log is whole. → test: light-board
Failure and recovery:
- 1. Done or the search cannot load 2. one line says so. → test: light-board
- 1. The PC stops between the archive and the list write 2. the story is still whole, the next run finishes it. → test: light-archive
Another person or machine:
- 1. An older version reads the list 2. an archived story shows without its log, nothing is lost. → test: light-archive
Leaving and off:
- 1. `archiveDays` is 0 2. nothing more is archived, archived stories stay readable. → test: light-archive

## Spec values
1. **Fast after a change.** No answer changes, only the work behind it:
   - the Codex runner saves `changed: true|false` in the job record when a job ends; Needs reads that. A record without it counts as changed, as an unreadable one does today;
   - what git says about a commit's specs is kept in memory under the commit's sha, dropped when no branch names it; a failed or timed-out read is never kept. One branch listing serves the Plan and the To do order;
   - a kept check record drops `attempts` and the output of parts that are not red; a caller gets the kept texts, not a deep copy;
   - the version the pages compare comes from the file stamps the state cache already took, not from file contents.
2. **The board gets open stories only.** `stories` in `/api/state` and in the live stream holds every story that is not done, plus a done bigger story of a drawn row.
   - New: `doneSince` for `?since=<ms>`, and `title` on each check run. The Done count stays `status.stages.done`.
3. **Done loads when seen.** `GET /api/done?since=<ms>&after=<doneAt>,<id>` gives 30 rows, newest first, and the range's total. The page asks when Done comes into view, on the jump link, a range or "Show more", and again when the count changes.
4. **Search finds everything.** Open stories match at once in the page; after 200 ms `GET /api/find?q=` adds at most 6 done ones by title, short title, number, kind and tag.
   - At most 200 characters; the archive is not opened, since titles stay in the list.
5. **A done story's window** takes its row from `/api/state/story/<id>`.
6. **Archive.** A story done for `archiveDays` days keeps its row in `stories.json`; its `log`, `steps` and `details` move to `<state>/archive.jsonl`, one line per story, only ever appended.
   - The row gets `archived: { at, from, bytes }`, the line's place, and `about`, the first sentence.
   - Whole stay: a story with an open bigger story, an open part, an open step, an open retro entry or a story waiting for it; punch lists; stories in the running plan.
   - `store.whole(item)` reads that one line by its place and checks its id, else searches the file (the id's last line wins). No line: the story says "archived text not found".
   - It joins archived log and steps first, then newer ones.
7. **Writing to an archived story.** A note or a late fact is added to the row; the next daily run archives it again, whole. A story whose Done is taken back (any way of reopening) becomes whole in the same write.
8. **Daily upkeep**, once in 24 hours by the watcher, also at Batch done and in `trickster cleanup`:
   - archive (value 6); update backups that lost their `backup.json` (four here, about 570 MB: an earlier removal stopped halfway and nothing sees them since); saved versions (today's rule, plus none younger than 24 hours); expired runs and logs (`state.retentionDays`);
   - deletes nothing before the first `trickster cleanup` of a clone, nor with `cleanup` off; never follows a link; removes only names of the form `<time>-v<version>`, never the one `update-in-progress.json` names.
9. **Kept, so a rollback works:** the newest complete update backup, the current version, the one before and the newest 5; the last 50 list copies and 14 daily ones; all facts; `stories.json.before-*.bak`.
10. **Weight limits are tests** (Weight test), counted in bytes and work.

## Screens
| Screen | Change | Picture needed |
|---|---|---|
| Board, Done | filled: none; new: loading and "could not load, Try again" | `docs/specs/pictures/keep-light-1.png` |
| Board, search results | done matches under the open ones (today by number, mixed); new: loading, failed | `docs/specs/pictures/keep-light-2.png` |
| Story window, Plan, Checks | none | none |

## Who reads what
| Reader | Needs archived texts? | How |
|---|---|---|
| Planner, estimates, tracks, drift, needs, status, numbers | no | rows and facts |
| Parents, parts, waits, duplicates, old links, chat titles | title, state, PR | the row |
| Search, Done | title, `about` | the row |
| `story show`, `story log`, story window (its decisions too) | one story | `store.whole` |
| Reopen, undo | one story | inside the write (value 7) |
| Retro gather | decisions since the last retro | reads the archive once, only when that is longer ago than `archiveDays` |
| Catch-up ("while you were away") | no | facts and logs since you left, normally newer than `archiveDays` |
| Merge gates, verdicts, history | no | facts, never archived |
| `story restore <copy>` | checks | a copy naming a missing archive line is refused, with the story's number |
| `doctor --restore` | yes | rebuilds rows from facts; a done story with an archive line is marked archived again |

## When things go wrong
| Case | What holds |
|---|---|
| Two processes archive or write | both work under the list's lock; the second finds `archived` and skips |
| Crash after the archive line, or a reader at that moment | the row is still whole; the extra line is harmless, the last one wins |
| Half a line at the end | the next append closes it first, as `appendFact` does; it is skipped |
| Update and upkeep together | upkeep needs the update's lock, else tries next time: no backup holds a new list with an old archive |
| Migration | none, no format change: an older version keeps unknown fields |
| Rollback to a version without the archive | reads the rows, shows no log for archived stories, may add notes; the newer version puts them together again |

## Settings
| Setting | Default | Where |
|---|---|---|
| `archiveDays`: 0 off, else 7 to 365 | 14 (question 1) | `work.profiles.<name>`, beside `cleanup` |
| `cleanup`, `state.retentionDays` | as today: `on`, 30 | unchanged |

Page size, the 24 hours and the kept counts are fixed.

## Weight test
Fixture: 100 open and 1,000 done stories, 20,000 facts, 60 check records with 100 KB of output each, 5 branches with specs, 2 finished Codex jobs.

| Counted | Limit |
|---|---|
| Bytes of `/api/state` | 120 KB |
| The same, 2,000 done stories | at most 1 KB more |
| Bytes of one `/api/done` answer | 30 KB |
| Git processes for specs and jobs, first read | 1 branch listing, 1 search per branch read, 1 per spec; no clone |
| Git processes, after a change with no new commit | 1 branch listing, 0 searches, 0 file reads |
| Bytes read from unchanged check records | 0 |
| Bytes per archived story in `stories.json` | 1.5 KB on average |
| Archive bytes read to open one story | that line's bytes |

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The board answers fast (value 1) | 6 |
| B | Done and search load when needed (values 2 to 5) | 7 |
| C | Old backups go by themselves (values 8, 9) | 4 |
| D | The archive (values 6, 7) | 6 |

- A: weight test; job answer; specs by commit; one branch listing; slim records; version from stamps.
- B: open rows; `doneSince`, run titles; `/api/done`; `/api/find`; Done; search; story window.
- C: broken backups; daily run; saved versions; printed lines. D: write; `store.whole`; reopen; restore; readers; setting.
- One branch, one PR, this order. A alone removes most of the wait.

## Reuse
- `state-cache.js:signature`, `specs.js:specSources`, `rows.js:rowOf`, `shared/Skeleton.jsx`, `cleanup-kinds.js`, `update-parts.js:trimVersions`, `retention.js:cleanState`, `facts.js:appendFact`.
- New: `scripts/story/archive.js`, `scripts/story/daily.js`, `scripts/dashboard/done.js`.

## Touches
**Files and callers**:
- A: `scripts/codex/jobs.js`, `scripts/story/specs.js`, `scripts/story/cli-status.js`, `scripts/lib/check-runs.js`, `scripts/dashboard/needs.js`, `scripts/dashboard/new/state.js`, `scripts/dashboard/status-band.js`, `scripts/dashboard/parts.js`, `scripts/dashboard/state-cache.js`
- B: `scripts/dashboard/rows.js`, `scripts/dashboard/server.js`, `scripts/dashboard/routes.js`, `scripts/dashboard/events.js`, `scripts/dashboard/story-data.js`, `dashboard-src/shared/store.js`, `dashboard-src/board/Board.jsx`, `dashboard-src/board/Done.jsx`, `dashboard-src/board/Tools.jsx`, `dashboard-src/board/data.js`, `dashboard-src/checks/data.js`, `dashboard-src/story/Story.jsx`, both built assets
- C: `scripts/install/backup.js`, `scripts/story/cleanup.js`, `scripts/story/cleanup-kinds.js`, `scripts/story/watcher.js`
- D: `scripts/story/store.js`, `scripts/story/cli.js`, `scripts/story/print.js`, `scripts/story/copies.js`, `scripts/story/restore.js`, `scripts/story/retro.js`, `scripts/lib/config-work.js`, `scripts/hooks/agent-verbs.js`

**Old tests**: `test/dashboard-speed-cache.test.js`, `test/journeys/fast-state.test.js`, `test/unit/dashboard-routes.test.js`, `test/unit/dashboard-new-board.test.js`, `test/dashboard/new-story-data.test.js`, `test/journeys/new-board-done.test.js`, `test/journeys/new-board-view.test.js`, `test/journeys/board-todo-orderof.test.js`, `test/specs.test.js`, `test/unit/own-cleanup.test.js`, `test/journeys/update.test.js`, `test/unit/work-profiles.test.js`
**Lanes**: dashboard, story, codex, install, lib, unit. **Build items**: 23
**In flight**: #1150 (section folders) moves Done and search into their own folders: it lands first. PR 575 (#1135) moves tests: the later one merges main.

## Alternatives and non-goals
- Not chosen: whole stories in the archive. Every reader of titles and parents would need a second file.
- Not included: archiving facts: each story counts the lines it has seen (`factsSeen`), and appends take no lock. They cost 45 ms today; look again near 100,000 lines.

## Threat model
- The new addresses only read, through the row's allow list; every shown text is escaped, a search text is not logged.
- Upkeep deletes: name form, real parent folder, no links. The security reviewer reads parts C and D.

## Design probe
Uncovered: a search in old logs → Not included
General form: a row for everyone, long texts on request.
Wins: every page gets faster.
Cost: one PR, two pictures.
Changeability: what moves is one list of field names in `archive.js`; limits stand in one test.

## Rollout
No migration. At 14 days the first daily run moves about 200 stories here. Undo: `archiveDays` 0, or roll back.

## Contract
Added: every new name in the Spec values and Settings, two lines of `trickster cleanup`. Changed: `stories` in `/api/state` no longer holds all done stories.

## Test plan
Journey light-weight (`test/dashboard/light-weight.test.js`): every row of the Weight test; Needs, Plan and To do order equal before and after part A.
Journey light-board (`test/dashboard/light-board.test.js`):
  1. first page without done rows, count shown; Done in view → 30 rows; "Show more" → 60, none twice
  2. a story finishes while Done is open → it leaves its column, count and list follow
  3. search finds an archived title; a failed read → Try again; an old `/story/<id>` opens
Journey light-archive (`test/story/light-archive.test.js`):
  1. at the limit → moved; every "stays whole" case → not
  2. show, log, window and reopen give the same texts as before
  3. Race: two runs at once → one line, one flag; a note during a run is kept
  4. a stop after the append, a torn line, an older version writing, a restored copy → no text lost
Journey light-upkeep (`test/story/light-upkeep.test.js`):
  1. broken backups go; the newest complete, a running update's and a linked one stay; rollback still works
  2. first run of a clone, `cleanup` off, update lock held → nothing deleted; twice in a day → one run

## Open questions
1. The archive gives no speed today: at 14 days the list goes from 6.2 to 5.2 MB, at 30 days nothing moves yet (the oldest is 28 days old).
   It stops growth: 34 stories come in a day.
   - (Recommended) build it last, at 14 days: two weekly retros still see whole stories.
   - Build it last, at 30 days.
   - Leave part D out until the list is over 20 MB.
2. Search order: (Recommended) open matches first, done ones under them; or one list by number, which appears only after the server answers.

## Critique
Not run yet.

## Status
Drafted 22-12 on main 87da3110; part A tried in a throwaway copy only. Next: critic, two pictures, Q&A.
