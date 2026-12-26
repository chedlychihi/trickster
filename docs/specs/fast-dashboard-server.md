<!-- template: spec v4 -->
# The dashboard server answers at once (#1412)

Feature: A dashboard server that stays free to answer
Goal: the Board takes seconds to open and shows news late, because its server is busy checking and rebuilding.
Concepts: problem event loop blocking; design none known; implementation cache invalidation by file stamps, safety-net full scan; code `signature` (`scripts/dashboard/state-cache.js`), `recordOf` (`scripts/lib/check-runs.js`)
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
Ends / cleanup: the 30 s check stops with the last live stream (`scripts/dashboard/events.js` `stop`).
Settings: none
Notifications: none
Reuse: extends `signature` (`state-cache.js`); `headsSignature` (`branch-heads.js`) gains the remote refs; `specSources`'s `memo` (`scripts/story/specs.js`) is kept longer; `profile` (`scripts/story/handoff-folder.js`) keys by file stamps instead of 2 s. New: none.
Not included: a worker thread; file watching; a faster story list format; any screen change.
Open questions: see the end of this file.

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
| Folder times each second, every file only each 30 s, in the background | about 1700 stats become under 50 a tick | a file rewritten in place shows after up to 30 s | taken |
| Keep what did not change (profile name, git answers) | no `git` process in an unchanged state | keys must name what the answer depends on | taken |
| File watching (`fs.watch`) with a slow full check | sees in-place writes at once | misses events on overflow, network and synced folders; many watched folders; the server's own log and lock files wake it; needs the full check anyway | not taken |
| Rebuild on a worker thread | blocks near zero | the state holds functions and every route reads it directly: a rewrite; no processor time saved | not taken now |
| Check less often (every 5 s) | fewer stats | breaks "shows within 2 s" | dropped |

Named target, on this data with the measure above:

1. Nothing changed: no block over 100 ms, and no `git` process started.
2. A change: shown within 2 s.
3. While agents work: longest block under 500 ms, server blocked under 15 % of the time.

"No block over 100 ms" after a change is not reachable this way: `store.read` alone took 100 to 230 ms. The estimate that 1 to 3 are reachable is not tried.

## Fix

1. **Folder stamps.** `signature` takes one stamp per record folder (`checks`, `codex`, `cards`, `handoffs`) instead of one per file. On this PC's disk a create, delete and rename-over move the folder's time; a rewrite in place does not (tried). `writeJson` writes by rename (`scripts/lib/artifacts.js`).
2. **The net for a missed change.** Every 30 s, while a page is open, the per-file stamps of those folders are read without blocking (`fs.promises.stat`). Their result is part of the signature. This catches a hand-off edited in place and a disk that does not move folder times.
3. **Profile name.** `handoff-folder.js` keeps it while `.git/config` and `trickster.config.json` keep their stamps, at most 60 s (the net for a global git setting).
4. **Git answers in the Plan.** `status-band.js` `planOf` keeps one `memo` for `specSources` and this clone's settings while local heads, remote refs, `packed-refs` and `.git/config` keep their stamps. `cli-status.js` `build` takes the settings from its `snapshot`.
5. **No repeated reads.** `planOf` uses the state's list instead of a second `store.read()`; `state-cache.js` `get` uses the signature it just computed as `before`.

Unchanged: one server per clone, the 1 s gap, the 60 s age limit, the drop of the cache around a POST, every page's data.

## Use cases

- The owner wants current news when agents work -> Spec value 1
- The owner wants the Board at once when opening it -> Spec value 2
- A reader wants an edited report to appear when a tool rewrote it in place -> Spec value 3

## User journeys

First and daily:
- 1. open the Board 2. a record is added → shown within 2 s → test: change shows
Failure and recovery: a change that moves no folder time shows at the next full check → test: missed change
Another person or machine: none: each clone runs its own server
Leaving and off: none: the check ends with the last open page

## Parts

| Part | One concern | Build items |
|---|---|---|
| Change check | cheap stamps and the 30 s net | 1, 2 |
| Kept answers | no git process or second read without a change | 3, 4, 5 |

## Spec values

1. The Board shows changes at once.
2. The Board opens fast.
3. Every page shows the same data as today.

## Touches

**Files and callers**: `state-cache.js` `signature`, `createStateCache` (callers `server.js`, `events.js` through `versionIn`, `parts.js`, `status-band.js` `filesSignature`); `handoff-folder.js` `handoffDir` (also `reports.js`, `own-folders.js`, `review-notes.js`, `config-work.js`, `auto-ship.js`, `card-rules.js`, `spec-agree.js`, `worktree-do.js`: behaviour kept); `status-band.js` `planOf` (`numbers.js`, `documents.js`, `server.js`); `cli-status.js` `build`; `branch-heads.js` `headsSignature`.
**Gone or changed**: `changed \`signature\`` (Change check); `changed \`profile name kept 2 s\`` (Kept answers)
**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/dashboard/dashboard-speed-cache.test.js` | update | add the three journeys; the five existing tests stay | both |
| `test/dashboard/status-safety.test.js`, `test/dashboard/light-weight.test.js` | keep | use `signature` and `versionIn` | Change check |

**Lanes**: `dashboard` (`scripts/dashboard/**`) and those that select `scripts/story/**`
**Build items**: 5
**In flight**: #1400 (`fix/a-1400-tests-that-read-it`) and #1288 (`fix/a-1288-red-main`): neither branch had a diff under `scripts` or `docs/features` on 26-12; per the job card they touch only steps files under `scripts/dashboard`. #1199 declares `scripts/story/*`. Open PRs: not checked.
**Docs**: `docs/features/board.md` covers `status-band.js`; add one row under `## Data`: a change shows within 2 s, a file rewritten in place within 30 s.

## Alternatives and non-goals

See `## Improve`. Non-goals: the browser side (longest task 52 to 93 ms per load in the board search) and its rows 2 to 15.

## Design probe

Uncovered: a disk that moves no folder time on create (some network and synced folders) shows within 30 s instead of 2 s → Spec value 3
General form: stamps that decide whether kept work is still true; the same as `recordOf`.
Wins: pays on every tick; a worker thread later needs the same cheap check.
Cost: under a day of one builder, not measured; processor time of the server falls.
Changeability: the list of stamped folders in `state-cache.js`; a new record folder is one entry.
Loop: a server start opens the 30 s check, the last closed stream ends it; the test "Journey missed change" notices it not running.

## Rollout

No config or state format change. The new code takes effect when the dashboard restarts on the new pinned copy. Undo: revert the PR.

## Contract

CLI flags, config keys, routes and response fields: kept. `signature`'s string changes; it is compared only within one process, and `/api/version` already differs between starts.

## Test plan

Journey cost (`test/dashboard/dashboard-speed-cache.test.js`):
  1. A tick on an unchanged state with 200 record files → under 50 `statSync` calls and no process started (counted calls, no seconds).
Journey change shows (same file):
  1. A record written by rename into `checks` → the next tick rebuilds once.
Journey missed change (same file):
  1. A hand-off rewritten in place → no rebuild before the full check, one after it (the 30 s is injected, no sleep).
  2. The last stream closes → no full check runs.
Rules (unit tests): a `git config trickster.work` change gives the new hand-off folder at once.
Test files: `test/dashboard/dashboard-speed-cache.test.js`

After the build: repeat the 60 s measure and report the three target numbers, with whether a game ran.

## Status

26-12: root cause measured, spec written. Not built. Not tried: the target; a quiet PC.

## Open questions

1. Is "longest block under 500 ms while agents work" enough, or must it be under 100 ms? Recommended: take 500 ms now and measure on a quiet PC; 100 ms needs the worker thread, a much larger change.
