<!-- template: spec v4 -->
# Trickster keeps itself light (#1175)

Feature: a fast board at any project age; old texts and backups go by themselves.
Targets: docs/specs/pictures/keep-light-1.png@7401b41, docs/specs/pictures/keep-light-2.png@e5ebb7b (owner confirmed); 22-12.
Goal: the owner, 22-12: "the more data the more slower and sloppy it became".
Who: the owner, all day. Notifications: none.

## Measured
A copy of this repo's state, 22-12: 964 stories (866 done), 19,656 facts, 650 check records (119 MB), 164 branches. Times: at 955 stories.

| `GET /api/state` | Today | Today's code, done stories deleted | Trial of part A, all stories kept |
|---|---|---|---|
| first after the server starts | 7.7 to 8.9 s | 10.8 to 12.1 s (busier) | 2.7 to 3.2 s |
| first after a change, a tab open | 2.1 to 2.6 s | 2.1 to 3.8 s | 0.55 to 0.81 s |
| size | 621 KB | 79 KB | 621 KB |

**Old stories do not cause the wait.**

| Where the time goes | First | After a change |
|---|---|---|
| Two finished Codex jobs, each cloned to answer "has it changes?" | 5.4 s | 0 |
| Specs of open stories read from git twice, 35 processes | 1.8 s | 1.7 s |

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
2. **The board gets open stories only.** `stories` in `/api/state` and the live stream holds every story not done, plus a done bigger story of a drawn row, with those between, and the done stories a project's stage after Merge draws (`placed`).
   - New: `doneSince` for `?since=<ms>`; `title` and `short` on each check run (its story by id, else by branch). Done count: still `status.stages.done`.
   - New: `row` (`id`, `title`, `short`, `link`) on a `needsList` entry of a done story (Drift's "Merged, but not done"); `needsOf` and `driftOf` fall back to it.
3. **Done loads when seen.** `GET /api/done?since=<ms>&after=<doneAt>,<id>` gives 30 rows, newest first, and the range's total: `{ rows, total }`. Asked on Done coming into view, a range, "Show more" and a count change.
   - Finish time: `doneAt`, else `resolution.at`; a story with neither stands last.
4. **Search finds everything.** Open stories match at once; after 200 ms `GET /api/find?q=` adds at most 6 done ones under them, by title, short title, number, kind, tag. Enter opens the first shown.
   - Answer: `{ rows }`. Text over 200 characters is cut there; archive not opened.
5. **A done story's window** takes its row from a new `row` (`rowOf`) in `/api/state/story/<id>`, also for `expect`, and reads again on every `changed` message.
6. **Archive.** A story done for `archiveDays` days keeps its row in `stories.json`; its `log`, `steps` and `details` move to `<state>/archive.jsonl`, one line per story, append-only. Each line goes first to a copy, `<state>/backups/archive.jsonl`.
   - Setting: `work.profiles.<name>.archiveDays`, 14; 0 is off, else 7 to 365.
   - The row gets `archived: { at, from, bytes, names }`: the line's place, and the spec files and issue numbers the moved texts name; `progress`; and `gist`, the details' first sentence. `rowOf` uses `gist` when there is no `about`, the user's own line, which stays.
   - Whole stay: a story with an open bigger story, an open part, an open step, an open retro entry or a story waiting for it; punch lists; stories in the running plan or without a finish time (value 3); a wont-do idea of learn, for 30 days (`learn-apply.js`).
   - `store.whole(item)` reads that one line by its place and checks its id, else searches the file, then the copy (the id's last line wins). In neither: the story says "archived text not found", keeps its mark and is not archived again.
   - Late facts' or older versions' additions to the row are joined, after the archived texts. An archive line always holds the whole story: old texts and additions.
7. **Writing to an archived story** makes it whole first, in the same write; the daily run archives it again.
   - `find(list, ref)` in `stories.js` hands every command the whole story: step, note, details, merge, resolve, reopen.
   - `store.change` also makes whole any archived row that is not done, whoever reopened it.
   - Joining: a step id appears once, the row's wins; a text already in the archive is dropped.
8. **Daily upkeep**, once a day by the watcher, also at Batch done and in `trickster cleanup`:
   - archive (value 6); update backups that lost their `backup.json` (four here, about 570 MB); saved versions and expired runs and logs (`cleanup-kinds.js`, today's rules);
   - deletes nothing before the first `trickster cleanup` of a clone, nor with `cleanup` off (the archive only moves texts, so it runs then too; its own switch is `archiveDays` 0); never follows a link; removes only `<time>-v<version>` names, never the one `update-in-progress.json` names;
   - holds the update's lock (`<git common dir>/trickster/update`) for the archive step and per deleted folder. Only under it does a missing `backup.json` mean broken; `trickster update` waits up to 10 s for it;
   - deletes no backup unless a complete one exists. An unreadable `backup.json` is not complete, and not lost: that backup stays.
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

- Title, count, range, loaded rows, number line stay. Count and "Show more N" use the range's total; empty only after the answer. A new range is a first load; a re-read keeps as many rows, quiet if it fails.
- Done matches: newest finished first.

## Who reads what
| Reader | Needs archived texts? | How |
|---|---|---|
| Every command on one story, story window | one story | `find`, `store.whole` |
| Retro gather | decisions since the last retro | reads the archive only if that is over `archiveDays` ago |
| `documents.js`, `specs-done.js`, `issue-intake.js` | spec and issue names | the row's `names` |
| Others: planner, status, search, Done, merge gates, project pages | no; learn: value 6 | rows and facts |
| `story restore <copy>` | checks | a copy that names a missing line is refused |
| `doctor --restore` | yes | a done story with an archive line is marked archived again |

## When things go wrong
| Case | What holds |
|---|---|
| Two archivers at once | the list's lock: the second skips, no text lost |
| Update with upkeep | one lock: no backup holds new list with old archive |
| Half a line at the end | skipped; the next append closes it, as `appendFact` does |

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
| A | The board answers fast (value 1): weight test; jobs; specs; check records | 4 |
| B | Done and search load when needed (values 2 to 5): open rows; Done; search; window | 4 |
| C | Old backups go by themselves (values 8, 9): broken backups; daily run | 2 |
| D | The archive (values 6, 7): archive, copy, setting; whole reads and writes; restore, retro | 3 |

## Reuse
- `rows.js:rowOf`, `shared/Skeleton.jsx`, `update-parts.js:trimVersions`, `retention.js:cleanState`, `facts.js:appendFact`.
- New: `scripts/story/archive.js`, `scripts/story/daily.js`, `scripts/dashboard/done.js`.

## Touches
**Files and callers**:
- A: `scripts/codex/jobs.js`, `scripts/story/specs.js`, `scripts/story/cli-status.js`, `scripts/lib/check-runs.js`, `scripts/dashboard/needs.js`, `scripts/dashboard/new/state.js`, `scripts/dashboard/status-band.js`, `scripts/dashboard/parts.js`, `scripts/dashboard/data.js`, `scripts/dashboard/state-cache.js`
- B: A's `needs.js` and `state.js`, `scripts/dashboard/rows.js`, `scripts/dashboard/server.js`, `scripts/dashboard/routes.js`, `scripts/dashboard/events.js`, `scripts/dashboard/story-data.js`, `dashboard-src/shared/store.js`, `dashboard-src/board/Board.jsx`, `dashboard-src/board/done/`, `dashboard-src/board/tools/`, `dashboard-src/board/plan/plan.css` and `dashboard-src/shared/parts.css` (`.doc-failed` moves), `dashboard-src/board/data.js`, `dashboard-src/checks/data.js`, `dashboard-src/story/Story.jsx`, both built assets, `docs/rules/dashboard-look.md`
- C: `scripts/install/backup.js`, `scripts/install/update.js`, `scripts/story/cleanup.js`, `scripts/story/cleanup-kinds.js`, `scripts/story/watcher.js`
- D: `scripts/story/store.js`, `scripts/story/stories.js`, `scripts/story/cli.js`, `scripts/story/print.js`, `scripts/story/copies.js`, `scripts/story/restore.js`, `scripts/story/retro.js`, `scripts/lib/config-work.js`, `scripts/hooks/agent-verbs.js`, `scripts/checks/specs-done.js`, `scripts/story/issue-intake.js`

**Old tests**: `test/dashboard/dashboard-speed-cache.test.js`, `test/lib/fast-state.test.js`, `test/unit/dashboard-routes.test.js`, `test/unit/dashboard-new-board.test.js`, `test/dashboard/new-story-data.test.js`, `test/dashboard/new-board-done.test.js`, `test/dashboard/new-board-view.test.js`, `test/dashboard/board-todo-orderof.test.js`, `test/unit/specs.test.js`, `test/unit/own-cleanup.test.js`, `test/install/update.test.js`, `test/unit/work-profiles.test.js`
**Lanes**: dashboard, story, codex, install, lib, unit. **Build items**: 13
**In flight**: #895 shares `jobs.js`, `specs.js`; #1172 `update.js`, `update.test.js`, `specs.test.js`.

## Alternatives and non-goals
- Not included: archiving facts: stories count the lines seen (`factsSeen`).

## Threat model
- New addresses only read (row's allow list); text escaped, search not logged.
- Security review: parts C, D.

## Design probe
Uncovered: searching old logs → Not included
General form: a row for everyone, long texts on request.
Wins: every page faster.
Cost: one large PR, one commit a part, in order.
Changeability: moved fields are one list in `archive.js`; limits in one test.

## Rollout
No migration: older versions keep unknown fields. Undo: `archiveDays` 0 or rollback.

## Contract
Added: every new name in the Spec values, two lines of `trickster cleanup`. Agents may not write the archive or its copy (`agent-verbs.js`); later migrations of `log`, `steps`, `details` cover the archive too. Changed: `stories` in `/api/state` (value 2).

## Test plan
Journey light-weight (`test/dashboard/light-weight.test.js`): every row of the Weight test; Needs (also for the third job), Plan and To do order equal before and after part A.
Journey light-board (`test/dashboard/light-board.test.js`):
  1. first page without done rows, count shown; Done in view → 30 rows; "Show more" → 60, none twice
  2. a story finishes while Done is open → it leaves its column, count and list follow
  3. search finds an archived title; a failed read → Try again; an old `/story/<id>` opens and follows a note added elsewhere
  4. Drift titles and PR, check names, tracks, Done tile, grouping, a column after Merge: as before
Journey light-archive (`test/story/light-archive.test.js`):
  1. at the limit → moved; every "stays whole" case → not
  2. show, log, window, step, new details, merge and reopen lose no text; documents keep their story
  3. Race: two runs at once → one line, one flag; a note during a run is kept
  4. a stop after the append, a torn line, an older version writing, a restored copy, a deleted archive → no text lost
  5. late additions, archived again → one line holds all; text not found → mark stays, no new line
  6. a step id or text in both → once, the row's step; `about`, `progress` stay
Journey light-upkeep (`test/story/light-upkeep.test.js`):
  1. broken backups go; the newest complete, a running update's, a linked one and one with an unreadable `backup.json` stay; no complete one → none deleted; rollback still works
  2. first run of a clone, `cleanup` off, update lock held → nothing deleted; an update during upkeep waits, then runs; twice in a day → one run

## Decisions
Orchestrator, 22-12, on the owner's "you decide": archive last, at 14 days (owner knows: no speed gain); open matches first; finish time, column after Merge.

## Critique
Critic: 1175-spec-reviewer at 168292d2, 8 findings
- 1 taken, but a page read never saves the answer → value 1.
- 2 taken; join stays for late facts, older versions → values 6, 7.
- 3 declined: one story, one PR (owner's rule). 23 items joined to 13 → Parts.
- 4 taken → values 6, 9, Contract.
- 5 taken for window, declined for agents strip: `scripts/dashboard/data.js:47` leaves out agents of done stories → value 5.
- 6 taken → value 8.
- 7 taken → value 1, Weight test.
- 8 taken → Compare list, Screens.

Critic at 8b41d705, 6 findings
- 1 taken: `gist`, never `about` → value 6.
- 2 taken: a line holds the whole story; text not found keeps the mark → value 6, light-archive 5.
- 3 taken: a step id and a text once → value 7, light-archive 6.
- 4 taken: learn's wont-do ideas stay whole 30 days → value 6, Who reads what.
- 5 taken: the row keeps `progress` → value 6, light-archive 6.
- 6 taken: no deletion without a complete backup; unreadable is not lost → value 8, light-upkeep 1.

Draft read: ux-reviewer 22-12 at 01779bda4ef536a6c55489a009dd3da1d565ba2d
Owner: recommended answers, unattended 22-12, values a40fffff, main 519d15f47

## Status
Drafted 22-12 on 87da3110. Tests written 22-12: board a5604376, archive and backups a966d2a8. Built 22-12: parts A to D on branch docs/a-1175-keep-light; next: review and merge.
