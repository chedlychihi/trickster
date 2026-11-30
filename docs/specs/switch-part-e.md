# Feature spec: switch must part E, audits (story #379)

The audit rows of the owner's switch triage (30-11, `docs/parity.md` "Switch triage"): code-smell counts with a
ratchet, docs hygiene, the slowest test files after a check, and one checks-concept doc. Owner values 30-11.

## Reuse

- scripts/audit/run.js (`audit`, `sourcesOf`) and baseline.js: the smell counts are a fourth baseline area, `codeSmells`
  (`.trickster-baselines/code-smells.json`, keys `<file>:<kind>` as testQuality's), read, lowered and written like the
  others; `--update-baseline` lowers a key and records a new one, never raises a recorded one. The owner's
  "audit-baseline.json" is this area file (the baselines are one file per area since #20).
- scripts/ship/merge-gate.js judges findings with the base's baselines: a raised count is a finding in its file, so a PR
  that raises one fails the gate with no new gate code.
- doc-lines.js / doc-templates.js (a finding `{ file, text }`, no baseline) for the docs hygiene findings.
- scripts/lanes/runner.js passes each lane its env; check.js prints the lane lines. Node's test runner takes a custom
  reporter through `NODE_OPTIONS` (`--test-reporter`, `--test-reporter-destination`).
- new: none exists for smells, dead paths, prompt lines or headers (searched scripts/audit, scripts/checks, docs-check).

## Spec values

1. Code smells. `doctor --audit` counts, per `.js`/`.cjs`/`.mjs` file under `runtime.scanRoots` (`.json` for duplicate
   keys), four kinds:
   - `silent-catch`: a `catch` block with no statement (empty or comments only) and `.catch(() => {})`;
   - `import-cycle`: a cycle of relative `require`/`import` between scanned files, counted once, charged to the cycle's
     first file in path order;
   - `window-child`: a `spawn`, `spawnSync`, `exec`, `execSync`, `execFile`, `execFileSync` or `fork` call whose own
     argument text lacks `windowsHide` (an options variable counts);
   - `duplicate-key`: a key given twice in one object of a `.json` file.
   A count over the file's `codeSmells` baseline is a finding: `<file>: <n> <kind>, baseline <m>`. This repo's config
   gains `runtime.scanRoots` `["bin", "scripts", "hooks"]` and its baselines are recorded in the build.
2. Docs hygiene, findings with no baseline:
   - `dead-path`: in README.md, CLAUDE.md, AGENTS.md and `docs/**/*.md` outside `docs/specs/` (specs name planned and
     old files), a backticked path (a `/`, a file extension, an optional `:<lines>`) whose first segment is a top-level
     folder of the project not starting with `.`, or a relative markdown link, that names no file. Text with `<`, `*`,
     `{`, `$` or `://` is no path.
   - `agent-prompt`: under `docs/` (skills/ and agents/ are not read), a line beginning (after `>`, a list marker or
     `**`) with "You are ", "Your job" or "Your task", or two or more lines in a row beginning with "Do not".
   - `no-header`: a script under `runtime.scanRoots` whose first line (after a `#!` line) is not a `//` or `/*`
     comment (the toolbox header). The build adds the missing headers.
3. Slowest files. The runner gives each lane `TRICKSTER_FILE_TIMES` (a temp JSON file) and adds the file-times reporter
   (`scripts/lanes/file-times.js`: the duration of each file's top-level tests, summed, `{ "<file>": ms }`) to the
   lane's `NODE_OPTIONS` beside the default spec reporter (each option double-quoted, the reporter as a `file:` URL:
   Windows and paths with spaces); loaded, the reporter takes its options and the file's name out of the env, so a
   `node --test` a test starts runs without them. A lane of another runner may write that file itself. After
   the lanes that ran (cached ones have no times), when any file took over 20 s, `trickster check` ends with one line,
   "Slowest: <file> <s> s, …": the 5 slowest files of all lanes, slowest first, paths relative to the project root
   with `/`, whole seconds rounded. None over 20 s: no line.
4. Checks concept. `docs/checks.md` has three sections, `## PR checks`, `## The local gate`, `## The release run`;
   README.md and docs/specs/trickster.md link it; the nightly run is dropped (parity's "Checks concept" row done,
   pointing at docs/checks.md).

## Ends / cleanup

The times file is removed after its lane's result is read.

## Settings

None: the 20 s line, the top 5 and the smell kinds are fixed values. `runtime.scanRoots` (existing) scopes smells and
headers.

## Touches

scripts/audit/run.js, baseline.js (area `codeSmells`), new audit modules, scripts/lanes/runner.js, worker.js,
check.js, new scripts/lanes/file-times.js, trickster.config.json (`runtime.scanRoots`), `.trickster-baselines/`, the
headers of 28 scripts, docs/checks.md, README.md, docs/specs/trickster.md, docs/parity.md rows (silent catches,
toolbox, checks concept, dead paths, the four smells, docs prompts, nightly).

## Not included

Object-literal duplicate keys in `.js`; a toolbox doc generated from the headers; per-test (not per-file) times.

## Test plan

- Smells: each kind counted and named with its file (silent catch empty and comment-only, `.catch(() => {})`; a
  two-file cycle; a spawn with and without `windowsHide`; a JSON duplicate key, the same key in two objects clean);
  `--update-baseline` records them and the audit is clean; one more in the same file fails naming the kind; removed
  and lowered, adding it back fails; judged by an empty baselines folder (the merge gate's base) a smell is a finding.
- Docs hygiene: a dead backticked path and a dead link found; a live path, a `.trickster/` path, a shorthand without a
  top-level folder and a dead path in docs/specs are not; "You are" and a two-line "Do not" block under docs/ found, a
  single "Do not" line and the same text in skills/ not; a script without a header found, with `//`, `/*` or `#!` +
  comment not.
- Slowest: a lane writing `TRICKSTER_FILE_TIMES` with six files, one over 20 s → stdout's last line is the 5 slowest,
  relative paths, whole seconds; all under 20 s → no line; the reporter sums the top-level tests per file.
- Checks doc: docs/checks.md with its three sections, linked from README.md and docs/specs/trickster.md; the parity
  row done.

## Test files

New: test/audit-smells.test.js (unit lane, beside test-quality-audit.test.js; phase4-tests-first.test.js is 660 lines).
New in fix round 1: test/journeys/slowest.test.js (the Slowest line, unit lane). Extended: test/phase4b-docs.test.js
(the checks doc), test/journeys/safety.test.js (the lane's `NODE_OPTIONS`).

## Status

Spec from the owner's values of 30-11 (story #379). Tests first: the "Tests first: #379" commit (12
failing for the missing behaviour; the no-Slowest-line guard passes today).

Built: commits for the smell audit and ratchet, docs hygiene (28 script headers added), the Slowest line, and
`docs/checks.md`; this repo sets `runtime.scanRoots` to bin, scripts and hooks and records `code-smells.json`.

Fix round 1 (review of e19e120): the reporter reaches a real `node --test` lane on Windows (quoted file URL), nested
test runs drop it, window-child counts only names taken from child_process, `no-header` reads the first line; tests in
test/journeys/slowest.test.js (the Slowest tests moved there from lanes.test.js) and audit-smells.test.js; safety.test.js's
scrubbed-lane test now allows the runner's reporter `NODE_OPTIONS`.
