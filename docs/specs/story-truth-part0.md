<!-- template: spec -->
# Story truth, part 0: outside changes are seen, the owner's commands ask (story #689)

Belongs to `story-truth.md`.

Feature: part 0 of `docs/specs/story-truth.md` (its value 1), in two PRs. 0a: the tool logs each write of
  the story list and names a change it did not make. 0b: the commands that end a story or change the batch
  ask the owner (Claude Code's Allow prompt), and the plain ways to write the tool's files are refused.
Goal: owner decision 18 (05-12): agents are sloppy, not hostile. Stop the plain mistake; detect the rest.
Who, Not included, Open questions: the main file. Settings: 0b's `ask` rules. Ends / cleanup: nothing.
Notifications: 0a's one Needs-you line; 0b's refusals (B4).
Reuse: `takeCopy` and `manifest.jsonl` (`scripts/story/copies.js:26-52`: a line per changing write, inside
  the store's lock, with a sha256, already there), `change` (`scripts/story/store.js:61-108`), `story
  restore` (`cli-moves.js`), `sessionLines` (`check-invariants.js`); the `ASK` list and `prepareSettings`
  (`scripts/install/plugin-settings.js:11-18,60-66`), `refusal`, `resolved` and the Write|Edit branch of
  `scripts/hooks/fact-guard.js:42-78,82-88,135-146`, the Away proposals (`resolve.js:17`, `inbox.js:38`).
  Tests to copy: `test/story-list-safety.test.js` (copies), `test/journeys/profile-proof.test.js` (ask
  rules, a Write refused), `test/journeys/story-facts-by-tool.test.js` (the hook fed an `agent_id` input).

## Spec values

T. Threat model (owner decision 18). An agent is sloppy, not hostile. Two plain forms are STOPPED (0b):
   the literal command `trickster story <ask verb>` typed by a subagent in Bash or PowerShell, and a
   direct Write or Edit of a tool file by its normal path. Nothing else is claimed. Not stopped:

   Not stopped, and what detects it:
   - an ask verb through a script file, `node -e`, a copied or renamed CLI, `npx`, a variable or quoted
     verb, a leading `&`: the write goes through the CLI, so it is logged with its command (0a); in
     default mode an unlisted program also gets Claude Code's own prompt;
   - a write to `stories.json` by any other way (a renamed state folder, a hard link, a UNC path, `cd`
     then a relative path, a glob, an MCP tool, MultiEdit): 0a, the list's hash differs;
   - `facts.jsonl` cut short: 0a, fewer lines than the last logged count;
   - a forged line added to `facts.jsonl`, a forged `view.json`: part 1 (Done rests on GitHub's own
     record; the watcher's next view wins);
   - an edited pinned copy: the SHA check (`hooks/pinned.js:57-71`): commits and pushes are refused and
     the session is told;
   - a mode that skips the prompt (bypass, auto), an edited `settings.json`, a hook that crashed or timed
     out (it passes, `pinned.js:166`, as today): 0a for the list; Away proposes in every mode.
   Not detected, accepted under this model:
   - a forged pinned copy WITH its SHA record, `state.dir` pointed at another folder, a moved config
     (the record sits beside the copy: the SHA check does not catch it);
   - a forged manifest line together with a forged list.

### 0a: the write log and the outside-change line (no hook change)

A1. The log is the copies manifest, `<state>/backups/list/manifest.jsonl` (`copies.js`, 83 lines); no new
   file. Today `takeCopy` appends a copy line (and a daily line) BEFORE the write (`:45-48`); those stay.
   New: AFTER `writeJson` returns (`store.js:106`), still inside the lock, `change` appends one baseline
   line `{ at, wrote, facts, cmd[, outside: true, copy: <file>] }`: `wrote` = sha256 of the raw bytes
   written, `facts` = the non-blank lines of `facts.jsonl`, `at` = ISO, UTC. It has no `file` key, so
   `manifestOf` (`:55-60`) is unaffected. A write that throws appends nothing; a write to a missing list
   (ENOENT, `:29`) appends its line too. `cmd`: the argv words after the script name, the first three,
   cut at 40 characters (`story resolve 5`); with none, the script's basename (`watcher`, `dashboard`).
A2. The comparison, raw bytes, one hash. The baseline is the newest line that has `wrote` (read from the
   manifest's last 64 KB, never the whole file: it is never pruned). At a write: `takeCopy` already has
   `sha(current)`; when it differs from the baseline's `wrote`, this write's line gets `outside: true`
   and names the copy just taken, so the outside content is kept. At a read: `story check` and `story
   orchestrate` only, under the list's lock (`withLock`, 2 s; lock busy: no line this run), hash the
   list (about 10 ms for 2 MB) and count the facts. No other read hashes.
A3. No baseline, no claim (Known limit). No manifest, no line with `wrote` (a fresh clone, the first run
   after the update), a missing list, a manifest or backups folder that is a link: nothing is printed,
   and the next tool write sets the baseline. An edit made before that first write is not seen.
   Known limit: a migration or an update that runs over a hand-edited list baselines the edit away (a22 pins it).
A4. Writers. Through `store.change`, logged by A1 with nothing to add: every `story` command, the
   watcher, the dashboard, merge and ship, `story restore <copy>` (`cli-moves.js:14`), import
   (`import/state.js:37`). Legit writers outside it; each calls `copies.baseline(stateDir, cmd)` after
   its last write (one line: the hash and facts count on disk; never `outside`):
   `lib/migrations.js:167,183`, `story/migrate-steps.js:73`, `story/migrate-types.js:133`,
   `story/route.js:78`, `story/migrate-workflow.js` (once after the last part, `:44-52`, and after a
   rollback, `:18`), `install/backup.js:34-35` (the update's rollback copies the state folder back:
   `cmd: update`), `doctor --restore` (`story/restore.js:36`).
A5. Shown. One function, `outsideLine(store)` in `copies.js`, called by `story check`'s `main` (after the
   mains line, `check-invariants.js:130`) and by `sessionLines` (`:163`, so `story orchestrate`). Never in
   `run`, `gate` or `refresh`: the merge gate does not see it. Exit codes unchanged (0 when no invariant
   breaks). `story check --json` gains the key `outside`: the text below without `Needs you: `, or null.
   Not printed by `story list`, the dashboard or a hook. The line shows when the list's hash differs
   from the baseline, or the facts count is below the baseline's, or an `outside: true` line has no
   later `seen` line. ONE line, word for word, `TAIL` = `; look: trickster story restore; keep it:
   trickster story restore --seen`:
   - list: `Needs you: state changed outside the tool: stories.json (last tool write <at>, <cmd>)` TAIL
   - facts: `Needs you: state changed outside the tool: facts.jsonl (<n> lines, <m> at the last tool
     write <at>)` TAIL
   - both: `Needs you: state changed outside the tool: stories.json, facts.jsonl (last tool write <at>,
     <cmd>)` TAIL
   `<at>` is the baseline line's `at` as stored (`2026-12-05T14:03:22.123Z`); a line with no `cmd`
   prints `command unknown`.
A6. Never a repair, never a gate: the tool does not put the old list back and nothing opens or shuts on
   the line. Clearing it: `story restore --seen` (a real flag, parsed before the copy name,
   `cli-moves.js:27`) appends `{ at, seen: true, was: <the baseline's wrote>, wrote: <the hash now>, facts:
   <the count now> }` and prints `Kept: the list as it is now`, exit 0, also with nothing to clear.
   `story restore <copy>` writes through `change` and then appends the same `seen` line. A subagent's
   `--seen` is refused by today's guard (`cli-moves.js:25`, its text unchanged), not by 0b.
A7. Not seen by 0a, accepted (T): a forged manifest line with a forged list; a line added to
   `facts.jsonl`; `view.json`; a change made and undone between two tool writes; A3. Two worktrees share
   one store and one manifest; two clones each have their own, never compared.

0a Touches: `story/copies.js` (83 lines: `baseline`, `outsideLine`, the tail read; +45),
`story/store.js:104-106` (the line after the write; 180 lines, +4), `story/check-invariants.js:118-130,163`
(168 lines, +8), `story/cli-moves.js:25-32` (46 lines, `--seen`, +8), the eight writers of A4 (+1 or 2
each), `story/cli.js` (255 lines: nothing). Size: about 85 lines of code, 260 of tests: 345.

0a tests. `test/story-outside-change.test.js` (rows a1-a14, lane `story`) and
`test/story-outside-writers.test.js` (rows a15-a22, lane `lib`: it covers `lib/migrations.js` and
`install/backup.js`); each added to its lane's `files` and `command` in the tests-first commit.

| # | Case | First failing assertion |
|---|---|---|
| a1 | two tool writes | a baseline line after each: `wrote`, `facts`, `cmd`; no `outside`; `manifestOf` unchanged |
| a2 | the list edited by `fs` between two tool writes | the next line holds `outside: true`; its copy is the edit |
| a3 | the same, then `story check` | the list text of A5, exact; exit code as without it |
| a4 | edited, no tool write yet, `story check` | the same line |
| a5 | `facts.jsonl` cut; then the list edited too | the facts text; then the both text |
| a6 | `story restore --seen` | exit 0, `Kept: …`; the `seen` line has `was` and `wrote`; check clean |
| a7 | `--seen` with nothing to clear; `--seen` by a subagent | exit 0, `Kept:`; exit 1, today's text |
| a8 | `story restore <copy>` after an outside edit | check prints no line |
| a9 | no manifest; lines without `wrote`; the list missing; the backups folder a link | no line, no throw |
| a10 | a list moved aside, rebuilt by a tool write | check clean (the first write sets the baseline) |
| a11 | the test holds the list lock, `story check` runs | no line, exit as usual, within the timeout |
| a12 | a write that throws after the copy line | no baseline line; the next check prints nothing new |
| a13 | edited, then the merge gate, a builder start, `story check --json` | neither refused; key `outside` set |
| a14 | after an outside edit | the list is byte-equal to the edit; a write in worktree A, check in B: clean |
| a15-a19 | `migrations.js` (two steps), `migrate-steps`, `migrate-types`, `route` | a baseline line; check clean |
| a20 | `migrate-workflow`: all parts; a rollback | one baseline line after the last part; clean after the rollback |
| a21 | an update that migrates, then rolls back (`backup.js` restore) | check clean: no list line, no facts line |
| a22 | the rule test, and the pinned limit | below |

a22: every file under `scripts/` that holds the literal `stories.json` AND a write call (`writeJson`,
`writeText`, `writeFileSync`, `copyFileSync`, `renameSync`, `copyTree`) is in the fixed list of A4;
`install/backup.js` (no file name in it) is in the list by hand. A forged `wrote` line plus a forged list
prints no line: pinned as the accepted limit.

Existing tests that write `stories.json` by hand: `test/story-check.test.js:65`,
`test/story-merge-sweep.test.js:25`, `test/story-management.test.js:107,132`,
`test/helpers/planner-specs.js:64`. Rule: where the hand write comes before any tool write in that state
folder there is no baseline (A3) and the test is unaffected; where a tool write comes first, the hand
write is followed by `copies.baseline(dir, "test")` (a helper in `test/helpers/project.js`). The builder
runs these five first and records which case each was.

Test-writer notes (0a):
- New files: `test/story-outside-change.test.js` (lane `story`), `test/story-outside-writers.test.js`
  (lane `lib`); under 260 lines each; `trickster.config.json` edited by parse and write (`files` and the
  one-string `command`).
- Reuse: `test/story-list-safety.test.js` (copies, the manifest, `story restore`), `test/helpers/
  project.js` (temp projects with spaces and non-ASCII letters, `copyTree`), `fs.realpathSync.native`.
- Exact strings asserted: the three texts of A5 with `TAIL`; `Kept: the list as it is now`; `trickster
  story restore: refused for a subagent: only the main conversation restores the list`.
- `<at>` is read back from the manifest line, never built from the clock; `cmd` in a test is the test
  runner's words: assert the field exists, and its text only through a spawned CLI.
- No test starts a watcher or a server; a11 holds the lock in-process and releases it in `finally`.
- Not to test: `story list`, the dashboard and hooks (they never print the line).

## Test plan

0a, failing first: `Tests first: #689 part 0a outside change (failing)`, rows a1-a22 above. 0b: its own
file, `story-truth-part0b.md` (values B1-B6, rows b1-b21), a second PR.

## Not taken (threat model)

So the next review does not raise them: review-3 must 5 (shell write targets through `git-flags`), must 7's
`npx` row, should 10 (a `DENY` glob), 11 (`pinned.js` calling the guard), 12, 14e; security-3 M1 (a
guarded folder moved or renamed), M2 (`cd`, globs), M3 (UNC, hard link, link alias), M4 beyond the plain
Write (a forged copy with its record, a moved config), M5 (the verb slot, `&`), M8's lexical `refuses` on
every failure path, S1 (`settings.json`), S2 (MultiEdit), S3 (`githooks/`), S4 (modes that skip the tap),
S5 (`npx` runners), S6 (`claude -p`), S7 (`node -e` writes), S8 (`git clean -x`); security-2 A1 and A3
(`callerOf`), A2's `pinned.js` refusal, A5, A6. Each is a row of T: detected, or accepted.

## Order

0a first: it gives the owner the line "state changed outside the tool" with no hook and no prompt, which
is most of part 0's value under this model. 0b can ship after part 2, before part 3 (where a hand end
starts to matter); part 1's `story link` then gets its ask rule when 0b lands.

## Status

Part 0a: built (#696): the write log and the outside-change line (`story/copies-log.js`, re-exported by `copies.js`).
Part 0b: reviewed before its build, not built. Line numbers are of origin/main adb15c4.
