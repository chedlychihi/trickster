<!-- template: spec -->
# Feature spec: faster stories part 5, test only what a change touches (story #420)

Part 5 of [faster-stories](faster-stories.md). The light check and ship run only the test files that load a changed
file. The full touched lanes run once, in the merge gate (the train). The CPU-cap fix #223 is repaired.

## Owner decisions

Owner 01-12 (the story's `decision` log entry "new part 5"); binding.

1. Pick tests by an import map. Each test file's require graph (static require/import of relative paths,
   transitively) maps to the source files it loads. `check --light` and ship run only the test files that load a changed
   file, plus the changed test files. Unmapped cases fall back to the whole lane, named in the output: dynamic requires,
   child processes that spawn scripts, and non-JS files (skills, rules, config). The map is cached by file hashes.
2. Ship reuses part 1's pre-review green at the same commit. Only a main merge that changes files re-runs the picked tests.
3. The full touched lanes run once, in the merge train only. #399 (the train skips lanes green on the same tree) must
   not skip a lane whose earlier green came from a picked subset.
4. Fix #223 here: tonight the check and ship children stayed on CPUs 0-1 under the app cap; add a regression test.

## What exists (read 02-12)

- #375's per-file cache (`scripts/lanes/cache.js` `runFileCachedLane`): a test file of a `node --test <files>` lane
  (`testParts`) is skipped when `fileHash` (its text and its transitive relative `require`s) and the lane's `fileBase`
  are unchanged since a green run. `fileBase` hashes every non-test file of the lane, so a change to any of the lane's
  source files re-runs the whole lane. Part 5 narrows that.
- Ship already runs `runCheck(ctx, { light: true, ... })` and reuses a green at the same sha (`Status.reusable`,
  check.js). Its sync (`scripts/ship/base.js` `syncBase`) merges the base when it is behind, so the head moves and
  every planned lane runs again.
- The merge gate (`scripts/ship/merge-gate.js`) reuses greens through `Status.reusable` and `Status.greenLanes`, and
  #399 through `greenLanes(..., { root })`. All of these read `checks.json` entries, which have no subset marker today.

## #223: why the lanes stayed on CPUs 0-1

`scripts/lanes/runner.js` sets the lane mask (`laneMask`, every CPU but 0-1) once, on the worker pid, before the
command starts (`setAffinity`, one PowerShell call). It relies on Windows passing the mask down to the lane's processes
(cmd, `node --test`, one node child per test file). Nothing checks those processes afterwards.

Tonight, ship's stderr went into the same log as its stdout (auto-ship.js), and no `could not widen` warning appeared
(`.trickster/auto-ship-406.log` and the others). So the set on the worker succeeded, yet the lane's processes ran on
0-1. The likely explanation: the booster applies its rule to every new process of the app it optimizes, after
creation, and that undoes the inherited mask. The #223 test (`test/cpu-cap.test.js`) only checks that the fake setter
was called with the worker pid, so it cannot see this. A probe line (Spec value 9) confirms the cause on the first
real run.

Fix: while a lane runs on a capped Windows machine, one watcher per lane widens every process under the worker that
is not on the lane mask, again and again until the lane ends.

## Threats

- T1, a picked subset hides a broken test (a missed edge, a dynamic load the parser cannot see). Backstop: a picked
  green never counts as a full green. The merge gate (train and `merge <pr>`) runs every touched lane in full
  (Spec value 6), so nothing merges on a subset.
- T2, a forged or stale map cache hides an edge. The cache lives in the trust folder (a branch can neither commit nor
  move it). Each entry is keyed by the file's content hash and the parser's format version. fact-guard refuses a
  subagent's writes to it, as for `checks.json`. The train's full run is the backstop.
- T3, a picked entry edited to look full (the `picked` field removed from `checks.json`): fact-guard already refuses
  subagent writes. A main-conversation edit stays possible (known limit, as in part 1).
- T4, the watcher outlives its lane or widens a process outside the lane. It only widens descendants of the worker
  pid. It is stopped with the lane (the worker's tree kill and the runner's `finally`), and a test stops every child.

## Spec values

1. The import map (`scripts/lanes/import-map.js`). The edges of a JS file (`.js`, `.cjs`, `.mjs`) are:
   - each `require("<rel>")`, `import ... from "<rel>"` and `import("<rel>")` with a literal relative path, resolved as
     `fileHash` does (`<p>`, `<p>.js`, `<p>.json`, `<p>/index.js`; outside the repository: no edge);
   - each literal repository path of a JS file, also when spelled as `path.join(ROOT, "a", "b.js")` with only literal
     parts after the root (a spawned script).
   A file is *dispatching* when it has a `require`/`import(` with a non-literal argument, or launches
   `process.execPath` or `node` with a non-literal script argument. `graph(T)` is T's edges, followed transitively.
   T is *open* when its graph holds a dispatching file.
2. Pick, per `testParts` lane, from the changed files (`changedFiles`, plus Spec value 5's merge files):
   - the lane's changed test files, the tests whose graph holds a changed file, and the open tests when any changed
     JS file of the lane is in some graph;
   - the whole lane when a changed file the lane's `files` match is not JS, or is JS in no test's graph, or is a
     manifest (`package.json` and the lock files `fileBase` names), or the lane command changed;
   - other lane shapes (not `node --test <files>`) always run whole.
3. Output per picked lane: `<lane>: picked <n> of <m> test files (<k> changed files)`. For a whole lane:
   `<lane>: whole lane: <file> is not JS` or `... is in no test's import map` or `... is a manifest`.
4. Scope: `check --light` and ship's check pick. Plain `check`, `check --all`, `--lane` and the merge gate run whole
   lanes (the per-file cache still applies, under the unchanged `fileBase`).
5. Ship after its sync (decision 2): `syncBase` returns the head before the merge (`from`). With no merge, ship's check
   reuses the green at the same sha as today. After a merge, the picked set comes from the branch's changed files plus
   `git diff --name-only --no-renames <from> HEAD`. A picked lane saves its green files in the per-file cache under the
   full `fileBase` (the files ran green on this exact tree).
6. Subset record: `Status.save` writes `picked: [<lane>, ...]` on the `checks.json` entry, naming the lanes that ran a
   subset (a lane whose skipped files all came from the per-file cache is full). An entry without `picked` is full (older
   entries). `Status.greenLanes` and `Status.reusable` take `{ full: true }`, which leaves picked lanes out. The merge
   gate passes it at every call (`behindPlan`, the `reusable` check, the Version-parent reuse), so #399 never skips a
   picked lane. Ship's reuse (check.js) and the part 1 review gate accept picked greens.
7. Map cache: `import-map.json` in the trust folder, `{ version, files: { "<path>": { hash, edges, dispatching } } }`.
   An entry counts only when its sha256 of the file's text matches. A different `version` or bad JSON empties the
   cache (a read never throws). It is written under `withLock` with `writeJson`. fact-guard's write refusal adds
   `import-map.json`.
8. #223 watcher: on win32 with `cpuCap().capped` and a lane mask, after the first `setAffinity` the runner starts one
   PowerShell process (`-NoProfile -NonInteractive`) for the lane. Every 2 s it walks the processes under the worker
   (`Win32_Process` by `ParentProcessId`) and sets `ProcessorAffinity` to the mask on each one that differs. It prints
   one line per widened pid. The runner stops it in `finally` (tree kill, as the worker's) and counts the lines into
   the lane result (`rewidened`). `TRICKSTER_AFFINITY_WATCH` names a node script run in its place (the tests' seam).
9. Lines: `<lane>: <n> lane processes were capped again and widened` when `rewidened > 0`. A probe after the first set
   reads back the worker's mask; a different mask prints `warning: lane <pid> mask <hex> after the set; a booster
   re-caps it`.

## Orchestrator choices

Each settles an open point with the recommended option.

- A. Spawned scripts count as edges only when their path is literal; a computed path makes the file dispatching and
  its tests open (they run on any changed JS of the lane), not a whole-lane fallback.
- B. A changed JS file in no test's graph runs the whole lane (it may be loaded at run time), named in the output.
- C. Pick only in `check --light` and ship. A plain `check` keeps whole lanes, so a person can always run a full one.
- D. Only `testParts` lanes are picked; other shapes cannot name files.
- E. `test/helpers/**` changes are picked through the graph. They still empty the per-file cache's base, as today.
- F. The subset marker is a lane list on the entry (`picked`), so old entries read as full with no migration.
- G. `merge <pr>` shares the gate code and so also never reuses a picked green.
- H. After a sync merge, the pick is the branch's files plus the merge's files: conservative, since a main change can
  break a test the branch's change also touches.
- I. Map edges are cached per file (hash-keyed). The whole map is not cached: a test's graph is rebuilt from the cached
  edges each run, which is cheap.
- J. #223 uses one long-lived watcher per lane, polling every 2 s, rather than a PowerShell call per pass: a new node
  child per test file appears every few seconds.
- K. Two PRs: 5a the pick, the ship reuse and the subset record (`scripts/lanes/**`, `scripts/ship/**`,
  `scripts/lib/**`); 5b #223 (`scripts/lanes/runner.js`, `scripts/lib/cpu.js`). The files are disjoint. Route: normal,
  5b with the `windows-process` lens.

## Touches

- 5a: new `scripts/lanes/import-map.js`; `scripts/lanes/cache.js` (`runFileCachedLane` takes the picked list);
  `scripts/lanes/check.js` (the pick in light mode, the lines, `picked` to `Status.save`); `scripts/ship/status.js`
  (`picked`, `{ full }`); `scripts/ship/merge-gate.js` (`{ full: true }`); `scripts/ship/base.js` (`from`);
  `scripts/ship/ship.js` (the merge files into the check); `scripts/hooks/fact-guard.js` (`import-map.json`);
  `trickster.config.json` lane lists for new test files.
- 5b: `scripts/lanes/runner.js`, `scripts/lib/cpu.js` (the watcher and the probe), `test/helpers/fake-cpu.js`.

## Known limits

- A script started through a shell string, by another program, or from a non-JS file is not seen; the merge gate's
  full run catches what it hides.
- A test that reads a JS file as data (not loading it) still gets the edge: harmless, it runs more often.
- The import map reads the parser's syntax only (no TypeScript paths, no bundler aliases); such projects get open tests
  or whole lanes.
- An older pinned trickster reading a new `checks.json` entry treats a picked green as full until the update.
- The watcher leaves a process re-capped for up to 2 s, and its PowerShell runs on the capped CPUs.

## Test plan

Failing first; temp folders with spaces and non-ASCII letters; every child stopped; the machine's own affinity is never
read or set.

- 5a, `test/lane-pick.test.js` (lane `ship`):
  - edges: a literal `require`, `import`, `import()` and `path.join(ROOT, "scripts", "x.js")` give edges; a variable
    `require` and a computed spawn make the file dispatching; a path outside the repository gives no edge;
  - pick: a source file loaded by one of 3 tests runs that test only; a changed test runs itself; a dispatching graph's
    test runs on any graphed JS change; a changed `rules/x.md`, a JS file in no graph, and `package.json` each run the
    whole lane with their line;
  - cache: an entry with the same hash is reused (no re-parse, counted), a changed file is re-parsed, another `version`
    and bad JSON empty the cache and the read does not throw; a subagent write to `import-map.json` is refused (fact-guard).
- 5a, `test/journeys/lane-pick.test.js` (lane `ship`), a fixture project with one 3-file `node --test` lane:
  - `check --light` after a one-source change runs 1 of 3 and saves `picked: [lane]`; a plain `check` runs 3 of 3, no `picked`;
  - ship at the same sha reuses the green; ship after a sync whose merge changed a file loaded by test 2 runs the picked
    set of the branch's files plus that file;
  - the merge gate with a picked green at the PR head runs the lane in full (no #399 reuse, no `reusable`); with a full
    green on the same content, it reuses it as today (`test/journeys/train-skips-green-lanes.test.js` stays green).
- 5b, `test/cpu-cap.test.js`:
  - regression: a capped fake win32 lane starts the watcher (`TRICKSTER_AFFINITY_WATCH`) with the worker pid and the
    lane mask, and stops it when the lane ends (its pid gone);
  - a watcher that reports 2 widened pids gives `rewidened: 2` and the line;
  - the probe's different mask prints the warning; an uncapped or non-win32 run starts no watcher.
- Real run (5b, CLAUDE.md "one real run"): the owner's PC under the cap; while a ship lane runs,
  `Get-Process node | Select-Object Id, ProcessorAffinity` shows the lane's node processes on `0xFFFFC`.

## Status

Spec ready for review (02-12, story #420 part 5; owner decisions 1-4).
