<!-- template: spec -->
# Feature spec: shared primitives (story #630)

Owner decisions 03-12; audit 03-12 (grep lower bounds, re-checked against origin/main e5297be); spec review round 1
applied. Where a question would be asked, the owner takes the recommended choice: "Decided (recommended)".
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
Reuse: kept helpers, named per value; the audit extends `audit/smells.js` `count` and `audit/test-quality.js`
`measure` (the `codeSmells` / `testQuality` ratchets). New: `paths.js`, `git-args.js`, `clock.js`, `caller.js` (grep
`realpath|GLOBAL_VALUES|Atomics.wait|agent_id` in `scripts/lib`: no shared helper). Not included: the refusal/error
helper (#443 value 9); git argv and refspec builders (`ship/ship.js`, `train.js`, `base.js`, `status.js` line 55,
`codex/collect.js`: argument arrays, no parsing); wall clock reads no test pins (`codex/jobs.js`, `checks/doctor.js`).
Open questions: none.

## Spec values

1. **Path resolve and compare**: `scripts/lib/paths.js`, kept from `hooks/references-write.js` `realFuture` (the
   only copy that refuses a dangling link) and `codex/jobs.js` `outside` (existing ancestor + missing tail). Pure
   `fs`/`path`, no child process, safe in hooks. Every function takes `{ platform = process.platform }` last.
   - `realFuture(file)`: `fs.realpathSync.native` of the deepest existing ancestor, the missing tail re-joined; an
     existing dangling link or an error other than ENOENT throws. This is the path to open.
   - `pathKey(file)`: a comparison key, never a path to open: `realFuture`, a leading `\\?\` dropped (`\\?\UNC\` →
     `\\`), case-folded on win32 and darwin only. Decided (recommended): darwin folds (case-free by default); Linux
     never (`checks/setup.js`, `install/plugin-update.js` fold on Linux today: the root bug).
   - `samePath(a, b)`, `within(root, file)` (relative of the keys empty or no leading `..`, not absolute) and
     `relKey(root, file)` (that relative with `/`): any throw → false / false / null, never "inside".
   - `story/route.js` `lightFile` lowercases `relKey`'s output itself on every platform (its risky patterns assume
     lower case) and keeps its trailing `/` for folders: its outputs do not change.
2. **Git argument parsing**: `scripts/lib/git-args.js`, kept from `hooks/git-flags-parse.js` `GLOBAL_VALUES` and
   `hooks/git-flags.js` `gitFlag` (the only walk that reads `-c`, `-c<x>` and `--config-env`). Part (b) creates the
   file (a copy); part (d) deletes the hook's set and `git-flags-parse.js` re-exports it.
   - `gitGlobals(words, at = 0)` → `{ at, sub, dir, gitDir, workTree, configs: ["k=v"], unclear }`. Pure.
   - `--` ends the globals; `sub` is the first word after it and `at` points at it (`gitFlag`'s way; `gitSub`
     returning `"--"` today, git-flags.js line 39, changes with the fold).
   - `dir`: each relative `-C` joins the previous one, an absolute one resets, `-C ""` is a no-op (git's rule).
   - `--opt=value` and `--opt value` both read; `-c` keys kept as written, compared case-free by callers
     (`core.hooksPath`); a global with no value, or an unknown `-` global, sets `unclear`, never a guess.
   - Folds: `git-flags.js` `gitSub`, `gitFlag`; `git-flags-nest.js` `fedGit` (line 157); `story-refs.js`
     `storyPush` (line 91). `ESCAPED` (a backslash or backtick in the subcommand) stays in `gitFlag`.
3. **Process alive**: `scripts/lib/parent-watch.js` `pidAlive(pid, kill = process.kill)`, kept (EPERM = alive). It
   gains `run-rows.js` line 10's guard: a non-integer or pid <= 0 → false. Folds: `run-rows.js` `alive`; the copies in
   `attended-away`, `board-redesign-band`, `dashboard-part3-stop`, `journeys/shot`, `journeys/ui-look`,
   `phase2-config`, `phase6-launch`, `phase7-codex-fixes`, `phase7-codex`, `target-compare` (`*.test.js`).
   `test/board3-dead-pid.test.js` keeps its raw `process.kill(pid, 0)`: it tests the platform, not a copy.
4. **Clock and waits**: `scripts/lib/clock.js`, kept from `artifacts.js` `sleep`/`pauseAsync` and
   `test/helpers/dashboard-live.js` `until`. It requires nothing of trickster (no import cycle).
   - `sleepSync(ms)` (`Atomics.wait`), `pause(ms)` (async), `waitUntil(test, { ms, everyMs = 50, why, now =
     Date.now, pause })` → resolves when `test()` is true, else throws `why` (default `condition not met in <ms> ms`).
   - `artifacts.js` keeps exporting `sleep` and `pauseAsync` (re-exported from `clock.js`) for `ensure.js`,
     `setup-check.js`, `heavy-slot.js`, `watcher.js`. Injected `now`/`pause` keep their option names.
   - Folds (runtime): `dashboard/launch.js` `pause` and `main`'s stop loop (line 80); `dashboard/ensure.js`
     `realLauncher` `waitFor`; `ship/dev-release.js` `pause`; `lanes/worker.js` `treeGone`; `hooks/setup-check.js`
     (line 60, part (h)). (tests): `helpers/dashboard-live.js` `until`, `reader.waitFor`; `helpers/ship.js` `until`;
     `helpers/gate-lane.js`, `helpers/fake-claude.js` (their `Atomics.wait` loops).
5. **Locked state write**: `artifacts.js` `withLock`, kept; new `updateJson(file, change, options)` = under
   `withLock`: `next = change(readJson(file, fallback, { warn }))`; `if (next != null) writeJson(file, next)`; return
   `next`. `options` = `withLock`'s plus `fallback` (default `{}`) and `warn`; #443 value 2's `what` passes through.
   - Folds (runtime): `lanes/approval.js` (line 95), `lanes/cache.js` `save`/`saveFiles`. Decided (recommended):
     `codex/jobs.js` `saveJob(store, id, change)` = `updateJson(jobFile(store, id), change)`; its callers move their
     read-modify-write into `change` (`jobs.js` lines 89, 106; `collect.js` 150, 162; `partial.js` 45).
   - Folds (hooks, part (h)): `agents-status.js` `edit` (null = no write today, kept); `guided-collab.js`
     `recordTranscript`, `reloadLine` (unlocked today) with `timeoutMs: 1000`, the lock error caught: fail open (the
     prompt goes on, nothing written).
   - `known-errors.js` (text, already locked) and `agent-runs.js` (jsonl) stay on `withLock` + `writeText`.
6. **Caller identity**: `scripts/lib/caller.js` `callerOf(input, env = process.env, { logged } = {})` →
   `{ main: true }` or `{ main: false, agentId, role }`.
   - Hook input: `agent_id` a non-empty string = an agent; a number, object, array or "" = main. Never inferred from
     `agent_type`, a role match or a transcript path. `agentId` cleaned as `agent-runs.js` line 85; `role` =
     `agent_type` without its `<plugin>:` prefix, else `agentId` (as `fact-guard.js` `record`, `retro-record.js`).
   - CLI (no input): an agent when `env.TRICKSTER_AGENT` is non-empty OR `logged()` (the call-log agent,
     `call-log.js` `callerAgent`, read only when the env is unset) names one. The log stays part of the decision:
     no hook sets `TRICKSTER_AGENT` (`fact-guard.js` line 8).
   - Folds (CLI, part (f)): `story/cli.js` `caller` and lines 132, 151, 160, 166-167, 218-231; `cli-cards.js` (line
     40); `cli-inbox.js` (13, 70); `cli-more.js` (65, 84); `cli-moves.js` (25); `retro.js` `run`; `round-cap.js`;
     `sweep-apply.js` (108); `typed-set.js` `typedSet`; `lib/traps.js` (128); `agent-runs.js`; `retro-record.js`.
   - Root fixes (hooks, part (h)): `agents-status.js` `entryOf` returns null for a main caller (line 111 can match by
     role today); `guided-collab.js` `recordTranscript` records only for a main caller.
   - `lib/not-the-user.js` stays: it judges a prompt's text, not the caller.
7. **Spec review rule**: `agents/spec-reviewer.md` check 3 and `rules/feature-spec.md` (Reuse line): a spec that
   writes its own copy of a primitive the project already has (path compare, git argument parsing, process alive,
   clock/wait, locked write, caller identity; `runtime.primitives` names the files) instead of the shared one is a
   finding of kind `must-fix`, always recommended yes. Neutral words: no trickster path in the rule text.
8. **Doctor check** (`doctor --audit`): new smell kinds, counted only for kinds `runtime.primitives` names, never in
   the named file:
   - `own-realpath` (`path`): `realpathSync`. `own-pid-check` (`pid`): `process.kill(<x>, 0)` (a signal other than
     0, e.g. `process.kill(-child.pid, "SIGKILL")`, is not counted).
   - `own-git-args` (`git-args`): a quoted `--git-dir` / `--work-tree` inside `new Set(`, an array literal that is
     not a call argument, or a `===` / `.has(` compare; an argv (`git(dir, "--git-dir", …)`) is not counted.
   - These three scan `runtime.scanRoots` only; the test copies of value 3 are not counted (folded by hand).
   - `wall-clock-wait` (`clock`, `test-quality.js` over `test/**`): `Date.now()` in a `while`/`for` head, or
     `Atomics.wait`, outside a function taking `now` or `pause` (regex; `shortcut:` comment in code).
   - Per file `<file>:<kind>` in the existing ratchets: a changed file whose count rises over the base's is red in
     `check --light`, ship and the merge gate (`merge-gate.js` `auditChanged`), naming the shared file. Part (g)
     commits the counts at its own head (`--update-baseline` lowers only); part (h) brings every kind to zero.
   - Decided (recommended): the key `runtime.primitives` (map, as `docsMap`): another project gets no false red until
     it names its files; trickster's config names the six files of values 1-6.
   - Decided (recommended): `test/audit-smells.test.js` and `test/test-quality-audit.test.js` move from the unit lane
     (command and files) to the docs lane, whose `files` gain `scripts/audit/**`. Config edits by JSON parse, never
     sed; `test/shared-primitives.test.js` joins the lib lane's `command` and `files` in the first commit.

## Threats

Risky parts (d) and (h) (hooks); tests first, security review of spec and tests before the build.
- Paths (d): `..` in a missing tail after a junction; `\\?\`, `\\?\UNC\`, UNC and admin share, `\\.\` devices,
  trailing dot or space, `:stream`, 8.3 alias; a dangling link or junction (target deleted); Linux `A` vs `a`. Checks
  compare once and open `realFuture`'s result, never the input. `pathKey` drops `\\?\`: a hook that refuses `\\?\`
  (#443 value 3) checks the raw text before calling it. `referencePath` stays null on any throw.
- Git args (d): `-ccore.hooksPath=x`, `-c CORE.HOOKSPATH=x`, `-c` with no value, `--config-env=k=v` and
  `--config-env k=v`, `--git-dir=x` vs `--git-dir x`, `-C` with no value, `-C a -C ..`, `--` before the subcommand,
  an unknown global → `unclear`; `ESCAPED` kept. `GIT_DIR=` / `GIT_CONFIG_PARAMETERS` env prefixes are #443 value 8's.
- Caller (f, h): a subagent's CLI call with `TRICKSTER_AGENT` unset is an agent through the log; `agent_id` with no
  `agent_type`; `agent_id` 7, `{}`, `[]`, "".
- Lock (h): a held or stale lock in a hook never blocks the user's prompt over 1000 ms.

## Touches

Grep 03-12 against origin/main e5297be (file:function; line numbers are lower bounds).

**Files and callers**
- V1: new `lib/paths.js`; `checks/setup.js` `same`; `real` in `dashboard/ensure.js`, `dashboard/launch.js`,
  `dashboard/self-update.js`, `hooks/setup-check.js`, `install/graph.js`, `install/plugin-update.js`,
  `story/first-use.js`, `story/handoffs.js`, `lib/transcript.js`, `lanes/slowest.js`; `install/latest.js` (34),
  `install/backup.js` (73); `lib/git-hooks.js` `same`; `lib/heavy-slot.js` `cloneKey`; `story/route.js`
  `lightFile`; `story/specs.js` (78); `codex/jobs.js` `outside`; `codex/collect.js`, `codex/partial.js` (stage
  check), `codex/sweep.js` (12); `import/cli.js` (27), `lib/ui-targets.js` (35), `lib/agent-runs.js` (29),
  `story/pictures.js` (50); `lib/artifacts.js` `acquireLane`; `hooks/references-write.js` `realFuture`,
  `referencePath`; tests `helpers/fake-claude.js` `same`, `helpers/fake-cpu.js`, `helpers/dev-pin.js`.
- V2: new `lib/git-args.js`; `hooks/git-flags-parse.js` `GLOBAL_VALUES`; `hooks/git-flags.js` `gitSub`, `gitFlag`;
  `hooks/git-flags-nest.js` `fedGit`; `hooks/story-refs.js` `storyPush`.
- V3: `lib/parent-watch.js` `pidAlive`; `lib/artifacts.js` `withLock` (staleness); `dashboard/run-rows.js`.
- V4: new `lib/clock.js`; `lib/artifacts.js`; `dashboard/launch.js` `main`; `dashboard/ensure.js` `realLauncher`;
  `ship/dev-release.js`; `lanes/worker.js` `treeGone`; `hooks/setup-check.js`; the test helpers of value 4.
- V5: `lib/artifacts.js` `updateJson`; `lanes/approval.js`; `lanes/cache.js`; `codex/jobs.js` `saveJob`, `run`,
  `record`; `codex/collect.js` `collect`; `codex/partial.js`; `hooks/agents-status.js` `edit`;
  `hooks/guided-collab.js` `recordTranscript`, `reloadLine`.
- V6: new `lib/caller.js`; the CLI files of value 6; `story/call-log.js` `callerAgent`; `hooks/agents-status.js`
  `entryOf`, `start`, `begin`, `tool`, `stop`, `main` (220); `hooks/fact-guard.js` `record`, `main`;
  `hooks/git-flags.js` `gate`; `hooks/guided-collab.js` `recordTranscript`.
- V7: `agents/spec-reviewer.md` (check 3, output kinds); `rules/feature-spec.md` (template Reuse line).
- V8: `audit/smells.js` `count`; `audit/test-quality.js` `measure`; `audit/run.js` `audit`; `lib/config.js`
  (`runtime` schema line 84, defaults line 171); `trickster.config.json` (`runtime.primitives`, lanes);
  `.trickster-baselines/code-smells.json`, `test-quality.json`; `docs/specs/trickster.md` config section.

**Old tests**: break: none by design; survive: `test/references.test.js`, `test/hook-unwrap.test.js`,
`test/git-flags-nested.test.js`, `test/journeys/state.test.js` (lock text), `test/board3-dead-pid.test.js`,
`test/codex-windows-path.test.js`, `test/journeys/story-facts-by-tool.test.js` (call-log behaviour).
**Lanes**: lib, unit, install, story, codex, dashboard, ship, docs. **Build items**: 8.
**In flight**: #443 (`docs/specs/workflow-trust.md`) writes its new code (worktree-guard, push-target gate,
`lightFile` callers, value 3's compare) on `paths.js` / `git-args.js` directly, never a copy. Order: #630 (a), (b),
(c) → #443 (b) → #630 (d) → #443 (c), (f) → #630 (e), (f), (g) → #630 (h) after #443 (b) and #448 (both edit
`agents-status.js`, `fact-guard.js`). (a) unblocks #443 (b), (c); (b) unblocks #443 (f); (c) only orders before
#443 (c) (#443 value 2 edits `withLock` in the same file).

## Alternatives and non-goals

Won: extend the kept helper over a new one; the existing smells ratchet over a new audit; a config key over
trickster paths in the audit; hook folds interleaved with #443 so a fold never rebases a security change. Lost: one
`primitives.js` for all six (a hook would load code it never uses); a `doctor --primitives` flag (the owner named
`doctor --audit`). Non-goals: see "Not included" above.

## Rollout

Parts in build order, each shippable alone (tests first, then the folds, `npm test` green):
- (a) value 1 runtime: `lib/paths.js`, the non-hook folds, `lightFile` on `relKey`.
- (b) value 2: `lib/git-args.js` and its tests (new file; every fold is a hook, in (d)).
- (c) value 5 runtime: `updateJson`, `saveJob`'s new shape and the runtime folds.
- (d) risky, hooks for values 1, 2: `references-write.js`, `git-flags*.js`, `story-refs.js`.
- (e) values 3, 4: the `pidAlive` guard, `lib/clock.js`, runtime and test folds.
- (f) value 6: `lib/caller.js` and the CLI folds.
- (g) values 7, 8: the review rule, the audit kinds, `runtime.primitives`, the lane moves, counts at its own head.
- (h) risky, hooks for values 4, 5, 6: `agents-status.js`, `fact-guard.js`, `guided-collab.js`, `setup-check.js`;
  every kind's count reaches zero.
Pin window: hooks ship in the same pinned copy as `scripts/lib/`, so a hook never misses a shared file; an older
copy's schema refuses `runtime.primitives` (add it after `trickster update`). Migration: none (absent key = kinds
off). Undo: each part reverts alone; a reverted fold puts its baseline row back.

## Contract

Kept: every folded function's name, arguments and output (`lightFile` included); `withLock`'s options and lock
text (#443 value 2 owns its change); hook exit codes and messages. Changed: path compare never case-folds on Linux;
`pidAlive` false for a pid <= 0 or a non-integer, so a lock file holding pid 0 (alive today: `process.kill(0, 0)`
signals the group) now goes stale; the CLI's agent refusals also count the call log's agent (cards, inbox answers,
sweep apply, retro, drop, tick); codex job records and `guided-collab` state written under a lock; a subagent's
transcript no longer recorded; a main caller never matches an agent entry. Added: `paths.js` `realFuture`,
`pathKey`, `samePath`, `within`, `relKey`; `git-args.js` `GLOBAL_VALUES`, `gitGlobals`; `clock.js` `sleepSync`,
`pause`, `waitUntil`; `artifacts.js` `updateJson`; `caller.js` `callerOf`; `runtime.primitives`; four smell kinds.

## Test plan

Rules, paths (`test/shared-primitives.test.js`, new, lib lane; temp folders with spaces and non-ASCII): an 8.3 name
and its long name, upper and lower case on win32, a junction, `\\?\C:\…` → same; `platform: "linux"` `A` vs `a` →
different; a missing tail under a junction resolves through it, a `..` in it → `within` false; a dangling link or
junction throws in `realFuture`, false in `samePath`/`within`, null in `relKey`; `w443` vs `w4430` → not within;
`lightFile` outputs equal to today's for the `work-router` rows (`test/work-router.test.js`, story).
Rules, git args (same file): `-C a -C b --git-dir=x --work-tree y -c core.hooksPath=z push` → dir `a/b`, gitDir,
workTree, configs, sub `push`; `-C /abs` resets, `-C ""` no-op; every git-args row of Threats; `-- push` → sub
`push`. The hook suites (`test/hook-unwrap.test.js`, `test/git-flags-nested.test.js`, install) pass after (d).
Rules, clock (same file): `waitUntil` with a fake `now` and `pause` resolves at the 3rd poll and throws `why` past
`ms` without real time passing; `sleepSync(20)` waits >= 20 ms.
Rules, caller (`test/watch-and-learn-lib.test.js`, lib, describe `callerOf`): `agent_id` "", 7, `{}`, `[]` or
missing → main; `trickster:builder` with `agent_id` → role `builder`; `agent_type` alone → main; env set: agent.
Journey caller (`test/journeys/story-facts-by-tool.test.js`, story): a logged agent `story answer`, `restore`,
`traps flush`, `fact --force` with `TRICKSTER_AGENT` unset → refused; a main call with an agent running in the
window keeps today's result.
Journey pid (`test/phase2-config.test.js`, lib): own pid → true; `helpers/board3.js` `deadPid` → false; 0, -1,
`"12"`, 1.5 → false; a fake `kill` throwing EPERM → true.
Journey lock (`test/journeys/state.test.js`, lib): N children on one counter through `updateJson` → exact count;
`change` returning undefined or null writes nothing; a held lock → today's `is locked by pid <n> (` error; a lock
file with pid 0 is taken over as stale; a codex job finished by two writers keeps both fields.
Journey hooks (`test/phase1-hooks.test.js`, unit, after (h)): a subagent's UserPromptSubmit leaves the session's
transcript path; two hooks writing `reload-seen.json` at once leave valid JSON; a held `reload-seen.json` lock
delays the prompt by <= 1000 ms and writes nothing; a main-conversation stop leaves an agent entry of that role.
Threat rows (`test/references.test.js`, `test/hook-unwrap.test.js`, after (d)): each paths and git-args line of
Threats through the hook → the same refusal as before the fold.
Review rule (`test/phase4b-docs.test.js`, docs): `agents/spec-reviewer.md` and `rules/feature-spec.md` name
`must-fix` for a copied primitive and contain no `scripts/lib/` path.
Audit (`test/audit-smells.test.js`, docs lane after (g)): each runtime kind outside the named file → counted; in it
→ not; no `runtime.primitives` → none; `git(dir, "--git-dir", …)` and `process.kill(-pid, "SIGKILL")` → not
counted; a rise on a changed file → red naming the shared file. (`test/test-quality-audit.test.js`, docs lane):
`while (Date.now() < end)` → `wall-clock-wait`; a test calling `waitUntil` → none.
Test files: `test/shared-primitives.test.js` (new), `test/watch-and-learn-lib.test.js`,
`test/journeys/story-facts-by-tool.test.js`, `test/phase2-config.test.js`, `test/journeys/state.test.js`,
`test/phase1-hooks.test.js`, `test/references.test.js`, `test/hook-unwrap.test.js`,
`test/git-flags-nested.test.js`, `test/work-router.test.js`, `test/phase4b-docs.test.js`,
`test/audit-smells.test.js`, `test/test-quality-audit.test.js`.

## Known limits

- #443 value 3's "win32 compare lowercased" is `paths.js` `pathKey`; #443's spec names it when it next changes.
- Darwin folds case although a case-sensitive APFS volume exists; such a volume compares wrong, as today on win32
  with per-folder case sensitivity.
- The caller tests sit in `test/watch-and-learn-lib.test.js` (the `not-the-user` home), under describe `callerOf`.
- Part (g) re-counts the baseline at its own head; a copy added between (g) and (h) by another story is red there.
- The call log's own limits stay (`call-log.js` header): a command hidden from the log may err either way.

## Status

Spec written 03-12; review round 1 (CHANGES on 71adf0c) applied: M1-M3, H1-H6; lows in Known limits. Next: tests
first for part (a). Risky route: parts (d), (h) (hooks); they keep the security and isolation reviews.
