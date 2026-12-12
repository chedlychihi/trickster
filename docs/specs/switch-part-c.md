<!-- template: spec -->
# Feature spec: switch must part C, session start (story #377)

The session-start rows of the owner's switch triage (30-11, `docs/parity.md` "Switch triage"): the watcher started
with the dashboard, the setup check in the welcome hook, the suggested tools with their install commands, the
dashboard and watcher started from the verified pinned copy, and the graph rebuilt after a merge. Owner values 30-11,
after the security spec pass (handoff `377-security-spec.md`, N1-N9 and A1-A33 taken in).

## Reuse

- scripts/dashboard/ensure.js (`ensureDashboard`, the launcher seam) and launch.js (`ping`, the pid file); the
  dashboard's `/api/ping` gains the code it runs.
- hooks/pinned.js `inspect(main)`: `{ dir, sha }` of the SHA-checked pinned copy, or `{ problem }`.
- scripts/lib/artifacts.js `tryMachineLock` (pid + start) and scripts/lib/process-start.js `sameStart`;
  scripts/lib/parent-watch.js `exitWithParent`.
- scripts/story/watcher.js (`claim`, `watch`); scripts/checks/setup.js (`setupChecks`); scripts/install/analyse.js
  (`onPath`, `installedTools`); scripts/ship/context.js `baseGate` (a config read from origin/<base>);
  scripts/install/latest.js (`busyReason`, `afterMerge`); scripts/lib/migrations.js (a `to: 7` step).
- Comparable: VS Code and JetBrains show tool hints as user notifications and never run an install; pre-commit runs
  hooks only from a reviewed config revision.

## Spec values

1. Watcher with the dashboard. The dashboard started by `dashboard --ensure` starts `story watch` as its child
   (TRICKSTER_PARENT_PID, its start compared too), one per clone (`<state>/watcher.pid`). The pid file holds
   `{ pid, start }` (tryMachineLock's shape); a file holding a plain pid (the old format) or a pid whose start differs
   is stale and taken over. The watcher stops when its parent is gone (pid gone or start changed); a stop by trickster
   (`stopWatcher(state)`) signals the pid only when pid and start both match.
2. Setup check at session start (scripts/hooks/setup-check.js). The welcome hook calls
   `startSetupCheck({ root, state, mode, budgetMs: 1000, timeoutMs: 30000, check })`: it starts the detached runner
   (scripts/hooks/setup-runner.js, from the pinned copy, argument arrays, windowsHide, stdio ignored), which runs
   `check` (default: the pinned `trickster doctor --setup --json`, printing `{ checks, tools }`) with its own timeout
   (killed by its pid at `timeoutMs`, no result then) and writes `<state>/setup-check.json` `{ top, lines, at }`
   (atomic). One runner per clone at a time (`<state>/setup-check.lock`). Within the budget the hook shows the lines
   itself (`{ lines }`); past it, `{ background: true }`, and the UserPromptSubmit hook (guided-collab) shows them
   once: `takeSetupLines(state, top)` returns them only when `top` matches (realpath) and removes the file. Away:
   `{ skipped: true }`, no setup check (since #259 the runner still runs the dashboard start). The budget counts inside the welcome's limit: `worstCaseMs(env)` (the identity
   probes, orchestrate and the setup check run side by side: the slowest of them plus the 1 s as margin) stays at or
   under 14 s at any load factor.
   `noticeLines({ checks, tools })`: one setup line when a check fails or warns ("Setup: <n> to fix: <first text>
   (trickster doctor --setup)"), one line per missing tool ("Missing tool <name>: you run <install>; trickster never
   runs it", or "Missing tool <name>" without an install); each line one line (controls and line breaks removed), at most 300 characters. Hooks print them as
   `systemMessage` (the user sees them), never in `additionalContext`.
3. Suggested tools. `tools.suggested` is a list of `{ name, install }` (`install` optional); the default is the same
   six names (rtk, caveman, ponytail, graphify, ui-ux-pro-max, humanizer) as objects. `name` matches
   `^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$`; `install` is one line of at most 200 characters with no C0/C1 control, DEL,
   U+2028/2029 or bidi control (U+202A-202E, U+2066-2069); its error never echoes the value. The `to: 7` step turns
   each plain name into `{ name }` (config FORMAT 7). `install` is only printed, never run, and is read only from the
   config at origin/<base> of the main checkout (scripts/install/suggested.js `suggestedTools(root, { base })`; no
   readable base config: the defaults without installs). `trickster tools` prints one line per tool: `✅ <name>` or
   `❌ <name>: <install>` (verbatim), found on the PATH it is given (`onPath`, never `where`), a skill folder or an
   installed plugin. This replaces setup-install.md part 4's `tools/suggested.json` line.
4. Pinned code only. `dashboard --ensure` takes `code = inspect(main)`; a `problem` starts nothing and gives one line
   naming it (exit 1). The launcher starts `<code.dir>/bin/trickster.js dashboard`, never the running CLI's own
   folder. `/api/ping` adds `code` (the folder it runs from) and `sha` (the pinned SHA it started on). Kept: our pid,
   same main checkout and same `sha`; another `sha` is replaced outside Away. In Away, ours is kept at any SHA.
   A dashboard whose main differs is never stopped. The
   dashboard checks the pin itself (scripts/dashboard/self-update.js `restartPlan({ running, pinned, tried })` →
   `"restart"` or null): once per new SHA, never into a copy with a `problem`, never twice for one SHA. No HTTP
   restart route.
5. Graph after merge (scripts/install/graph.js `graphAfterMerge(main, { config, base, env, spawn })`). Only when
   `graph.afterMerge` is true (optional boolean, default false; this repo sets it) and `<main>/graphify-out/graph.json`
   exists, the main checkout is not busy (`busyReason`) and its HEAD equals origin/<base>. It runs `graphify update .`
   (code-only, AST; no other argument, nothing from the config) with `cwd` the main checkout, `shell` false, detached,
   windowsHide; the program is the first `graphify` on PATH whose absolute path is outside the repository and is not a
   `.cmd`/`.bat` shim. No graphify: skipped silently (no output). One at a time (`<git common dir>/trickster/graph`
   lock); `trickster merge` calls it after the merge (and after the dev update).
6. Away: `--ensure` starts a dashboard and its watcher when none runs, from the verified pinned copy; a running
   dashboard is never stopped or replaced. It prints one line with the address, or a reason when it cannot start
   (including a missing or unverified pin). After Away's time runs out and before the owner types, `--ensure` stays
   refused with the reason. Away starts no graph; since #259 it starts the setup runner for the dashboard start only (docs/specs/dashboard-session-start.md, value 1). In every mode, `--ensure` runs under
   `<state>/dashboard-ensure.lock` (tryMachineLock): a second caller waits and then finds the first one's dashboard
   (one dashboard, one watcher).

## Who can do what

The owner runs installs; trickster and Claude never do. Subagents start nothing here (the hooks run in the main
session).

## Created / changed

config FORMAT 7 and `to: 7` (`tools.suggested` objects), the `graph.afterMerge` key, `<state>/watcher.pid` as JSON,
`<state>/setup-check.json` and `.lock`, `<state>/dashboard-ensure.lock`, `/api/ping` `code` and `sha`, the
`trickster tools` command.

## Ends / cleanup

The setup result is removed when shown; the runner stops at its timeout; the watcher exits with its dashboard.

## Settings

`graph.afterMerge` (default false). Budget 1 s, runner timeout 30 s, install 200 and line 300 characters: fixed.

## Touches

`dashboard --ensure`, the dashboard's ping and lifecycle, `story watch`, the welcome and guided-collab hooks,
`trickster merge`, `trickster tools`, `doctor --setup --json`, setup's tool list (analyse.js, setup.js).

## Not included

Running an install; a restart route; the graph's semantic (LLM) pass; a PC-wide watcher.

## Test plan

Old tests: test/story-readers.test.js "dashboard start" tests are rewritten (the launcher gets `code`, kept means same
sha; "one from another folder is replaced" becomes "never stopped, a new one started", A4); every other test kept.

- Tools (test/switch-part-c-tools.test.js): defaults are six `{ name }`; schema accepts `{ name, install }`, refuses a
  bad name (`..\..\x`, `a b`, 65 characters; A15) and a bad install (ESC, CR, LF, U+2028, U+202E, U+2066, 201
  characters; A14) naming `tools.suggested[0].install` without echoing it; `to: 7` turns names into objects (A17);
  `suggestedTools` reads origin/<base> only, a worktree's own entry ignored (A13); `trickster tools` prints the
  install verbatim and never runs it (marker, A12) and finds a tool on the given PATH (pre-existing: `where`).
- Setup check (test/switch-part-c-setup.test.js): `noticeLines` one line each, capped, no controls (A23), as
  `systemMessage` with the "never runs it" label (A16); a fast check shown within the budget; a slow one goes to the
  background and shows once, a second take nothing (A18); another top sees nothing, the same top does (A19, A20);
  two starts run one check (A21); a hanging check killed at its timeout, no result, no pid left (A22); Away starts
  nothing (A10); the welcome's worst case at or under 14 s (pre-existing: welcome.js 15 s).
- Start (test/switch-part-c-start.test.js): a tampered copy starts nothing and names the SHA (A2); another sha is
  replaced, the same kept; two ensures at once start one (A8, N9); `--ensure` from a worktree's CLI starts the pinned
  copy's dashboard, which starts the watcher (`{ pid, start }`), and killing the dashboard ends the watcher (A1, A6,
  A11; fake gh); `claim` takes over a pid file whose pid is alive with another start, or a plain pid (pre-existing:
  watcher.js claim), and `stopWatcher` never kills it (A5); `restartPlan` once per new sha, never into a problem
  (A24, A26); no restart route answers a POST (A25).
  #701: in Away, none running starts one, any running SHA is kept, and a failure prints one reason line; the CLI row
  checks the missing-pin reason then starts a real dashboard in a throwaway clone. `test/story-readers.test.js` also
  covers concurrent Away ensures, stale records, probe/lock failures and refusal after Away expires.
- Graph (in the start file): key off, no graph.json, no graphify, a busy main: nothing started and no output (A27,
  A28, A30); a repo-root `graphify` and a `.cmd` shim never chosen (A29); argv exactly `update .`, cwd main, shell
  false (A31, A33); this repo turns the key on.
- Not as tests: A7 (restart into a new watcher), A9 (two clones), A32 (two merges in a row): the per-state pid files,
  the self-update plan and the graph lock cover them by construction; the real run checks A7 and A9.

## Test files

New test files are named in a lane in trickster.config.json (tools and setup: install lane; start: dashboard lane).

## Status

Spec agreed with the owner 30-11 (story #377), security spec pass folded in. Tests first: the "Tests first: #377"
commit (29 failing: tools 8, setup 9, start 9, the 3 rewritten dashboard-start tests; the no-restart-route guard
passes).
Built 30-11 (the 29 pass): scripts/lib/config-tools.js (`tools`, `graph` keys; config.js at its line limit),
scripts/install/suggested.js (`trickster tools`; no base given: origin/<base>, else origin/<live>, so a one-branch
project with the default base `dev` still reads its config; always `refs/remotes/origin/<branch>`, never a tag of that
name, as in the graph check and baseGate), scripts/hooks/setup-check.js and setup-runner.js (the
welcome runs its probes, orchestrate and the setup check side by side: worst case 12 s; a missing tool without an
install command is named alone, owner 30-11), ensure.js, self-update.js (`watchPin` every 60 s, hashing only when the saved SHA
changed), watcher.js (`claim`, `stopWatcher`), scripts/install/graph.js (called by `merge` and `merge --train`).
Fix round 1 (30-11): FORMAT 7 / `to: 7` after #384's 6, parseConfig runs every step from 5; `trickster tools` and
`doctor --setup --json` carry the "you run it; trickster never runs it" label. The real run (A7 restart into a new watcher, A9 two clones) remains open.
#701: `--ensure` now starts a missing dashboard in Away, keeps a running one at any SHA, and always gives one address
or reason line. The post-expiry refusal stays; verification uses the CLI test row, without a live-dashboard run.
