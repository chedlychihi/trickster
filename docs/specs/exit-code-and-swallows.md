<!-- template: spec -->
# Fix spec: exit codes and swallowed state reads (story #839)

Feature: no `process.exit(` in `scripts/`; an unreadable state file is refused with a cause, never read as empty.
Goal: a child that writes a lot never loses pipe output to a hard exit, and a corrupt `stories.json` or `plan.json` never
  looks like an empty list that the next write then overwrites.
Who: every command and hook that ends a process; every reader of the state files.

## Problem (audit 09-12)

1. Nine `process.exit()` calls remain in `scripts/` against the CLAUDE.md rule (pipe writes are lost).
2. About 116 one-line `catch { return null }` swallows exist. Around a state file they make "unreadable" look like
   "missing": probe on main: with a corrupt `stories.json`, `story list` exits 0 with an empty list (file moved aside),
   and `story add` then writes a new list that reuses #1. `plan.json` is refused already, without a cause record.

## Spec values

Decision (owner 10-12):

1. Replace all 9 exits, signal handlers included: set `process.exitCode`, close servers and children, let the loop end.
   A hard stop after cleanup stays only where the loop cannot end (a child that never returns): the spec names it
   below and a test proves the output was flushed first. None is known today.
2. A swallow around reading a state file (`stories.json`, `plan.json`, `facts.jsonl`, config, lock files) tells
   missing (`ENOENT`: empty, fine) from unreadable (parse error, `EACCES`): unreadable saves a cause record
   (`saveCause`, `scripts/lib/causes.js`), prints `cause: <reason> (<record>)` as the last stderr line, exits non-zero and
   writes nothing; the file stays where it is (no move aside). Truly best-effort swallows stay, each with a one-line why.

## The exits (file:line, verdict)

| Where | Verdict |
|---|---|
| `scripts/dashboard/launch.js:102` signal | `dashboard.close()` then `process.exitCode = 0` |
| `scripts/hooks/known-errors.js:76` | `process.exitCode = 0` and return |
| `scripts/lanes/base-worktree.js:57` signal | remove the base, `process.exitCode = 130 / 143`, close; no exit |
| `scripts/lanes/worker.js:82` | `process.exitCode = 1` after `treeGone`, then return |
| `scripts/lanes/worker.js:132,133` | `process.send` callback / else branch set `process.exitCode` (0 / 1), disconnect |
| `scripts/lib/parent-watch.js:18` | default `exit` sets `process.exitCode` and clears the timer, stops the loop |
| `scripts/story/watcher.js:175` | clear both timers, `process.exitCode = 1` |
| `scripts/story/watcher.js:197` signal | clear timers and close, `process.exitCode = 0` |

## The state-file swallows (verdict; the builder sweeps the rest of the ~116 and marks each kept one with its why)

| Where | Verdict |
|---|---|
| `scripts/lib/artifacts.js:57` `readJson` (parse failure: move aside, return fallback) | refuse for `stories.json`: throw a typed unreadable error, no move aside; callers outside state files keep the aside |
| `scripts/story/store.js:55` `read` (`readJson(file, null)`) | unreadable: refuse with a cause (the CLI and dashboard show the refusal) |
| `scripts/story/tracks.js:26` `readPlan` | already `{ unreadable: true }`; callers (`track list`, writes) add the cause record |
| `scripts/story/facts.js:83`, `scripts/lib/profile.js:40` (`readJson` of `stories.json`) | unreadable: refuse, never "no such story" |
| `scripts/story/copies-log.js:20` | `ENOENT` null; other errors refuse |
| `scripts/lib/coordinator.js:10` `pidIn` (lock file) | `ENOENT` not ours; unreadable: treat as held, never take over |
| `scripts/lib/heavy-slot.js:22` (slot rows) | unreadable row counts as held; `ENOENT` skipped |
| hint state: `hooks/context-size.js:75`, `hooks/guided-collab.js:70,119`, `hooks/known-errors.js:56`, `lib/transcript.js:39`, `lib/traps.js:84`, `lanes/slowest.js:37` | kept: best-effort hints, a lost one only repeats a hint |

## Test plan

1. `test/unit/no-process-exit.test.js`: a rule test; no non-comment line in `scripts/**/*.js` contains `process.exit(`
   (fails now: the 9 above; the message lists each file:line).
2. `test/unit/unreadable-state.test.js`, journeys through the real CLI on a throwaway project (spaces and non-ASCII folders):
   a. a corrupt `stories.json`: `story list` and `story add` exit non-zero, nothing is written (file bytes unchanged,
      no `.corrupt-` aside), one cause record names it, stderr ends with `cause:` (fails now: exit 0, empty list, aside);
   b. a missing `stories.json` still reads as empty (keeps passing);
   c. a corrupt `plan.json`: `story track list` exits non-zero, file unchanged, one cause record, last stderr line
      `cause:` (fails now: no cause record).
3. Old tests stay as they are. Any test that expected the move-aside of `stories.json` is listed by the builder, with
   its reason, before it is changed (`grep "moved aside"` in `test/`).

Reuse: extends `scripts/lib/causes.js:saveCause` (the cause line and record, same as `check`/`ship`/`merge`),
  `scripts/lib/artifacts.js:readJson`, `scripts/story/tracks.js:readPlan` (already tells missing from unreadable),
  `test/helpers/story-mgmt.js:storyProject`; the cause-record reading in `test/cause-records-writers.test.js`.
Not included: swallows that are not state reads (git, process, DOM); a lint rule for `catch { return null }`.
Open questions: none.

## Status

Tests first: `74d1e77e`; spec: `d83eda6a`. Built on `fix/a-839-exit-code-swallows`: graceful exits, typed state reads,
story and plan refusal causes, conservative lock/queue reads and documented hint fallbacks. The two regression test
files pass unchanged. Uncommitted implementation; final verification and existing audit findings are reported with the job.
