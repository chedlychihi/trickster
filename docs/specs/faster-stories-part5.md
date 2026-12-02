<!-- template: spec -->
# Feature spec: faster stories part 5, test only what a change touches (story #420)

Part 5 of [faster-stories](faster-stories.md). The light check and ship run only the test files that load a changed
file; the full touched lanes run once, in the merge gate (the train); the CPU-cap fix #223 is repaired. Round 1 of the
spec review (both reviews, every fix taken; the orchestrator's `decision` entries on #420) is applied.
Order (owner 02-12): story #438 ([workflow-simplify](workflow-simplify.md)) merges first; Part 5a builds on its `testGlob`.

## Owner decisions

Owner 01-12 (#420's log, "new part 5"); binding.

1. Pick tests by an import map: each test file's require graph (static require/import of relative paths, transitively)
   maps to the source files it loads. `check --light` and ship run only the test files that load a changed file, plus
   the changed test files. Unmapped cases fall back to the whole lane, named in the output: dynamic requires, child
   processes spawning scripts, non-JS files (skills, rules, config). The map is cached by file hashes.
2. Ship reuses part 1's pre-review green at the same commit; only a main merge that changes files re-runs the picked tests.
3. Full touched lanes run once, in the merge train only. #399 (the train skips lanes green on the same tree) must
   not skip a lane whose earlier green was a picked subset.
4. Fix #223 here (check and ship children stayed on CPUs 0-1 under the app cap tonight), with its regression test.

Orchestrator decisions (round 1, #420's log): no map cache file: one resolver, run every time (decision 1's "cached by
file hashes" is met by the per-file cache keyed on the graph); choice A below (open tests instead of a whole lane for
dispatching files), on the condition that Spec value 1's dispatch rule is complete; 5a branches after #410 and Part 1
merged (both touch `hooks/hooks.json` and `scripts/hooks/fact-guard.js`).

## What exists (read 02-12)

- #375's per-file cache (`scripts/lanes/cache.js` `runFileCachedLane`): a test file of a `node --test <files>` lane
  (`testParts`) is skipped when `fileHash` (its text and its transitive relative `require`s) and the lane's `fileBase`
  are unchanged since a green; `fileBase` hashes every non-test file of the lane, so any lane source change re-runs all.
- Ship runs `runCheck(ctx, { light: true, ... })` and reuses a green at the same sha (`Status.reusable`, check.js:99),
  then re-saves it (check.js:118). Its sync (`scripts/ship/base.js` `syncBase`) merges the base when behind.
- The merge gate (`scripts/ship/merge-gate.js`) reuses greens at `behindPlan` (#399, `greenLanes(..., { root })`),
  `reusable`, and the Version-parent reuse (`greenTwin`, `versionParent`); `dev-release.js` shares `localGate`.
- `bin/trickster.js` dispatches: `hook(name)` spawns `scripts/hooks/<name>.js` by a computed path. 64 of 186 test files
  launch it, so without a declared reach they are all open tests (Spec value 3).

## #223: why the lanes stayed on CPUs 0-1

`scripts/lanes/runner.js` sets the lane mask (`laneMask`, every CPU but 0-1) once, on the worker pid, before the
command starts (`setAffinity`), and relies on inheritance for the lane's processes (cmd, `node --test`, a node child per
test file). Nothing checks them afterwards. Tonight's ship logs hold stderr (auto-ship.js) and no `could not widen`
line, so the set succeeded; the lane still ran on 0-1, so the booster most likely re-caps each new process of the app it
optimizes. The #223 test only checks that the fake setter got the worker pid. Fix: a watcher per lane re-widens the
worker and its descendants until the lane ends; `rewidened > 0` on the first real run is the evidence.

## Threats

- T1, a picked subset hides a broken test (a missed edge). A picked green is not a green to any reader that does not
  ask for one (Spec value 7): the merge gate (train, `merge <pr>`, dev release) runs every touched lane in full.
- T2, the per-file cache (`lane-cache.json`) or `checks.json` forged or edited by a subagent: fact-guard refuses their
  writes from Bash, PowerShell, Monitor, Write and Edit (Spec value 9); stripping `picked` loses the green (fail closed).
  A script file or the main conversation can still forge (known limit, as in Part 1).
- T3, an unseen load (export-from, an aliased require, a Worker, a non-literal program): it makes the file dispatching,
  so its tests run as open tests; only a shell string stays unseen (known limit; the merge gate is the backstop).
- T4, the watcher outlives its lane or widens a process outside it: it exits itself when the worker or the runner is
  gone or reused, walks only processes created after their parent, and starts from constant text (Spec value 10).

## Spec values

1. One resolver, `graphOf(root, file)` exported from `scripts/lanes/cache.js`, used by `fileHash` and by the pick, run
   every time (no map file). Edges, with a literal argument (a template literal with no `${}` is literal):
   `require("<rel>")`, `import ... from "<rel>"`, bare `import "<rel>"`, `export ... from "<rel>"`, `import("<rel>")`,
   and a literal repository path of a JS file, also as `path.join(ROOT, "a", "b.js")` with literal parts (a spawned
   script); resolved as `fileHash` does (`<p>`, `.js`, `.json`, `/index.js`; outside the repository: none). A file is
   *dispatching* on: `require`/`import(` with a non-literal argument; `require` not called directly
   (`const r = require`, `module.require`, `createRequire`, `require.resolve` passed on); `fork(`, `new Worker(`;
   `spawn`/`execFile`/`exec*` whose program is not a literal (`process.execPath` or `"node"` with a non-literal script
   counts); `vm.`, `eval(`, `new Function(`; a literal specifier that is not relative, not a builtin (`node:` or
   `module.builtinModules`) and not a `package.json` dependency (self-reference, backslash or absolute paths).
2. `graph(T)`: T's edges, transitively. T is *open* when its graph holds a dispatching file (after Spec value 3).
3. Declared reach (config key `pick.reach`, optional): `{ "<entry>": { "<word>": "<script path or {1} pattern>" } }`.
   A test whose graph reaches `<entry>` and holds a literal `"<word>"` argument gets an edge to that word's script
   (`{1}`: the next literal argument, e.g. `"hook": "scripts/hooks/{1}.js"`), and `<entry>` itself counts as not
   dispatching for that test. A test reaching `<entry>` with no declared word keeps `<entry>`'s full graph and flag.
   This repo declares `bin/trickster.js`'s command table in its own `trickster.config.json`.
4. Pick, per `testParts` lane (a lane with a `testGlob` counts, its files read from the glob expansion, #438), from the changed files (`changedFiles`, plus Spec value 6's merge files): the lane's
   changed test files, the tests whose graph holds a changed file, and the open tests when any changed JS file (of any
   lane) is in some graph. The whole lane runs when a changed file the lane's `files` match is not JS, is JS in no
   test's graph (a deleted or renamed file included), is a manifest (`package.json`, the lock files `fileBase` names),
   or the lane command or `testGlob` text changed. Other lane shapes run whole. A pick that selects every file is a full run.
5. Lines: `<lane>: picked <n> of <m> test files (<k> changed files; <o> open)`; when `o` is over half of `m`, the line
   adds `mostly open: declare pick.reach`. Whole lane: `<lane>: whole lane: <file> is not JS` / `is in no test's
   import map` / `is a manifest` / `the lane command changed`.
6. Scope: `check --light` and ship's check pick. Plain `check`, `--all`, `--lane` and the merge gate run whole lanes
   (the per-file cache still applies). Ship after its sync: `syncBase` returns `from` (the head before the merge); with no
   merge the green at the same sha is reused; after one, the pick adds `git diff --name-only --no-renames <from> HEAD`.
7. Subset record, fail closed: a picked lane stays out of the entry's `lanes` and `fingerprints` and goes into
   `picked: { <lane>: <fingerprint> }`. `Status.greenLanes` and `Status.reusable` count only full lanes unless called
   with `{ picked: true }`; only check.js in `--light` mode (so ship) and Part 1's review gate pass it. A reuse writes
   nothing (check.js does not re-save a reused entry). A full run at a sha replaces that sha's picked lanes.
8. `Status.post` for an entry with picked lanes posts the description `Local checks passed (picked <n> of <m>)`.
9. fact-guard: also on `Write|Edit` (`hooks/hooks.json`): a subagent `file_path` whose basename is `runs.jsonl`,
   `checks.json` or `lane-cache.json` is refused (exit 2); `NAMED` adds `lane-cache.json`. Reads stay allowed.
10. #223 watcher, win32 with `cpuCap().capped` and a lane mask: after the worker's `setAffinity`, the runner starts
    `<SystemRoot>\System32\WindowsPowerShell\v1.0\powershell.exe -NoProfile -NonInteractive -Command <constant script>`
    (argument array, `shell: false`, `windowsHide`, no `-ExecutionPolicy`), with only the worker pid, the runner pid,
    the mask and the interval (2 s) as integers checked by `Number.isSafeInteger` (> 0); a bad value starts none. Each
    pass widens the worker and each process whose `ParentProcessId` is a walked process and whose CreationDate is at or
    after its parent's, starting from the worker whose CreationDate matches the one read at start; it prints
    `widened <pid>` per change. It exits when the worker or the runner pid is gone or the worker's CreationDate differs;
    the runner's `finally` (abort included) also kills it. Only `^widened \d+$` lines count into the lane's
    `rewidened`. `TRICKSTER_AFFINITY_WATCH` names a node script run as `process.execPath` with an argument array (seam).
11. Line: `<lane>: <n> lane processes were capped again and widened` when `rewidened > 0`. No readback probe.

## Orchestrator choices

- A. (decision) Dispatching files make their tests open (they run on any graphed changed JS) instead of a whole lane,
  on the condition that Spec value 1's dispatch rule is complete; a changed JS file in no graph still runs the whole lane.
- B. Declared reach is a config key (Nx-style), so the core stays project-neutral; this repo declares its CLI table.
- C. Pick only in `check --light` and ship; a person can always run a full plain `check`.
- D. Only `testParts` lanes are picked.
- E. `merge <pr>` shares the gate and pays the full touched lanes every time; the train pays them once per group.
- F. After a sync merge the pick adds the merge's files (conservative).
- G. #223: one long-lived watcher per lane polling every 2 s (a job object needs P/Invoke before the children start;
  `start /affinity` sets one process only).
- H. Two PRs: 5a (pick, ship reuse, subset record, fact-guard) branches after #410 and Part 1 merged; 5b (#223:
  `scripts/lanes/runner.js`, `scripts/lib/cpu.js`) has disjoint files. Route: risky for 5a (fact-guard, the merge gate's
  reuse), normal with the `windows-process` lens for 5b.

## Touches

- 5a: `scripts/lanes/cache.js` (`graphOf`, the pick into `runFileCachedLane`); `scripts/lanes/check.js` (pick, lines,
  no re-save on reuse, `{ picked }` on `--light`); `scripts/ship/status.js` (`picked`, the option, the post text);
  `scripts/ship/base.js` (`from`); `scripts/ship/ship.js`; `scripts/hooks/fact-guard.js`, `hooks/hooks.json`;
  `scripts/lib/config.js` (`pick.reach`); Part 1's review gate (`{ picked: true }`); `trickster.config.json` (reach,
  lane lists). `scripts/ship/merge-gate.js` needs no change (full is the default).
- 5b: `scripts/lanes/runner.js`, `scripts/lib/cpu.js`, `test/helpers/fake-cpu.js`.

## Known limits

- A script started through a shell string is not seen; the merge gate's full run catches what it hides.
- A test that reads a JS file as data still gets the edge: it runs more often, never less.
- No TypeScript paths or bundler aliases: such specifiers dispatch.
- A forged green by a script file or the main conversation passes until the merge gate re-runs the lane.
- The watcher leaves a re-capped process for up to 2 s; its PowerShell runs on the capped CPUs.

## Test plan

Failing first; temp folders with spaces and non-ASCII letters; every child stopped; the machine's own affinity is never
read or set (real win32 cases only touch processes the test starts, with a mask it set first; skipped under 4 CPUs).

- 5a opens with a measured replay on the last 20 merged PRs: per PR and lane, picked n of m and open count from their
  changed files, printed in the PR body; the owner hears the real gain before the build goes on.
- 5a, `test/lane-pick.test.js` (lane `ship`):
  - one fixture per form of Spec value 1: each gives an edge or makes the file dispatching, and a changed file reached
    only that way runs the test; a path outside the repository gives no edge; `graphOf` feeds `fileHash` (same set);
  - resolution per run: adding `x/index.js` beside `x.js` (or deleting `x.js`) moves the edge on the next run;
  - declared reach: a test calling `"check"` gets an edge to `scripts/lanes/check.js` only; `"hook"`, `"agents-status"`
    gets `scripts/hooks/agents-status.js`; an undeclared word keeps the entry's graph and open flag;
  - pick: a source loaded by one of 3 tests runs that one; a changed test runs itself; an open test runs on a graphed JS
    change outside its lane's `files`; `rules/x.md`, a JS file in no graph, a deleted source, `package.json` and a
    changed lane command each run the whole lane with their line; a pick of every file saves a full entry;
  - fact-guard: a subagent Write and Edit to `runs.jsonl`, `checks.json`, `lane-cache.json` and
    `echo x > <trust>/lane-cache.json` are refused; reads allowed.
- 5a, `test/journeys/lane-pick.test.js` (lane `ship`), one 3-file `node --test` lane:
  - `check --light` picks 1 of 3: the lane is under `picked`, not in `lanes`; `greenLanes` with no option finds no
    green for it; ship at the same sha reuses it and `checks.json` is unchanged; the merge gate then runs it in full;
  - a plain `check` after the picked one runs 3 of 3 and saves a full entry;
  - ship after a sync whose merge changed a file loaded by test 2 runs the branch's pick plus test 2;
  - a picked green at the PR head (behindPlan, `reusable`) and at the Version parent (dev channel) each run the lane
    in full; a full green on the same content is reused (`test/journeys/train-skips-green-lanes.test.js` stays green);
  - `Status.post` of a picked entry carries `(picked 1 of 3)`.
- 5b, `test/cpu-cap.test.js`: a capped fake win32 lane starts the watcher seam with the worker pid, runner pid and mask,
  and stops it when the lane ends; 2 `widened` lines give `rewidened: 2` and the line, an access-denied line counts
  nothing; a non-integer pid starts none; the captured spawn is the absolute PowerShell path with no env or config text;
  uncapped or non-win32 starts none.
- 5b real win32 (test-owned processes): killing the worker, or SIGKILL of the runner (a child `check` the test started),
  ends the watcher within 5 s; a sibling node process outside the worker keeps its mask while the worker's child is widened.
- Real runs (CLAUDE.md): 5a, ship in a fresh repo prints `picked n of m` and the train's gate prints a full lane; 5b,
  the owner's PC under the cap shows the lane's node processes on `0xFFFFC` (`Get-Process node`) and the widened line.

## Status

Spec round 1 fixes applied (02-12, story #420 part 5; owner decisions 1-4; orchestrator decisions above).
