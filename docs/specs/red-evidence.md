<!-- template: spec -->
# Every red leaves its evidence (#703)

Feature: one cause record per red lane run, with each failed test file's own output. First slice of #700.
Goal: after any red lane the owner reads why from one file, without a second run.
Flow: a lane goes red → `cause: lane <names> failed (<record path>)` → the record holds each failed file's output.
Created / changed: `<trust>/causes/<id>.json` gains `lanes`; `<id>.log` holds per-file sections. Settings: `prGate.redLogBytes` (default 65536), the CI print cap (value 6).
Reuse: `saveCause`, `withCause`, `tail`, `plain` (`scripts/lib/causes.js`); `timesSetup`'s reporter wiring and
`readTimes`'s path rule (`scripts/lanes/slowest.js`); `failing` (`scripts/lib/failing-tests.js`).
Not included: the rerun of failed files (#700); a dashboard view of cause records; this repo's own CI (`npm test`).
Open questions: none (the draft's three were answered 05-12: value 6).

## Today (origin/main 58b712cc)

- Writer: `saveCause` (`scripts/lib/causes.js:22`), wrapped by `withCause` (`:106`) and `hookCause` (`:96`).
- Output: the worker keeps a lane's last 64 KB (`scripts/lanes/worker.js:16`, `:88`); `saveCause` keeps the last
  64 KB (`causes.js:8`, `:53`) of the printed text plus every lane's output joined (`scripts/lanes/check.js:189`).
- Names: `failing` (`scripts/lib/failing-tests.js:3`) reads `✖` lines. A lane's command is `node --test
  --test-timeout=300000 <files>`; the runner adds `--test-reporter=spec` and the `file-times.js` reporter through
  `NODE_OPTIONS` (`scripts/lanes/slowest.js:18`). Spec's summary head `✖ failing tests:` matches: the literal.

| Place a lane goes red | Record today |
| --- | --- |
| `check`, `--light`, `--all`, `--lane` (`check.js:229`) | yes: whole-run tail, names from `failing` |
| `ship` (its light check; `scripts/ship/ship.js:110`, `:168`) | yes, same shape |
| `merge <pr>` gate (`scripts/ship/merge-gate.js:208`, `merge.js:187`) | yes; `reason` is the output tail squeezed to 500 characters |
| `merge --train` (`scripts/ship/train.js:116-120`, `redPr` `:74`) | no: the red is handled, the train exits 0, `withCause` saves only on a non-zero code; `error.output` is dropped |
| dev-release (`scripts/ship/dev-release.js`) | runs no lane; its gate red follows `merge <pr>` (yes) or the train (no) |
| CI `check --no-post` (`scripts/install/ci-workflow.js:97`, `:107`) | yes, in the runner's `.git`, gone with the runner; the Actions log shows `<lane>: red` and a `cause:` path nobody can open, no test output |

## Spec values

1. **One writer.** `saveRedLanes(root, entry, reds, { err })` in `scripts/lib/causes.js` saves the record through
   `saveCause`. `entry`: `{ command, story, pr, head }`; `reds`: raw lane results, each `{ name, command, code,
   reason, output, failed }`. No caller formats a reason, names or a log. `withCause` calls it when `entry.red` or
   `failure.red.lanes` is set; the train calls it directly.
2. **Callers.** check and ship: `check.js:186-190` sets `ctx.cause.red` in place of `output` and `reason`. Merge
   gate: `merge-gate.js:208` puts the lane result on the error (`error.red.lanes`). Train: `runGroup`'s catch
   (`train.js:116`) saves a record for every red gate before the split (a red that passes after the split is the
   load case); `redPr` names the path and saves a plain record for a red without a lane. dev-release, CI: no call.
3. **Per-file output comes from a reporter, never from parsing.** A second reporter `scripts/lanes/file-fails.js`
   joins `timesSetup`'s `NODE_OPTIONS` beside `file-times.js`, its destination a second file in the same temp
   folder. One JSON line per event: `test:fail` (`file`, `name`, the error's message and stack, 2,000 characters
   at most), `test:stdout`, `test:stderr` (`file`, `message`). `readFails` folds the lines by file (`readTimes`'s
   path rule: real name, relative to the root, forward slashes), keeps the files with a `test:fail`, reads at most
   the last 4 MB, skips a broken line. `failed` never enters `checks/*.json` or the lane cache (as `fileTimes`).
4. **Record shape.** Today's fields stay; one is added:
   `lanes: [{ lane, command, exit, timeout, complete, files: [{ file, tests: [names] }] }]`.
   - `command`: the lane's configured command, 300 characters; `exit`: the exit code or null; `timeout`: true when
     the worker's reason is `timeout`; `head`: what the caller holds today (checked HEAD, PR head, train tip).
   - `files`: 50 per lane at most; `tests`: the file's failed names at any depth, 10 at most, 300 characters each.
     A file that crashes before a test runs is listed with the name node gives it. `complete`: true only when
     the lane did not time out, has at least one file and no list was cut.
   - `failing`: the first 10 names over all lanes; a lane without `failed` falls back to `failing(output)`, which
     now drops the exact line `failing tests:`.
   - `reason`: `lane <names joined ", "> failed`, everywhere.
5. **Log shape.** `<id>.log` holds sections only, in lane order: `== lane <name> exit <code> ==`; then per failed
   file `-- <file> --`, its failed names with their error text, and the last 6,000 bytes of that file's own stdout
   and stderr (`tail`, on a whole UTF-8 character). Ten files per record carry output; later ones are in the record
   only. A lane with no failed file, or a timeout, adds its last 16,000 bytes. The log's 64 KB tail cap stays.
6. **What the user sees.** One line, last on stderr: `cause: lane <names> failed (<record path>)`. A local check
   prints that line only. **CI** (owner 05-12, "Print it in the CI log"): `check --no-post` first prints the
   record's log text, each failed file's own output, to stderr: the last `prGate.redLogBytes` bytes (default 65536), every line behind a fixed `| ` prefix so test output cannot forge a GitHub Actions workflow command. The text is printed even when the record cannot be saved. **Train** (owner 05-12, "Stay 0, write the
   record"): a handled red PR keeps exit 0; the train writes the record and its `Needs you:` line ends
   ` (cause: <record path>)`, no separate `cause:` line. Passing files' output is dropped (decided 05-12).
7. **Retention: unchanged.** 500 records an hour, pruned at session start past `state.retentionDays`, mode 0600.
8. **Text is data.** Paths, names and output come from code under test: scrubbed (secrets, ANSI) before the write,
   never run, never used as a path. No page shows cause records today (`scripts/dashboard/` has no reader of
   `causes/`); one that does later escapes every field.

## Contract for #700 (not built here)

- Query: the newest record with `head === <sha>` and `command` `check` or `ship`; per `lanes[]` entry, `lane` and
  `files[].file` (relative to the root, forward slashes). `complete: false` or no `lanes`: the whole lane runs.
  Fields are only added.

## Touches

| File | Lines today | Added (estimate) |
| --- | --- | --- |
| `scripts/lanes/file-fails.js` (new: reporter and `readFails`) | 0 | 45 |
| `scripts/lib/causes.js` (`saveRedLanes`, `withCause` hook) | 131 | 30 |
| `scripts/lanes/slowest.js` (`timesSetup` adds the reporter) | 48 | 4 |
| `scripts/lanes/runner.js` (`failed` on the result, kept from the cache) | 95 | 3 |
| `scripts/lanes/check.js` (**near 260**) | 232 | 3 |
| `scripts/ship/merge-gate.js` (**near 260**) | 238 | 1 |
| `scripts/ship/train.js` (**near 260**) | 236 | 6 |
| `scripts/lib/failing-tests.js` | 6 | 1 |

About 95 lines. `saveCause`'s other callers (hooks, update, codex, `hookCause`) do not change.
**Old tests**: `test/cause-records-writers.test.js` "a red check saves one record…", "a red lane refuses the
ship", "…the merge" (their lane prints `✖` lines without a reporter: the fallback keeps names and scrub);
`test/journeys/slowest.test.js`. **Lanes**: `lib`, `ship`, `merge`, `unit`. **In flight**: #700; PR #246.

## Design probe

- Uncovered: a lane that is not `node --test` gets no per-file data, only its 16,000-byte tail. A file killed by the lane timeout has no `test:fail`, so it is not listed.
- General form: every red of every command leaves one record: which unit failed, its own output, and whether the list is complete. Lanes are the first unit; files are the second.
- Wins: one writer and one shape for check, ship, merge and train; #700 reads the same record; a load-sensitive red shows its error text without a second run.
- Cost: one more reporter per lane and a temp file of the lane's test output (deleted after the read); about 95 lines; three files stay close to the 260-line cap.
- Changeability: fields are only added. The caps (6,000, 16,000, 10, 50) are constants in one file. A second test runner needs only its own reader that returns `failed`.

## Test plan

1. Reporter (`test/red-evidence.test.js`): a real `node --test` of three fixture files (one failing with a non-ASCII
   name and its own stdout line, one passing with a stdout line, one with a syntax error) through `timesSetup` →
   `readFails` returns two files; the failing file's output holds its own line, its error text, not the other's line.
   It runs on the Node in use and fails with a clear message when an event carries no `file`.
2. Rules, same file: `readFails` on a broken line, an empty file and a missing file → the whole lines or `[]`, never
   a throw; `failing("✖ failing tests:\n✖ a (1ms)")` → `["a"]`.
3. Writer, same file: `saveRedLanes` with two lanes → one record, `lanes` as in value 4, `reason`
   `lane A, B failed`, both log headers; a 20,000-byte file output keeps its last 6,000 bytes; 12 failed files →
   10 sections, 12 listed; 51 files → 50, `complete` false; a timeout lane → `timeout` true; no secret, no ANSI.
4. Journey check (`test/red-evidence-writers.test.js`): lane A is a real failing `node --test` file, lane B passes
   with 70 KB of output → exit 1; the last stderr line starts `cause: lane A failed (` and names the record; the
   log holds A's error text and none of B's output; `failing` has no `failing tests:`; `checks/*.json` no `failed`.
5. Journey CI, same file: `check --no-post` red → stderr holds the file section, then the `cause:` line; without
   `--no-post` the same red prints the `cause:` line and no file section.
6. Journey merge, same file: a red gate → one `merge` record with `lanes[0].lane` and the same line.
7. Journey train (`test/journeys/red-evidence-train.test.js`): one red PR → one record, `command` `merge --train`,
   its `pr`, the tip as `head`; the `Needs you:` line ends ` (cause: <that record's path>)`; exit 0. Two PRs, the
   second red → one record per red gate. A conflict → one plain record. A file in place of `causes/` → today's line.

Test-writer notes:
- Lanes in `trickster.config.json` (`command` and `files`): `test/red-evidence.test.js` joins `lib` (beside
  `test/cause-records.test.js`); `test/red-evidence-writers.test.js` joins `ship` (beside
  `test/cause-records-writers.test.js`); `test/journeys/red-evidence-train.test.js` joins `merge`.
- Reuse: `fixture`, `seed`, `check`, `put` (`test/helpers/lanes.js`); `gating` (`test/helpers/merge-gate.js`);
  `train` (`test/helpers/merge-train.js`); `test/helpers/cause-lane.js` (secret, ANSI); `records`, `readRecord`,
  `lastLine` as in `test/cause-records-writers.test.js`.
- Exact strings: `cause: lane A failed (`, `== lane A exit 1 ==`, `-- test/a.test.js --`, `merge --train`, ` (cause: `.
  Fixture lane command: `"<process.execPath>" --test --test-timeout=60000 <file>`. A nested `node --test` must not
  inherit the outer run's reporters (`file-times.js:6-12` strips them): assert the outer files are untouched.

## Failure modes

- The reporter file is missing, empty or half written (a killed lane): `failed` is `[]`, the lane tail is used.
- The record cannot be written: one line `cause: could not save the cause record`; exit code and output unchanged.

## Known limits

- Per-file output needs `node --test` (one process per file). Other runners get the lane tail only.
- A gate or train record's lanes ran on the head merged with the base: #700 reads `check` and `ship` records.
- A train red in a group of several PRs has `pr` null; the group is named by the terminal's `Train:` line only.
- The reporter's event shape was run on Node 24 only, not on Node 22: test row 1 is the guard.

## Status

Implemented 05-12 after tests-first fc951a09: per-file reporter evidence, one red-lane writer, train records before
splitting, and CI log printing. The 14 formerly failing tests and existing guard pass. The eight regression files ran
once each in the foreground: no failures; one symlink guard skips where link creation is unavailable. Fresh temp
projects verified a real failing test through check (exit 1, record and own log) and a fake-gh train (exit 0, one
record, path in the Needs-you line). `doctor --audit` has no finding in a changed file. Probe: nothing new.

Security round 1 (tests 8098b031, fix ad82a90c): bounded credential scan (last 64 KB, lookbehind), best-effort writer, the `| ` print prefix and
`prGate.redLogBytes`, no followed links in `readFails`, scrubbed train names. Round 2 (this branch): bounded OSC strip, line cap in
`failing()`, 8 MB reporter cap, 16 KB output kept per file, 500-character file labels, and a stopped check keeps each lane's last 16,000 bytes of output (value 5).
`slowest.js` strips `NODE_TEST_CONTEXT` from a lane's environment: a lane is a new test runner, also when a test starts it.
