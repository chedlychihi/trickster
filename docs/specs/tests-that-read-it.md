<!-- template: spec v4 -->
# Every test that reads a changed file runs (#1400)

Feature: every test that names a changed file runs before the merge; uncertain readers are printed.
Goal: a changed config or rule text runs the tests that name it, without silently dropping a possible reader.

| Attribute | Rule |
|---|---|
| What changes | The reader scan matches whole names in the raw test text, comments too. |
| Why | PR #718 and PR #716 left readers out; two later reviews found further path spellings the path follower missed. |
| Who | Projects with testGlob lanes or commands listing test files. |
| Result | Extra readers run under their own lane's command; the plan prints uncertain readers and scan failures. |
| Concepts | Test impact analysis; reader input; narrowed lane; retained green. |

## Use cases

- An author changes a text or config and the tests that name it run → Spec value 1
- The scan is unsure and the plan says so → Spec value 2

## User journeys

First and daily:
- 1. change a sentence a test of another lane reads 2. the plan lists that test under `_reads` and runs it → test: lane-reads

Failure and recovery:
- the scan fails or is unsure; the plan prints why and keeps today's lanes; an unread scan makes every check red before any lane. → test: lane-reads

Another person or machine: the same tree gives the same readers.
Leaving and off: no setting; `check --all` runs every lane without scanning.

## Spec values

1. A test file that names a changed file runs before the merge, alone, without selecting its whole lane.
2. An uncertain read the scan sees is printed in the plan, never dropped silently.

## Behaviour

| Concern | Rule |
|---|---|
| Text | Inspect each listed test and tracked JavaScript test helper once; scan the raw text. Comments are not removed: stripping them can drop real code, and a name in a comment only adds a test run. |
| Names | The changed file's full base name occurs as a whole word. A neighboring letter, digit, underscore or hyphen prevents a match. |
| Repeated names | Count base names among all tracked files. When a name is repeated, also require the immediate folder's name as a whole word in the test. |
| Root files | At most 40 distinct tests naming a root-level file all run. Above 40, run those also holding `__dirname` or the repository-folder helper convention `ROOT`; print the others. |
| Root hint | `ROOT` is a conservative name hint and can add tests; roots, defaults, bindings, helper exports, joins and paths are never followed or proved. |
| Built names | A test that holds the file's stem as a quoted word, its extension and (below the top) its folder's name, without the full name, may build it (`${name}.js`); print it, never run it for this, since stems such as `merge` are common. A test already counted for that file is not counted again. |
| Walks and lists | A test that walks or lists folders and names the changed file's top folder may read it; print it unless it already runs as a named reader. |
| Plan | `makePlan` returns `readers: { lane: files }` beside its selected lanes. CI adds one unsplit `_reads` job for readers outside those lanes, or an unread scan. |
| Commands | A command whose test list includes an operator, a flag, a missing file or any other non-test word is unknown; print its lane and continue scanning the others. |
| Run | Each extra reader runs under its lane's approved command and saves or reuses no green. Lane approval remains the existing execution gate. |
| Narrowing | Readers keep a complete run complete and eligible to post. A profile's `only` subset also includes that planned lane's readers. |
| Older greens | A planned lane reading a changed file outside its saved file key is forced; inside its globs that key covers the file. The `outside` rule stays. |
| Behind the base | On the temporary merge, scan files changed since the PR head too. Every lane reading one runs again with `base changed <file>`, without retained-green or file-cache reuse. |
| Version-only | A version file changed only in its version string adds no readers, including a version-only base change behind the PR. Missing or unreadable versions are scanned. |
| Time and errors | A real read error or a scan over 20 seconds discards all partial readers and records `reads not scanned: <why>`. Every check, including `local: none`, and the merge gate stop red before a lane, with the reason and `no lane ran`. |

The five regression forms share one table: a folder from `__dirname` plus `at("modes.md")`, an open join with a variable, a walk of `skills`, `ROOT + "/skills/x/modes.md"`, and `const HERE = __dirname`.
The name rules run the four named readers and print the walk; `skills/setup/SKILL.md` also selects `test/install/allow-later.test.js`.

| Threat class | Guard |
|---|---|
| A path spelling hides a reader | Match whole names without evaluating paths; exercise the five forms together. |
| Fixture config names select excessive tests | Apply the distinct-test threshold and print every excluded root-name test count. |
| An uncertain dependency disappears | Print top-folder walks and helper candidates with counts and three examples. |
| An arbitrary command word becomes a scan error | Mark that lane unknown and continue scanning usable test lists. |
| Old evidence hides a changed base dependency | Force reader lanes past both retained-green and file-cache reuse. |
| A local skip hides an unread scan | Enforce the unread guard before profile narrowing. |

## Printed, not run

Counts use distinct test files across lanes, with at most three sorted examples in each line.
An uncertain test already selected as a reader is excluded from that file's uncertain count.

| Case | Printed line and outcome |
|---|---|
| Folder walk or list | `may read <file>: <n> test files walk or list <top>/ (<first three>)` |
| Frequent root name without a folder hint | `may read <file>: <n> test files name it without a repository folder (<first three>)` |
| The stem, extension and folder of a file whose full name the test lacks | `may read <file>: <n> test files hold its stem, extension and folder (<first three>)` |
| A test helper naming the file, building its name or walking its top folder | `may read <file>: <n> test helper files name it (<first three>)` |
| A lane without a complete real test list | `readers unknown: <lane>`; other lanes are still scanned and checked. |
| A real read error or the time limit | `reads not scanned: <why>`; `_reads` is planned, and every check is red before any lane. |
| A base change invalidating a reader lane | `<lane>: base changed <file>`; that lane runs again. |

## Measured

Measured on 27 December 2026 in this Windows checkout: 2,634 tracked files.
The counts are the scan's selected and printed test files, before subtracting already planned lanes. The starting selector is the path follower, measured before the second round.

| Changed file | Starting selector | Name selector | Printed tests | Printed by stem | Printed helpers |
|---|---:|---:|---:|---:|---:|
| `skills/orchestrate/modes.md` | 11 | 12 | 85 | 0 | 5 |
| `skills/setup/SKILL.md` | 9 | 24 | 72 | 0 | 5 |
| `scripts/ship/merge-gate.js` | 4 | 6 | 504 | 1 | 68 |
| `docs/checks.md` | 2 | 3 | 592 | 4 | 89 |
| `agents/builder.md` | 19 | 19 | 123 | 0 | 13 |
| `README.md` | 3 | 35 | 0 | 0 | 2 |
| `trickster.config.json` | 14 | 121 | 62 | 0 | 23 |

| Measurement | Result |
|---|---|
| Scan and match the seven rows, fresh reader state each run | 227, 200, 195, 214 and 212 ms; median 212 ms. Modules were already loaded; test execution is excluded. |
| Raw text against comments removed, every tracked file alone | 1,523 (file, test) pairs added on 693 files, at most 28 on one file (`bin/trickster`); no pair lost. |
| Stem form run instead of printed | 2,932 more pairs on 338 files, at most 112 on one file (`scripts/ship/merge.js`); so it is only printed. |
| Root-name frequency | 183 tests name `trickster.config.json`: 121 run and 62 are printed. |
| Implementation size | `scripts/lanes/readers.js`: 181 → 141 physical lines, including comments and blanks. |

Known limit of the raw text: a comment counts toward the 40 of a root file, so comment mentions could push one over 40 and leave a test without a folder hint printed, not run. No tracked file does this today.

Folder reports deliberately count broad walks of a top folder, including walks used by test fixtures; each report still occupies one line.
The earlier path-rule estimates over 60 merges are superseded by these measurements; no CI duration is inferred from this local scan.

## Touches

| File or caller | Change |
|---|---|
| `scripts/lanes/readers.js` | Replace path following with whole names, repeated-folder disambiguation, the 40-test root threshold and counted uncertainty. Keep version filtering, the time limit and `outside`. |
| `scripts/lanes/check.js` | Apply the unread-scan guard before profile narrowing. |
| `scripts/ship/merge-gate.js` | Include readers of files moved on the base, force their lanes and print the cause. Share one reader state across head and base queries. |
| `test/unit/lane-reads.test.js` | Fresh-project CLI journey for the five forms and a 180-test root fixture; preserve command approval and cache coverage. |
| `test/unit/lane-reads-rules.test.js` | Name boundaries, names in comments, repeats, 40/41, unknown commands, real errors, behind-base stale greens and `local: none`. |
| `test/unit/lane-folders.test.js` | Register the new synthetic fixture names in its existing allowance list; retain the production-path check. |
| Existing callers | `plan-line.js`, `unapproved.js` and `plan.js` retain their reader contract. Builder collection, ready-check and lane timing remain outside reader discovery. |

**Gone or changed**: gone path-root/default/binding/export/join following; changed reader selection and printed uncertainty; no config or state format change.

**Lanes**: unit, merge.

**Build items**: 5.

**Reuse**: `matches`, `mergeBase`, `testParts`, `VERSION_FILES`, the planner's reader input and the existing `only` map.

## Alternatives and non-goals

| Angle | Decision |
|---|---|
| Tune path following | Rejected: another path spelling can still be silently missed, and roots, bindings and exports keep adding code. |
| Match names and print uncertainty | Chosen: covers helper and variable forms, admits extra tests, and makes uncertain reads visible. |
| Drop reader selection and run all lanes | Rejected: loses the saved execution time on each text change. |

Not included: tests reaching a source only through production code or a spawned script, resolving helper exports or aliases, and Codex's `related` run.
Full main and nightly runs remain the net for runtime-only dependencies.

## Design probe

Uncovered: a runtime-only dependency whose test names neither the file nor its top folder; main and nightly full runs remain the net → Spec value 2

General form: whole names in raw test text as a second plan input beside helper reach.

Wins: helper and variable forms run; uncertain walks and frequent root names are counted.

Cost: median 212 ms for the measured seven-file scan; extra readers may run conservatively.

Changeability: `readers.js` decides what names and uncertainty mean; the planner contract stays.

Loop: a changed text opens it; `_reads`, counted uncertainty and a red unread scan close it.

## Rollout

Next release and pin; no state or config migration.
This repository's pinned CI gets the new scanner with its next pin.

## Contract

`makePlan(config, files, { readers })` and `readersOf(root, lanes, { now, base })` keep their signatures.
`_reads` and `_all` remain reserved; `check --all` bypasses discovery.

| Command | Reader behaviour |
|---|---|
| `check --plan` | Prints selected readers, counted uncertainty and unknown lanes; an unread scan plans `_reads`. |
| `check`, local `ship` and merge gate | Run extra readers without saving their green; unread discovery blocks every run. |
| `check --light`, `local: none` | An unread scan is red with its reason before the local skip. |
| `check --lane _reads` | Rebuilds the diff's readers and runs those outside selected lanes; an empty or unread scan is red. |
| A profile narrowing a lane | Merges that lane's readers into its affected subset. |
| Behind-base merge or train | Readers of moved base text force their lanes with `base changed <file>`. |

## Test plan

Journey lane-reads (`test/unit/lane-reads.test.js`), in throwaway projects:

| Case | Proof |
|---|---|
| Changed skill/config | Another lane's named reader appears under `_reads` and fails when the expected text is gone. |
| Five spelling forms | The fresh project runs helper, open join, concatenation and alias readers; its walk is printed. |
| 180 root-name tests | Exactly two tests with a folder hint run; 178 are counted with three examples. |
| Unread and unknown | A real read error plans `_reads` and blocks checks; commands without a usable list are printed unknown. |
| Cache and execution | Version-only filtering, approval refusal, complete posting, profile subsets and stale lane/file greens keep their coverage. |

Rules (`test/unit/lane-reads-rules.test.js`): whole words, names in comments, regex literals that look like comment openers, built stem names, duplicate folders, unique names, 40/41 and overlapping lanes; the 20-second limit and actual read errors; three invalid command forms; a behind-base reader rejecting retained and file-cache greens; unread discovery under `local: none`; the real modes, setup, config, JSON and stylesheet readers; one tracked snapshot and one read per test.
Also run `test/unit/lane-folders.test.js` and the existing behind-base merge and train tests.

## Status

Built for the second round of #1400: name selection replaces path following, base-changed reader lanes rerun, and unread discovery blocks narrowed checks.
The measured results above replace the first-round path-rule estimates; the original first-round tests-first commit remains in history.
