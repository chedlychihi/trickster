<!-- template: spec v4 -->
# The dashboard server answers at once (#1412)

Feature: A dashboard server that stays free to answer
Goal: the Board takes seconds to open and shows news late, because its server is busy checking and rebuilding.
Concepts: problem event loop blocking; design none known; implementation cache invalidation by file stamps; code `signature` (`scripts/dashboard/state-cache.js`), `recordOf` (`scripts/lib/check-runs.js`)
What it is: The server does far less work to notice a change, so the Board opens fast and shows changes at once.
Why: With one page open the server is blocked more than half of the time.
How it works for you: Nothing to do. The Board opens and updates, with the same content as today.
What changes: No long waits; a new change shows within 2 seconds.
Who: everyone with a dashboard open, all day.
Use case: the owner opens the Board while agents work and reads the current state without waiting.
Flow:
  1. The owner opens the Board → it is drawn without a wait of seconds; a new record shows within 2 seconds.
Who can do what: no change; reads and keyed writes stay as they are.
Created / changed: memory of the server process only; nothing new on disk.
Ends / cleanup: nothing new to end; no new timer or job.
Settings: none
Notifications: none
Reuse: extends `signature` (`state-cache.js`) and its 60 s age limit; `headsSignature` (`branch-heads.js`) gains the remote refs; `specSources`'s `memo` (`scripts/story/specs.js`) is kept longer; `profile` (`scripts/story/handoff-folder.js`) drops its 2 s map; `quietMinutes` (`scripts/dashboard/numbers.js`) already keeps a setting until its files change; `localFacts` (`scripts/story/tracks.js`) gets a pure mapping beside it. New: `keptSettings(root)` in `scripts/lib/workflow-mode.js`.
Not included: a worker thread; file watching; a faster story list format; any screen change.
Open questions: none: longest block under 500 ms now, no worker thread.

## Root cause

Measured 26-12 on this clone's data (1184 stories, 25973 facts), code of `f47d7d2de`, own server on port 8461, one live stream, `/api/state` every 5 s, 60 s. A game was running, so seconds are inflated; counts are not.

| Measure | Value |
|---|---|
| Server blocked (timer late by over 50 ms) | 59 % of the time |
| Blocks over 100 ms; longest | 49; 2.3 s |
| `/api/state` answer | 0.17 to 2.9 s |
| `statSync` calls | 153666 (about 2500 a second) |
| Processor time | 16 s of 60 |
| State rebuilds | 16, 7.6 s in all, longest 1.1 s |

| Cost (CPU profile, 60 s; rows overlap) | Time | Why |
|---|---|---|
| The change check, `signature` | 13.6 s | runs before each rebuild, again for `before`, again in `versionIn` |
| in it: one stat per record file | 6.0 s | 1685 stats a call, 70 to 200 ms: 699 checks, 283 codex, 352 cards, 454 handoffs; almost all unchanged |
| in it: listing reports | 6.3 s | mostly a `git config` process: `handoffDir` asks for the profile name, kept only 2 s (`handoff-folder.js`) |
| The Plan numbers, `planData` | 8.0 s | `specSources` starts `git for-each-ref` and `grep` (3.8 s), `settingsOf` starts `git config` (1.2 s), though no ref or setting changed |
| `readState` | 6.9 s | parses `stories.json` (6.7 MB), facts (5.3 MB) and runs (4.6 MB) again |

- All of it is synchronous on the one thread that answers pages (`events.js` `tick`, `server.js` `read`).
- One rebuild with its `/api/state` draw reads `stories.json` 3 times, facts 3 times, runs twice (counted per `readFileSync`).
- Cards (352 files, 15 ms) and Codex jobs (3 ms) are read again too, but cost little: not worth a cache.
- Something changed in 23 of 60 seconds (agents at work), so rebuilds are normal; the check runs every second whether or not.
- The first report (row 1 of the board search of 26-12) named the stats and the rebuild; the `git` processes are a third cause.

## Improve

| Way | Gain | Cost and risk | Choice |
|---|---|---|---|
| One stamp per record folder; the existing 60 s age limit as the net | about 1700 stats become one per folder and per report | a record rewritten in place shows within 60 s | taken |
| Keep what did not change (profile name, clone settings, git answers) | no `git` process in an unchanged state | keys must name what the answer depends on | taken |
| File watching (`fs.watch`) with a slow full check | sees in-place writes at once | misses events on overflow, network and synced folders; many watched folders; the server's own log and lock files wake it; needs a net anyway | not taken |
| Rebuild on a worker thread | blocks near zero | the state holds functions and every route reads it directly: a rewrite; no processor time saved | not taken |
| Check less often (every 5 s) | fewer stats | breaks "shows within 2 s" | dropped |

Targets, on this data with the measure above:

1. Pass condition. Nothing changed: no block over 100 ms, and no `git` process started.
2. Pass condition. A change: shown within 2 s (the exceptions: the note under Fix).
3. Measured result. While agents work: longest block under 500 ms, server blocked under 15 % of the time. Missed: report it and file the next step; this story does not grow.

"No block over 100 ms" after a change is not reachable this way: `store.read` alone took 100 to 230 ms. Whether the three targets are reached is not tried.

## Fix

1. **Folder stamps.** `signature` takes one stamp per record folder (`checks`, `codex`, `cards`, `handoffs`) instead of one per file. On this PC's disk a create, delete and rename-over move the folder's time; a rewrite in place does not (tried). `writeJson` writes by rename (`scripts/lib/artifacts.js`).
2. **Signature reused.** `state-cache.js` `get` uses the signature it just computed as `before`.
3. **Kept settings.** One function `keptSettings(root)` in `scripts/lib/workflow-mode.js` keeps this clone's settings while the git `config` in the git common folder keeps its stamp, at most 60 s (the net for a global git setting). The stamp is taken before the read. `handoff-folder.js` `profile` and `status-band.js` `planOf` use it; `cli-status.js` `build` takes it from its `snapshot` and falls back to `settingsOf`. The 2 s map in `handoff-folder.js` goes; the comment "never shared with the next question" on `settingsOf` changes.
4. **Kept branch list.** `planOf` keeps the `memo` for `specSources` while the heads signature (local heads, remote refs, `packed-refs`) stays the same, at most 60 s (reftable repositories have no such files). A fetch that moves a remote ref causes a rebuild: accepted.
5. **No repeated reads.** `planOf` uses `state.list` instead of reading the store (`status-band.js` line 96) and passes the list, facts and checks into `build`'s snapshot. Facts go through a pure mapping function in `tracks.js` with the story-number mapping; `localFacts(store)` stays.

Note, no build item: the net for a missed change is the existing age limit. A json record rewritten in place, or a disk that moves no folder time, shows within 60 s (`state-cache.js` `MAX_AGE_MS`, `get` rebuilds past it). Reports stay stamped per file (`listReports`), because `.md` hand-offs are edited in place: they show at the next tick.

Unchanged: one server per clone, the 1 s gap, the 60 s age limit, the drop of the cache around a POST, every page's data.

## Use cases

- The owner wants current news when agents work -> Spec value 1
- The owner wants the Board at once when opening it -> Spec value 2
- A reader wants an edited report to appear when a tool rewrote it in place -> Spec value 3

## User journeys

First and daily:
- 1. open the Board 2. a record is added → shown within 2 s → test: change shows
Failure and recovery: a change that moves no folder time shows within 60 s → test: missed change
Another person or machine: none: each clone runs its own server
Leaving and off: none: no new timer or job is started

## Parts

| Part | One concern | Build items |
|---|---|---|
| Change check | folder stamps, the signature reused as `before` | 2 |
| Kept answers | kept settings, kept branch list, no repeated reads | 3 |

## Spec values

1. The Board shows changes at once.
2. The Board opens fast.
3. Every page shows the same data as today.

## Critique

- 1: The 30 s background check repeats the 60 s age limit: dropped, with its timer and test → Spec value 3
- 2: Reports must stay stamped per file, `.md` hand-offs are edited in place → Spec value 3
- 3: Profile name and clone settings need one rule that works from a worktree and needs no dashboard code → Spec value 1
- 4: The cost test must compare counts, never seconds → Spec value 2
- 5: The Plan reads facts and check records a second time → Spec value 2
- 6: Which targets must pass: 1 and 2; 3 is measured, a miss is filed as the next step; 500 ms, no worker thread → Spec value 2
- 7: Open work on the same files: no open PR touches `scripts/dashboard` or `scripts/story` → Spec value 3
- 8: Old tests rewrite a record in place and go red with folder stamps: their fixtures write by rename → Spec value 3
- 9: `planOf` reads the store itself: use `state.list`, count `stories.json` too, keep `localFacts(store)` → Spec value 2
- 10: The kept branch list needs a limit and a named key; a fetch causes a rebuild, accepted → Spec value 1
- 11: The kept settings need one shared function with its stamp taken before the read → Spec value 1
- 12: The cost journey belongs where records and git starts can be counted → Spec value 2
- 13: Build items per part did not match the fix; the net for a missed change is a note → Spec value 3
Owner: recommended answers, unattended 26-12, values d2bc6498, main f47d7d2de

## Touches

**Files and callers**: `state-cache.js` `signature`, `createStateCache` (callers `server.js`, `events.js` through `versionIn`, `parts.js`, `status-band.js` `filesSignature`); `workflow-mode.js` `keptSettings` (new; `settingsOf`'s comment); `handoff-folder.js` `handoffDir` (also `reports.js`, `own-folders.js`, `review-notes.js`, `config-work.js`, `auto-ship.js`, `card-rules.js`, `spec-agree.js`, `worktree-do.js`: behaviour kept); `status-band.js` `planOf` (`numbers.js`, `documents.js`, `server.js`); `cli-status.js` `build`; `tracks.js` `localFacts` (`next.js`, `night-status.js`, `scripts/hooks/menu-section.js`: behaviour kept); `branch-heads.js` `headsSignature`.
**Gone or changed**: changed `signature` (Change check); changed `profile name kept 2 s` (Kept answers)
**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/dashboard/dashboard-speed-cache.test.js` | update | add the journeys "change shows" and "missed change"; the five existing tests stay | both |
| `test/dashboard/status-safety.test.js` | keep | uses `signature` | Change check |
| `test/dashboard/light-weight.test.js` | update | add the cost journey; its fixtures write by rename; what the tests check stays | both |
| `test/dashboard/new-story-window-codex.test.js`, `test/dashboard/board-motion.test.js` | update | fixtures write by rename (`writeText`, `scripts/lib/artifacts.js`) in `test/helpers/new-story-window.js` and `test/helpers/board-sections-sample.js`; what the tests check stays | Change check |

**Lanes**: `dashboard` (`scripts/dashboard/**`) and those that select `scripts/story/**` and `scripts/lib/**`; the builder runs the whole `dashboard` lane after the Change check part
**Build items**: 5
**In flight**: no open PR touches `scripts/dashboard` or `scripts/story` (checked by the critic, 26-12). #1400 (`fix/a-1400-tests-that-read-it`) and #1288 (`fix/a-1288-red-main`) touch only steps files under `scripts/dashboard` per the job card. #1199 declares `scripts/story/*`.
**Docs**: `docs/features/board.md` covers `status-band.js`; add one row under `## Data`: a change shows within 2 s; a json record rewritten in place within 60 s.

## Alternatives and non-goals

See `## Improve`. Non-goals: the browser side (longest task 52 to 93 ms per load in the board search) and its rows 2 to 15.

## Design probe

Uncovered: a disk that moves no folder time on create (some network and synced folders) shows within 60 s instead of 2 s → Spec value 3
General form: stamps that decide whether kept work is still true; the same as `recordOf`.
Wins: pays on every tick; a worker thread later needs the same cheap check.
Cost: under a day of one builder, not measured; processor time of the server falls.
Changeability: the list of stamped folders in `state-cache.js`; a new record folder is one entry.
Loop: none: no new timer or job is opened

## Rollout

No config or state format change. The new code takes effect when the dashboard restarts on the new pinned copy. Undo: revert the PR.

## Contract

CLI flags, config keys, routes and response fields: kept. `signature`'s string changes; it is compared only within one process, and `/api/version` already differs between starts.

## Test plan

Journey cost (`test/dashboard/light-weight.test.js`):
  1. A tick on an unchanged state → the same number of `statSync` calls with 20 and with 200 json records, one `lstatSync` per report, no git process started (`test/helpers/git-count.js`; counted calls, never seconds).
  2. One Plan rebuild → `stories.json`, the facts file and the check records are read no extra time.
Journey change shows (`test/dashboard/dashboard-speed-cache.test.js`, on `createStateCache` directly):
  1. A record written by rename into `checks` → the next tick rebuilds once.
  2. A `.md` report rewritten in place → the next tick rebuilds.
Journey missed change (same file, on `createStateCache` directly):
  1. A json record rewritten in place → no rebuild at the next tick; past 60 s the next tick rebuilds (the clock is injected, no sleep).
Rules (unit tests): a `git config trickster.work` change, read from a worktree root, gives the new hand-off folder at once.
Test files: `test/dashboard/light-weight.test.js`, `test/dashboard/dashboard-speed-cache.test.js`

After the build: repeat the 60 s measure and report the three target numbers, with whether a game ran.

## Status

Built 26-12, not yet merged. Fix 1 to 5 implemented; the four original regressions now pass (baseline: 14/18). The required batch passes 54/54, related batches pass 130/130 and 36/36, and the remaining dashboard batch passes 661/662: one GitHub Checks case timed out waiting for both Now rows, with no page errors.

The unchanged failing case passes in isolation with both the starting implementation and the changed implementation (1/1 each); the full-run failure remains unresolved. The lane wrapper refused this clone's unapproved docs lane, so verification used Node directly with serial test files and writable temporary folders.

| Check | Result |
|---|---|
| Live fixture | Fresh temporary project; 1184 stories, 25973 facts, 1788 records; allocated free port; server stopped afterwards |
| Target 1: unchanged state | First 10 s: no git starts, no timer delay over 100 ms; longest delay 77 ms |
| Target 2: change shows | A check record written by rename appeared through the live server in 442 ms |
| Target 3: active work | Next 50 s, records replaced every 3 s: longest timer delay 367 ms; blocked 11.28%, both within target |
| Measurement | 20 ms timer samples; blocked time counts delays over 50 ms; CPU 7.51 s; 17 rebuilds, longest 333 ms |
| HTTP answers | First Board 544 ms; sampled `/api/state` answers 76 to 364 ms |
| Context and limits | Other test suites running; game activity unknown; synthetic data, not the owner's measured data; a quiet PC remains untried |
