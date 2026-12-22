<!-- template: spec v4 -->
# Trickster keeps itself light (#1175)

Feature: a fast board at any project age; old texts and backups go by themselves.
Targets: docs/specs/pictures/keep-light-1.png@7401b41, docs/specs/pictures/keep-light-2.png@e5ebb7b (owner confirmed); 22-12.
Goal: the owner, 22-12: "the more data the more slower and sloppy it became"; load when needed, archive, self-maintaining.
Who: the owner, all day. Notifications: none.

## Measured
A copy of this repo's state, 22-12: 955 stories (844 done), 18,838 facts, 650 check records (121 MB), 148 branches.

| `GET /api/state` | Today | Today's code, done stories deleted | Trial of part A, all stories kept |
|---|---|---|---|
| first after the server starts | 7.7 to 8.9 s (5 runs) | 10.8 to 12.1 s (2, PC busier) | 2.7 to 3.2 s (3) |
| first after a change, a tab open | 2.1 to 2.6 s (15) | 2.1 to 3.8 s (6) | 0.55 to 0.81 s (9) |
| size | 625 KB | 93 KB | 625 KB |

**Old stories do not cause the wait.** Real dashboard log, 1,047 reads: median 1.0 s, longest 14.4 s.

| Where the time goes | First | After a change |
|---|---|---|
| Two finished Codex jobs, each cloned to answer "has it changes?" | 5.4 s | 0 |
| Specs of open stories read from git twice, 35 processes | 1.8 s | 1.7 s |
| Check records copied whole, with every test output | 0.8 s | 0.3 s |
| Tab open: every record read and hashed again | 0 | 0.7 s |

Old stories cost 532 KB per read and a 6 MB list write per change.

## Use cases
- Opens a changed board without waiting → Spec value 1
- Also with thousands of done stories → Spec value 2
- Scrolls to Done or presses "finished since you left" → Spec value 3
- Searches a story finished months ago → Spec value 4
- An old story, opened or reopened, has its texts → Spec value 6
- No hand cleanup; rollback still works → Spec value 8
- A heavier board fails a test → Spec value 10

## User journeys
First and daily:
- 1. Open the board: open stories, Done count 2. scroll down, Done loads 30 3. "Show more" loads 30 more. → test: light-board
- 1. Search an old title 2. it shows under the open matches 3. open it, its log is whole. → test: light-board
Failure and recovery:
- 1. Done or the search cannot load 2. one line says so. → test: light-board
- 1. The PC stops between archive and list write 2. the story is whole, the next run finishes it. → test: light-archive
Another person or machine:
- 1. An older version reads the list 2. an archived story shows without its log, nothing is lost. → test: light-archive
Leaving and off:
- 1. `archiveDays` is 0 2. nothing more is archived, archived stories stay readable. → test: light-archive

## Spec values
1. **Fast after a change.** No answer changes, only work:
   - the Codex runner saves `changed: true|false` in the job record when a job ends; Needs reads that. A diff that fails saves nothing; a record without the answer is read as today, once per server start. A later hand edit of the clone is not seen;
   - git's answers on a commit's specs stay in memory under its sha until no branch names it. One branch listing gives the shas for Plan and To do order. "No match" (`git grep` exit 1) is kept too, any other failure or a timeout never;
   - a kept check record drops `attempts` and the output of parts that are not red, without a deep copy;
   - the version the pages compare comes from the state cache's file stamps, not from file contents.
2. **The board gets open stories only.** `stories` in `/api/state` and the live stream holds every story not done, plus a done bigger story of a drawn row.
   - New: `doneSince` for `?since=<ms>`, and `title` on each check run. Done count: still `status.stages.done`.
3. **Done loads when seen.** `GET /api/done?since=<ms>&after=<doneAt>,<id>` gives 30 rows, newest first, and the range's total. Asked on Done coming into view, a range, "Show more" and a count change.
4. **Search finds everything.** Open stories match at once; after 200 ms `GET /api/find?q=` adds at most 6 done ones under them, by title, short title, number, kind, tag. Enter opens the first shown.
   - At most 200 characters; archive not opened.
5. **A done story's window** takes its row from a new `row` (`rowOf`) in `/api/state/story/<id>`, also for `expect`, and reads again on every `changed` message.
6. **Archive.** A story done for `archiveDays` days keeps its row in `stories.json`; its `log`, `steps` and `details` move to `<state>/archive.jsonl`, one line per story, append-only. Each line goes first to a copy, `<state>/backups/archive.jsonl`.
   - Setting: `work.profiles.<name>.archiveDays`, 14; 0 is off, else 7 to 365.
   - The row gets `archived: { at, from, bytes }`, the line's place, and `about`, the first sentence.
   - Whole stay: a story with an open bigger story, an open part, an open step, an open retro entry or a story waiting for it; punch lists; stories in the running plan.
   - `store.whole(item)` reads that one line by its place and checks its id, else searches the file, then the copy (the id's last line wins). In neither: the story says "archived text not found".
   - Late facts' or older versions' additions to the row are joined, after the archived texts.
7. **Writing to an archived story** makes it whole first, in the same write; the daily run archives it again.
   - `find(list, ref)` in `stories.js` hands every command the whole story: step, note, details, merge, resolve, reopen.
   - `store.change` also makes whole any archived row that is not done, whoever reopened it.
8. **Daily upkeep**, once a day by the watcher, also at Batch done and in `trickster cleanup`:
   - archive (value 6); update backups that lost their `backup.json` (four here, about 570 MB); saved versions (today's rule); expired runs and logs (`state.retentionDays`);
   - deletes nothing before the first `trickster cleanup` of a clone, nor with `cleanup` off; never follows a link; removes only `<time>-v<version>` names, never the one `update-in-progress.json` names;
   - holds the update's lock (`<git common dir>/trickster/update`) for the archive step and per deleted folder. Only under it does a missing `backup.json` mean broken; `trickster update` waits up to 10 s for it.
9. **Kept, so a rollback works:** the newest complete update backup; the current version, the one before and the newest 5; the list copies, as today; all facts; the archive and its copy; `stories.json.before-*.bak`.
10. **Weight limits are tests** (Weight test): bytes and work.

## Compare list
- Done filled and empty, a search result row: as today → no difference
- Done new states: none today, `keep-light-1.png` → open until built
- Search list: by number today, `keep-light-2.png` → open until built

## Screens
| State | Drawn with | Text |
|---|---|---|
| Done, first rows loading | grey blocks: number line, day, rows | none |
| Done, first rows failed | `.doc-failed`, alert icon, in place | `Could not load finished stories · Try again` |
| "Show more" loading | grey blocks for the button | none |
| "Show more" failed | the same, centred | `Could not load more stories · Try again` |
| Search, done ones loading | two grey blocks under open ones | none |
| Search, done ones failed | `.doc-failed` | `Could not search finished stories · Try again` |
| Search, no match | today's, once both succeed | `No story matches “<query>”.` |

- Title, count, range, loaded rows (and number line) stay. It and "Show more N" use the range's total; empty only after the answer. A new range is a first load; a re-read keeps as many rows, quiet if it fails.
- No "Done" search heading: rows have chips. Done matches: newest finished first.
- Patterns: still grey blocks (`dashboard-look.md`); retry where it failed (Buildkite, `ux-references.md`).

## Who reads what
| Reader | Needs archived texts? | How |
|---|---|---|
| Every command on one story, story window | one story | `find`, `store.whole` |
| Retro gather | decisions since the last retro | reads the archive only if that is over `archiveDays` ago |
| Others: planner, status, search, Done, merge gates | no | rows (with `about`) and facts |
| `story restore <copy>` | checks | a copy that names a missing line is refused |
| `doctor --restore` | yes | a done story with an archive line is marked archived again |

## When things go wrong
| Case | What holds |
|---|---|
| Two processes archive | the list's lock; the second skips |
| Crash after the archive line | row stays whole; extra line harmless |
| Half a line at the end | skipped; the next append closes it, as `appendFact` does |
| Update with upkeep | one lock: no backup holds new list with old archive |
| The archive is cut or deleted | the copy answers |
| Rollback to a version without the archive | no log for archived stories; its notes join later |

## Weight test
Fixture: 100 open and 1,000 done stories, 20,000 facts, 60 check records of 100 KB, 5 branches with specs and one without, 2 finished Codex jobs, a third without the saved answer.

| Counted | Limit |
|---|---|
| Bytes of `/api/state` | 120 KB |
| The same, 2,000 done stories | at most 1 KB more |
| Bytes of one `/api/done` answer | 30 KB |
| Git processes for specs and jobs, first read | 1 branch listing, 1 search per branch read, 1 per spec; a clone only for the third job |
| Git processes, after a change with no new commit | 1 branch listing, 0 searches, 0 file reads |
| Bytes read from unchanged check records | 0 |
| Bytes per archived story in `stories.json` | 1.5 KB on average |
| Archive bytes read to open one story | that line's bytes |

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The board answers fast (value 1): weight test; job answer; specs by commit, one branch listing; slim check records, version from stamps | 4 |
| B | Done and search load when needed (values 2 to 5): open rows, `doneSince`, run titles; Done; search; story window | 4 |
| C | Old backups go by themselves (values 8, 9): broken backups under the lock; daily run | 2 |
| D | The archive (values 6, 7): archive, copy, setting; whole reads and writes; restore, retro | 3 |

- One branch and PR, one commit a part, in order. A removes most of the wait.

## Reuse
- `rows.js:rowOf`, `shared/Skeleton.jsx`, `update-parts.js:trimVersions`, `retention.js:cleanState`, `facts.js:appendFact`.
- New: `scripts/story/archive.js`, `scripts/story/daily.js`, `scripts/dashboard/done.js`.

## Touches
**Files and callers**:
- A: `scripts/codex/jobs.js`, `scripts/story/specs.js`, `scripts/story/cli-status.js`, `scripts/lib/check-runs.js`, `scripts/dashboard/needs.js`, `scripts/dashboard/new/state.js`, `scripts/dashboard/status-band.js`, `scripts/dashboard/parts.js`, `scripts/dashboard/data.js`, `scripts/dashboard/state-cache.js`
- B: `scripts/dashboard/rows.js`, `scripts/dashboard/server.js`, `scripts/dashboard/routes.js`, `scripts/dashboard/events.js`, `scripts/dashboard/story-data.js`, `dashboard-src/shared/store.js`, `dashboard-src/board/Board.jsx`, `dashboard-src/board/Done.jsx`, `dashboard-src/board/Tools.jsx`, `dashboard-src/board/data.js`, `dashboard-src/checks/data.js`, `dashboard-src/story/Story.jsx`, both built assets
- C: `scripts/install/backup.js`, `scripts/install/update.js`, `scripts/story/cleanup.js`, `scripts/story/cleanup-kinds.js`, `scripts/story/watcher.js`
- D: `scripts/story/store.js`, `scripts/story/stories.js`, `scripts/story/cli.js`, `scripts/story/print.js`, `scripts/story/copies.js`, `scripts/story/restore.js`, `scripts/story/retro.js`, `scripts/lib/config-work.js`, `scripts/hooks/agent-verbs.js`

**Old tests**: `test/dashboard-speed-cache.test.js`, `test/journeys/fast-state.test.js`, `test/unit/dashboard-routes.test.js`, `test/unit/dashboard-new-board.test.js`, `test/dashboard/new-story-data.test.js`, `test/journeys/new-board-done.test.js`, `test/journeys/new-board-view.test.js`, `test/journeys/board-todo-orderof.test.js`, `test/specs.test.js`, `test/unit/own-cleanup.test.js`, `test/journeys/update.test.js`, `test/unit/work-profiles.test.js`
**Lanes**: dashboard, story, codex, install, lib, unit. **Build items**: 13
**In flight**: #1150 (section folders) moves Done and search: it lands first. PR 575 (#1135) moves tests.

## Alternatives and non-goals
- Not chosen: whole stories archived (titles would need a second file).
- Not included: archiving facts: stories count the lines seen (`factsSeen`).

## Threat model
- New addresses only read (row's allow list); text escaped, search not logged.
- Upkeep deletes only per value 8. Security review: parts C, D.

## Design probe
Uncovered: searching old logs → Not included
General form: a row for everyone, long texts on request.
Wins: every page faster.
Cost: one large PR.
Changeability: moved fields are one list in `archive.js`; limits in one test.

## Rollout
No migration: older versions keep unknown fields. First daily run: about 200 stories move here. Undo: `archiveDays` 0 or rollback.

## Contract
Added: every new name in the Spec values, two lines of `trickster cleanup`. Agents may not write the archive or its copy (`agent-verbs.js`); later migrations of `log`, `steps`, `details` cover the archive too. Changed: `stories` in `/api/state` (value 2).

## Test plan
Journey light-weight (`test/dashboard/light-weight.test.js`): every row of the Weight test; Needs (also for the third job), Plan and To do order equal before and after part A.
Journey light-board (`test/dashboard/light-board.test.js`):
  1. first page without done rows, count shown; Done in view → 30 rows; "Show more" → 60, none twice
  2. a story finishes while Done is open → it leaves its column, count and list follow
  3. search finds an archived title; a failed read → Try again; an old `/story/<id>` opens and follows a note added elsewhere
Journey light-archive (`test/story/light-archive.test.js`):
  1. at the limit → moved; every "stays whole" case → not
  2. show, log, window, step, new details, merge and reopen lose no text
  3. Race: two runs at once → one line, one flag; a note during a run is kept
  4. a stop after the append, a torn line, an older version writing, a restored copy, a deleted archive → no text lost
Journey light-upkeep (`test/story/light-upkeep.test.js`):
  1. broken backups go; the newest complete, a running update's and a linked one stay; rollback still works
  2. first run of a clone, `cleanup` off, update lock held → nothing deleted; an update during upkeep waits, then runs; twice in a day → one run

## Decisions
Orchestrator, 22-12, on the owner's "you decide":
- Archive built last, at 14 days. Owner knows: no speed gain today (list 6.2 to 5.2 MB).
- Search: open matches first, done ones under them.

## Critique
Critic: 1175-spec-reviewer at 168292d2, 8 findings
- 1 taken, but a page read never saves the answer → value 1.
- 2 taken; join stays for late facts, older versions → values 6, 7.
- 3 declined: one story, one PR (owner's rule). 23 items joined to 13 → Parts.
- 4 taken → values 6, 9, Contract.
- 5 taken for window, declined for agents strip: `scripts/dashboard/data.js:46` leaves out agents of done stories → value 5.
- 6 taken → value 8.
- 7 taken → value 1, Weight test.
- 8 taken → Compare list, Screens.

Draft read: ux-reviewer 22-12 at 01779bda4ef536a6c55489a009dd3da1d565ba2d
Owner: agreed 22-12, values f9e61cbc, main 87da31109

## Status
Drafted 22-12 on 87da3110; only part A tried, in a copy.
