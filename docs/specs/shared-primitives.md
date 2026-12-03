<!-- template: spec -->
# Feature spec: shared primitives (story #630)

Owner decisions 03-12; audit 03-12 (grep lower bounds, re-checked against origin/main e5297be). Where a question
would be asked, the owner takes the recommended choice: each is marked "Decided (recommended)".
Feature: shared primitives
Goal: one place each for path resolve/compare, git argument parsing, process alive, clock and waits, locked state
write and caller identity, so a Windows fault (8.3 names, case, junctions, `\\?\`) is fixed once, at the root.
Who: every trickster script and hook; builders and reviewers of later stories (#443 first).
Flow: a script needs a primitive → it requires the shared file; a spec that copies one → spec-reviewer must-fix; a
new copy in code → `doctor --audit` red on the changed file (check --light, ship, merge gate).
Who can do what: no new command or permission; the audit and the review only refuse.
Created / changed: new `scripts/lib/paths.js`, `git-args.js`, `clock.js`, `caller.js`; `lib/artifacts.js`
`updateJson`; config key `runtime.primitives`; new smell kinds and their baseline rows. Ends / cleanup: each copy is
deleted in the part that folds it; its baseline row drops with it (the ratchet only lowers).
Settings: `runtime.primitives` (map kind → shared file, default `{}` = the audit kinds off). Notifications: none new;
refusal and error output is #443 value 9 (saved cause record, `cause:` last line), not redone here.
Reuse: kept helpers, named per value below; the audit extends `scripts/audit/smells.js` `count` and
`audit/test-quality.js` `measure` (the `codeSmells` / `testQuality` ratchets), never a new audit. New: `paths.js`,
`git-args.js`, `clock.js`, `caller.js` (grep `realpath|GLOBAL_VALUES|Atomics.wait|agent_id` in `scripts/lib`: no
shared helper). Not included: the refusal/error helper (#443 value 9); git argv and refspec builders
(`ship/ship.js`, `ship/train.js`, `ship/base.js`, `codex/collect.js`: argument arrays already, no parsing); wall
clock reads in logic that no test pins (`codex/jobs.js` `record`, `checks/doctor.js`). Open questions: none.

## Spec values

1. **Path resolve and compare**: `scripts/lib/paths.js`, kept from `hooks/references-write.js` `realFuture` (the
   only copy that refuses a dangling link) and `codex/jobs.js` `outside` (existing ancestor + missing tail).
   - `realFuture(file)`: `fs.realpathSync.native` of the deepest existing ancestor, the missing tail re-joined; an
     existing dangling link or an error other than ENOENT throws.
   - `canonical(file)`: `realFuture`, a leading `\\?\` dropped (`\\?\UNC\` → `\\`), then case-folded on win32 and
     darwin only. Decided (recommended): darwin folds too (case-free by default); Linux never folds (today
     `checks/setup.js`, `install/plugin-update.js` and `story/route.js` fold on Linux: the root bug).
   - `samePath(a, b)`: `canonical(a) === canonical(b)`; any throw → false (never `path.resolve` text compare).
   - `within(root, file)`: `path.relative(canonical(root), canonical(file))` is empty or has no leading `..` segment
     and is not absolute. `relKey(root, file)`: that relative path with `/` separators (`route.js` `lightFile` keeps
     its trailing `/` for folders on top).
   - Decided (recommended): one file of pure `fs`/`path` functions, no child process, safe to require from hooks.
2. **Git argument parsing**: `scripts/lib/git-args.js`, kept from `hooks/git-flags-parse.js` `GLOBAL_VALUES` and
   `hooks/git-flags.js` `gitFlag` (the only walk that reads `-c`, `-c<x>` and `--config-env`).
   - `GLOBAL_VALUES` moves here (the hook file re-exports it).
   - `gitGlobals(words, at = 0)` → `{ at, sub, dirs: [-C values in order], gitDir, workTree, configs: ["k=v"],
     unclear }`; `--` ends the globals; `--opt=value` forms read; a global abbreviation sets `unclear` (as
     `pastOptions`'s `onUnclear`), never a guess. Pure: never runs git.
   - Folds: `git-flags.js` `gitSub`, `gitFlag` (its `core.hooksPath` test reads `configs`), `git-flags-nest.js`
     `fedGit` (line 157), `story-refs.js` `storyPush` (line 91). #443 value 8 resolves `-C`/`--git-dir`/
     `--work-tree` through it.
3. **Process alive**: `scripts/lib/parent-watch.js` `pidAlive`, kept (EPERM = alive). It gains the guard from
   `dashboard/run-rows.js` line 10: a non-integer or pid <= 0 → false. Folds: `run-rows.js` `alive`; the test copies
   in `attended-away`, `board-redesign-band`, `dashboard-part3-stop`, `journeys/shot`, `journeys/ui-look`,
   `phase2-config`, `phase6-launch`, `phase7-codex-fixes`, `phase7-codex`, `target-compare` (`*.test.js`).
   `test/board3-dead-pid.test.js` keeps its raw `process.kill(pid, 0)`: it tests the platform, not a copy.
4. **Clock and waits**: `scripts/lib/clock.js`, kept from `lib/artifacts.js` `sleep`/`pauseAsync` and
   `test/helpers/dashboard-live.js` `until`.
   - `sleepSync(ms)` (`Atomics.wait`), `pause(ms)` (async), `waitUntil(test, { ms, everyMs = 50, why, now =
     Date.now, pause })` → resolves when `test()` is true, else throws `why` (default `condition not met in <ms> ms`).
   - Every injected `now`/`pause` keeps its option name (`withLock`'s `pause`, `isRunning`'s `now`).
   - Folds (runtime): `artifacts.js` `sleep`, `pauseAsync`; `dashboard/launch.js` `pause` and the stop loop in
     `main` (line 80); `dashboard/ensure.js` `realLauncher` `waitFor`; `ship/dev-release.js` `pause`;
     `lanes/worker.js` `treeGone`. (tests): `helpers/dashboard-live.js` `until`, `reader.waitFor`;
     `helpers/ship.js` `until`; `helpers/gate-lane.js`, `helpers/fake-claude.js` (their `Atomics.wait` loops).
5. **Locked state write**: `scripts/lib/artifacts.js` `withLock`, kept; new `updateJson(file, change, options)` =
   `withLock(file, () => { next = change(readJson(file, fallback)); if (next !== undefined) writeJson(file, next);
   return next; }, options)`. `options` are `withLock`'s plus `fallback` (default `{}`); #443 value 2's lock label
   `what` passes through it unchanged.
   - Folds (runtime): `lanes/approval.js` (line 95), `lanes/cache.js` `save`/`saveFiles`, `codex/jobs.js` `saveJob`
     (today unlocked). (hooks): `guided-collab.js` `recordTranscript`, `reloadLine` (today unlocked
     read-modify-write); `agents-status.js` `edit` keeps `withLock` with its own write (it returns null = no write;
     Decided (recommended): `change` returning `undefined` or `null` both mean no write, so `edit` folds too).
   - `known-errors.js` (text, already locked) and `agent-runs.js` (jsonl text) stay on `withLock` + `writeText`.
6. **Caller identity**: `scripts/lib/caller.js` `callerOf(input, env = process.env)` →
   `{ main: true }` or `{ main: false, agentId, role }`.
   - Hook input: `agent_id` a non-empty string = an agent; else the main conversation. Never inferred from
     `agent_type` alone, a role match or a transcript path. `agentId` cleaned as `agent-runs.js` line 85; `role` =
     `agent_type` without its `<plugin>:` prefix, else `agentId` (as `fact-guard.js` `record`, `retro-record.js`).
   - CLI (no input): `env.TRICKSTER_AGENT` non-empty = an agent of that role. `story/cli.js` `caller()` keeps its
     call-log fallback for the "who" label only; every "is this an agent" test reads `callerOf`.
   - Root fixes: `agents-status.js` `entryOf` returns null for a main caller (today line 111 can match an entry by
     role with no `agent_id`); `guided-collab.js` `recordTranscript` records only for a main caller (a subagent's
     transcript must not replace the session's).
   - `lib/not-the-user.js` stays: it judges a prompt's text, not the caller.
7. **Spec review rule**: `agents/spec-reviewer.md` check 3 and `rules/feature-spec.md` (Reuse line) say: a spec
   that writes its own copy of a primitive the project already has (path compare, git argument parsing, process
   alive, clock/wait, locked write, caller identity; `runtime.primitives` names the files) instead of using the
   shared one is a finding of kind `must-fix`, always recommended yes. Neutral words only: no trickster path in
   the rule text; the kinds are generic, the files come from the project's config.
8. **Doctor check** (`doctor --audit`): new smell kinds, counted only for kinds `runtime.primitives` names, never
   inside the named file:
   - `own-realpath` (kind `path`): `realpathSync` in a scanned file.
   - `own-git-args` (kind `git-args`): a string literal `"--git-dir"` or `"--work-tree"` (either quote).
   - `own-pid-check` (kind `pid`): `process.kill(<x>, 0)`.
   - `wall-clock-wait` (kind `clock`, in `test-quality.js` over `test/**`): `Date.now()` in a `while`/`for` head,
     or `Atomics.wait`, outside a function that takes `now` or `pause` (regex on the head; shortcut noted in code).
   - Counted per file as `<file>:<kind>` in the existing ratchets: a changed file whose count rises over the base's
     is red in `check --light`, ship and the merge gate (`merge-gate.js` `auditChanged`), the line naming the
     shared file to use. The part that adds a kind commits today's counts (`--update-baseline` lowers only); each
     fold part lowers them.
   - Decided (recommended): the key `runtime.primitives` (map, as `docsMap`), so another project gets no false red
     until it names its own shared files; trickster's config names the six files of values 1-6.
   - Decided (recommended): `test/audit-smells.test.js` and `test/test-quality-audit.test.js` move from the unit
     lane to the docs lane, and the docs lane's `files` gain `scripts/audit/**` (the owner: it runs in the docs lane).

## Touches

Grep 03-12 against origin/main e5297be (file:function; line numbers are lower bounds).

**Files and callers**
- V1: new `lib/paths.js`; folds `checks/setup.js` `same`; `dashboard/ensure.js`, `dashboard/launch.js` `isOurs`,
  `dashboard/self-update.js`, `hooks/setup-check.js`, `install/graph.js`, `install/plugin-update.js`,
  `story/first-use.js` (each `real`); `install/latest.js` (line 34), `install/backup.js` (line 73);
  `lib/git-hooks.js` `same`; `lib/transcript.js`, `lib/heavy-slot.js` `cloneKey`, `story/handoffs.js` `real`;
  `story/route.js` `lightFile`; `story/specs.js` (line 78); `codex/jobs.js` `outside`; `codex/collect.js`,
  `codex/partial.js` (stage check), `codex/sweep.js` (line 12); `import/cli.js` (line 27), `lib/ui-targets.js`
  (line 35), `lib/agent-runs.js` (line 29), `story/pictures.js` (line 50); `lanes/slowest.js` `real`;
  `lib/artifacts.js` `acquireLane`; `hooks/references-write.js` `realFuture`, `referencePath`; tests
  `helpers/fake-claude.js` `same`, `helpers/fake-cpu.js`, `helpers/dev-pin.js`.
- V2: new `lib/git-args.js`; `hooks/git-flags-parse.js` `GLOBAL_VALUES`; `hooks/git-flags.js` `gitSub`, `gitFlag`;
  `hooks/git-flags-nest.js` `fedGit`; `hooks/story-refs.js` `storyPush`.
- V3: `lib/parent-watch.js` `pidAlive`; `dashboard/run-rows.js` `alive`, `isRunning`; the ten test files of value 3.
- V4: new `lib/clock.js`; `lib/artifacts.js` `sleep`, `pauseAsync`; `dashboard/launch.js` `main`;
  `dashboard/ensure.js` `realLauncher`; `ship/dev-release.js`; `lanes/worker.js` `treeGone`; test helpers of value 4.
- V5: `lib/artifacts.js` `withLock`, new `updateJson`; `lanes/approval.js`; `lanes/cache.js`; `codex/jobs.js`
  `saveJob`; `hooks/agents-status.js` `edit`; `hooks/guided-collab.js` `recordTranscript`, `reloadLine`.
- V6: new `lib/caller.js`; `hooks/agents-status.js` `entryOf`, `start`, `begin`, `tool`, `stop`, `main` (line
  220); `hooks/fact-guard.js` `record`, `main`; `hooks/git-flags.js` `gate`; `hooks/guided-collab.js`
  `recordTranscript`; `lib/agent-runs.js` (line 85); `story/retro-record.js` (line 40); `story/cli.js` (lines 132,
  151, 160, 166-167).
- V7: `agents/spec-reviewer.md` (check 3, output kinds); `rules/feature-spec.md` (template Reuse line).
- V8: `audit/smells.js` `count`; `audit/test-quality.js` `measure`; `audit/run.js` `audit`; `lib/config.js`
  (`runtime` schema line 84, defaults line 171); `trickster.config.json` (`runtime.primitives`, docs lane);
  `.trickster-baselines/code-smells.json`, `test-quality.json`; `docs/specs/trickster.md` config section.

**Old tests**: break: none by design (behaviour kept); `test/work-router.test.js` gains a Linux case-sensitive
row (value 1). Survive: `test/references.test.js`, `test/hook-unwrap.test.js`, `test/git-flags-nested.test.js`,
`test/journeys/state.test.js` (lock text), `test/board3-dead-pid.test.js`, `test/codex-windows-path.test.js`.
**Lanes**: lib, unit, install, story, codex, dashboard, ship, docs. **Build items**: 8.
**In flight**: #443 (`docs/specs/workflow-trust.md`): its parts (b) (`route.js` `lightFile`, git diff args),
(c) (`withLock`, worktree-guard path compare) and (f) (push target `-C`/`--git-dir`) use values 1, 2 and 5, so
#630 parts (a)-(c) land before them; #443 value 2 changes `withLock`'s lock file after #630 (c), through
`updateJson` unchanged.

## Alternatives and non-goals

Won: extend the kept helper over a new one; the existing smells ratchet over a new audit; a config key over
trickster paths in the audit; hook copies folded last. Lost: one `primitives.js` for all six (a hook would load
the lock and clock code it never uses); a new `doctor --primitives` flag (the owner named `doctor --audit`).
Non-goals: see "Not included" above.

## Rollout

Parts in build order, each shippable alone (tests first, then the folds, `npm test` green):
- (a) value 1 runtime: `lib/paths.js` and the non-hook folds of value 1. Unblocks #443 (b), (c).
- (b) value 2 runtime: `lib/git-args.js` (source of `GLOBAL_VALUES` and `gitGlobals`); hooks keep their copy until
  (g). Unblocks #443 (b), (f).
- (c) value 5 runtime: `updateJson` and its runtime folds. Unblocks #443 (c).
- (d) values 3, 4: `pidAlive` guard, `lib/clock.js`, runtime and test folds.
- (e) value 6 runtime: `lib/caller.js`; `story/cli.js`, `agent-runs.js`, `retro-record.js`.
- (f) values 7, 8: the review rule, the audit kinds, `runtime.primitives`, today's counts in the baselines (every
  copy left is a hook copy).
- (g) risky, hooks for values 1, 2: `references-write.js`, `setup-check.js`, `git-flags*.js`, `story-refs.js`.
- (h) risky, hooks for values 5, 6: `agents-status.js`, `fact-guard.js`, `guided-collab.js`; the baselines reach
  zero for every kind.
Pin window: an older pinned copy's schema refuses `runtime.primitives` (add it after `trickster update`). Migration:
none (absent key = kinds off). Undo: each part reverts alone; a reverted fold puts its baseline row back.

## Contract

Kept: every folded function's name, arguments and output; `withLock`'s options and lock text (#443 value 2 owns
its change); hook exit codes and messages. Changed: path compare never case-folds on Linux; `pidAlive` false for a
pid <= 0 or a non-integer; codex job records and `guided-collab` state written under a lock; a subagent's transcript
no longer recorded; a main caller never matches an agent entry. Added: `paths.js` `realFuture`, `canonical`,
`samePath`, `within`, `relKey`; `git-args.js` `GLOBAL_VALUES`, `gitGlobals`; `clock.js` `sleepSync`, `pause`,
`waitUntil`; `artifacts.js` `updateJson`; `caller.js` `callerOf`; `runtime.primitives`; four smell kinds.

## Test plan

Rules, paths (`test/shared-primitives.test.js`, new, lib lane; temp folders with spaces and non-ASCII letters): an
8.3 short name and its long name, upper and lower case on win32, a junction to the folder, `\\?\C:\…` → same;
Linux `A` vs `a` → different; a missing tail under a junction resolves through it; a dangling link throws in
`realFuture`, false in `samePath`; `within` refuses `w443` vs `w4430` and `..`; `lightFile` keeps its outputs.
Rules, git args (same file): `-C a -C b --git-dir=x --work-tree y -c core.hooksPath=z push` → dirs, gitDir,
workTree, configs, sub `push`; `--config-env=core.hooksPath=V`; `-- push` ends; `--git-d x` → unclear; the hook
suites (`test/hook-unwrap.test.js`, `test/git-flags-nested.test.js`, install lane) pass unchanged after (g).
Rules, clock (same file): `waitUntil` with a fake `now` and `pause` resolves at the 3rd poll and throws `why` past
`ms` without real time passing; `sleepSync(20)` waits >= 20 ms.
Rules, caller (`test/watch-and-learn-lib.test.js`, lib): `agent_id` "" or missing → main; `agent_type`
`trickster:builder` with `agent_id` → role `builder`; `agent_type` without `agent_id` → main; env `TRICKSTER_AGENT`.
Journey pid (`test/phase2-config.test.js`, lib): own pid → true; a dead pid (`helpers/board3.js` `deadPid`) → false; 0, -1,
`"12"`, 1.5 → false; EPERM → true (fake `kill`).
Journey lock (`test/journeys/state.test.js`, lib): N children on one counter through `updateJson` → exact count;
`change` returning undefined or null writes nothing; a held lock → today's `is locked by pid <n> (` error.
Journey hooks (`test/phase1-hooks.test.js`, unit, after (h)): a subagent's UserPromptSubmit does not replace the
session's transcript path; two hooks writing `reload-seen.json` at once leave valid JSON; a main-conversation stop
with an agent entry of the same role leaves the entry.
Review rule (`test/phase4b-docs.test.js`, docs): `agents/spec-reviewer.md` and `rules/feature-spec.md` name
`must-fix` for a copied primitive and contain no `scripts/lib/` path.
Audit (`test/audit-smells.test.js`, docs lane after (f)): a fixture with each runtime kind outside the named file →
counted; inside it → not; without `runtime.primitives` → none; a rise over the baseline on a changed file → red,
naming the shared file. (`test/test-quality-audit.test.js`, docs lane): a test with `while (Date.now() < end)` →
`wall-clock-wait`; one calling `waitUntil` → none.
Test files: `test/shared-primitives.test.js`, `test/watch-and-learn-lib.test.js`, `test/phase2-config.test.js`,
`test/journeys/state.test.js`, `test/phase1-hooks.test.js`, `test/phase4b-docs.test.js`,
`test/audit-smells.test.js`, `test/test-quality-audit.test.js`, `test/hook-unwrap.test.js`,
`test/git-flags-nested.test.js`, `test/work-router.test.js` (one new: `test/shared-primitives.test.js`).

## Status

Spec written 03-12 from the owner's decisions and the audit; no spec review yet. Next: spec-reviewer, then tests
first for part (a). Risky route: parts (g), (h) (hooks); they keep the security and isolation reviews.
