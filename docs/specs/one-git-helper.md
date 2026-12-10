<!-- template: spec v3 -->
# One git helper: every git call in scripts/ goes through scripts/lib/run.js (#836)

Audit 09-12: `gitWith` is defined twice with different error rules (`scripts/checks/files.js:11` hides git's stderr and
rewrites the message; `scripts/ship/context.js:8` throws the raw error and `trimEnd`s the output); about 55 private git
wrappers or direct calls exist in `scripts/`, 28 of them with no timeout, so a hung `git` (a credential prompt, a dead
network, a lock) hangs the whole command.

## Spec values (owner decision 10-12)

1. One helper, `scripts/lib/run.js`, with a default timeout; argument arrays, never a shell string.
2. Every private git wrapper moves onto it, both `gitWith` copies included.
3. A test rule refuses a new direct `execFileSync` / `spawnSync` / `execFile` / `spawn` / `execSync` of git outside
   `scripts/lib/run.js`.

## Decision (names the tests hold; the builder may add, never rename)

`scripts/lib/run.js` exports:

- `DEFAULT_TIMEOUT_MS` = 60000. Read per call: env `TRICKSTER_RUN_TIMEOUT_MS` (a positive integer) replaces it (tests, slow
  machines); an option `timeout` (positive ms) beats both. There is no "unbounded" value.
- `run(file, args, { cwd, input, env, timeout, maxBuffer })`: no shell (`shell: false`, `windowsHide`), stdin ignored
  unless `input`, stdout and stderr piped, utf8, `maxBuffer` 32 MiB, `killSignal: "SIGKILL"`. Returns stdout, raw
  (untrimmed). A caller that wants a trim, or "" on failure, wraps it itself.
- `RunError` (extends Error, `name: "RunError"`), the one error shape of every failure:
  `code` is `"exit"` (non-zero exit), `"timeout"` (killed by the bound) or `"spawn"` (binary not found/not startable);
  `status` (exit number or null); `stderr` (string, may be ""). The message is only `<file> <args[0]> failed (exit N)`,
  `... timed out after <N>ms` or `... could not start`: never git's stderr and never later arguments (stderr can hold
  source bytes or a URL with a token; the caller reads `error.stderr` when it may show it).
- `git(root, ...args)` = `run("git", args, { cwd: root })`.
- `gitWith(timeout)` = `git` with a bound in ms, or a function giving it per call (#715), same error shape.
  `scripts/checks/files.js` and `scripts/ship/context.js` re-export these (their callers keep their import) and lose their copy.
- A wrapper that needs more (`-c` flags, `input`, `env`, a `status` read) calls `run("git", [...])` with them, and reads
  `error.status` where it used `spawnSync(...).status`.

## Rules

- Callers keep today's results: where a wrapper trimmed, hid a failure (`catch { return "" }`) or used a longer
  bound, that stays at the call site; only the spawn moves. A 120000 ms wrapper passes `timeout: 120000`.
- No call stays unbounded; the 28 sites without a timeout take the default.
- The rule test scans `scripts/**/*.js` (not `scripts/lib/run.js`). Out of its scope, and left alone: `hooks/pinned.js:39` (a
  hook that runs before the pinned copy exists, so it cannot require lib) and `bin/`; the builder reports each if it moves.

## Wrappers found (file:line, `T` has a timeout, `-` has none)

Private wrapper functions: `checks/files.js:11` gitWith (-), `ship/context.js:8` gitWith (-), `checks/staged-lint.js:8`,
`codex/tree.js:21`, `git-guard.js:14` (-), `lib/config-base.js:5`, `lib/git-hooks.js:26` (-), `lib/source.js:21` (-),
`lib/traps.js:39`, `lib/workflow-mode.js:15` (-), `ship/auto-ship.js:15`, `story/changelog.js:9` (-), `story/cloud.js:29`,
`story/orchestrate.js:88`, `story/view.js:32`, `story/specs.js:73` runGit (-), `story/handoffs.js:25` (-),
`install/latest.js:20`, `install/source.js:24`, `install/analyse.js:13` gitText (-), `install/setup.js:35` (-),
`lanes/plan.js:35` gitIn (-), `hooks/head-fetch.js:11` (-).

Direct calls (`execFileSync`/`spawnSync`/`spawn` of `"git"`), each `file:line`: `audit/doc-lines.js:14` (-),
`checks/secrets.js:66` (-), `checks/setup.js:37,40,44`, `hooks/review-gate.js:14`, `hooks/statusline.js:23` (-),
`hooks/verdict-head.js:13`, `install/analyse.js:57` (-), `install/ci-workflow.js:30`, `install/graph.js:38` (-),
`install/setup.js:97` (-), `install/shim-run.js:21` (-), `install/suggested.js:22,23`, `install-hooks.js:13` (-),
`lanes/import-map.js:66`, `lanes/junit.js:98`, `lib/git-hooks.js:86` (-), `lib/main-checkout.js:9`,
`lib/ui-targets.js:46` (-), `profile/cli.js:43` (-), `ship/approval-carry.js:22`, `ship/dev-release.js:52` (-),
`story/check-invariants.js:85`, `story/cli-cards.js:123` (-), `story/migrate-parts.js:9,42`, `story/retro-record.js:20`,
`switch/cli.js:25` (-), `work/cli.js:46` (-), `git-guard.js:24`.
(`-` read from the 4 lines after the call; the rule test's own list is the exact one.)

## Touches

- New: `scripts/lib/run.js`, `test/unit/run-helper.test.js`, `test/unit/one-git-helper-rule.test.js`.
- Moved: every file in the lists above; the two `gitWith` files keep their exports.
- Old tests: every test of a touched module stays as it is; any that asserts the old `gitWith` error text of
  `checks/files.js` ("git <cmd> failed while checking files") is rewritten to the new message and named in the hand-off.
- `trickster.config.json`: the two new tests are in lane `unit` via `test/unit/**` (no new entry).

## Alternatives and non-goals

- A lint config or ESLint rule: refused, no dependency; a node test is the project's rule form.
- Moving `gh` or other binaries onto `run`: not now; `run` takes any file, the rule names only git.
- A shared "read or empty" variant: each call site keeps its own try/catch.

## Design probe

Uncovered: [accepted] `hooks/pinned.js:39` and `bin/` keep their own spawn (they run before lib exists); a binary other than git can still be spawned directly (non-goal).
General form: one subprocess helper decides timeout, no-shell, windowsHide, buffer and error shape for every child; git is its first rule, `gh` and others join by adding a name to the rule test.
Wins: 28 unbounded git calls get a bound; one error shape instead of two; a new caller gets all of it by default.
Cost: one module (about 50 lines) and a mechanical move of 46 files; each call site keeps its own trim and catch.
Changeability: the default is one constant plus one env override; a new binary needs no change in run.js.

## Rollout

One PR on the normal route; the move is mechanical, in groups by folder (checks, ship, story, install, lib, others),
old tests green after each group.

## Contract

Above (`Decision`). Error message shape and `code` values are held by tests.

## Reuse

Reuses: `gitWith` of `checks/files.js` (the stderr-hiding rule is kept, as the one rule) and of `ship/context.js` (the
per-call timeout function of #715); `copyTree`-style helpers are not involved. New code is `run.js` only (about 50 lines).

## Test plan

1. `test/unit/run-helper.test.js`: default bound is a finite positive number; `TRICKSTER_RUN_TIMEOUT_MS` makes the default
   kill a hung child (its pid is dead by deadline poll) with `code: "timeout"`; one error shape for exit, timeout and
   spawn failure; the message never carries stderr or later arguments while `error.stderr` does; arguments with
   spaces, quotes, `&`, `%VAR%`, `^` and non-ASCII reach the child unchanged (no shell); `git`/`gitWith` work in a repo
   whose folder has spaces and non-ASCII letters, a per-call timeout function is honoured, and a non-repo is a `RunError`.
2. `test/unit/one-git-helper-rule.test.js`: no file in `scripts/` except `scripts/lib/run.js` spawns git directly
   (fails today, listing each `file:line`); the detector sees a multi-line call and ignores a comment.

## Status

Spec and tests first written; build not started. Open: none.
