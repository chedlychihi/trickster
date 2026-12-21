<!-- template: spec v4 -->
# A checkout with no installed dependencies stops the check with one named line (#1154)

Goal: a ship or check in a checkout where no declared dependency resolves stops before any lane and says "dependencies missing in this checkout", instead of a named test red and "replay on main inconclusive".

Targets: none (no screen change).

Owner decision 21-12: take the recommended option everywhere (GitHub feedback #577 item 2).

## Root cause
| Cause | Where |
|---|---|
| `runCheck` goes from the plan to the lanes with no step asking whether the checkout can run them | `scripts/lanes/check.js:73-175` (plan ~91, `cheapGates` :119, `checked` and `custom` :120-130, `reused` :154, lanes :168) |
| the packages gate looks at `node_modules` only for the nested folder (`installedHere`), never as one line for the root | `scripts/checks/packages.js:21-25` |
| a lane that dies with `Cannot find module 'x'` is judged like any red: the first failing test is named, then the replay on main prints `replay on main inconclusive (no complete list of failing files)` | `scripts/lanes/check.js:205`; `scripts/lanes/replay-red.js:21,52` |
| the only hint is the shell hook `missing-module` | `scripts/hooks/known-errors.json` |
| a new worktree has no `node_modules`; `devEnv.linkDirs` links it only for the Before and merge worktrees | `scripts/lanes/base-worktree.js:17-20,63-68` |
| ship has one local route into the lanes (`runCheck`, then `stop(4, "Light check red; fix it and ship again")`) | `scripts/ship/ship.js:142-146` |

## Use cases
- Fresh worktree, `package.json` lists dependencies, none resolves, a lane runs `node`/`npm`/`npx`: check and ship stop at once → Spec value 1
- A nested worktree under `<main>/.claude/worktrees`: Node resolves upward, so the main checkout's `node_modules` counts → Spec value 2
- Yarn PnP (`.pnp.cjs`, `.pnp.js`) or a set `NODE_PATH`: no stop → Spec value 3
- A lane or the local check that itself installs (`npm ci`, `npm install`, `npm i`, `yarn`, `pnpm install`): no stop → Spec value 4
- No dependencies, optional dependencies only, or no node lane: no stop → Spec value 5
- `node_modules` is a broken link: stop, and the line says so → Spec value 6
- `opts.lane` with a non-node lane, docs-only plan, GitHub route, every lane reused: no stop → Spec value 7

## User journeys
First and daily:
- Dependencies listed, none resolves, a node lane writes a marker file: `trickster check` exits 1, stderr has the exact line, the marker is absent, no `replay on main inconclusive`, run record reason `dependencies missing`. → test: missing-dependencies
- `trickster ship` there: the stop line first, then exit 4 (`Light check red`), no push. → test: missing-dependencies
- Dependencies installed afterwards: the check runs as before. → test: missing-dependencies
Failure and recovery:
- Broken junction as `node_modules`: the stop, naming a broken link. → test: missing-dependencies
- Unreadable `package.json`: no stop (the packages gate names it). → test: missing-dependencies
Another person or machine:
- Nested worktree whose parent has the package: no stop. `.pnp.cjs` or `NODE_PATH`: no stop. → test: missing-dependencies
Leaving and off:
- No dependencies, optional only, a non-node lane, `npm ci` in the lane, `--lane` of a non-node lane, docs-only, all reused: no stop. → test: missing-dependencies

## Behaviour
| Rule | What |
|---|---|
| R1 | Stop when root `package.json` has `dependencies` or `devDependencies` (not `optionalDependencies`) and its first sorted name has no `node_modules/<name>/package.json` in the root or any ancestor folder (Node's own lookup; nested worktrees and workspace roots pass), no `.pnp.cjs` or `.pnp.js` in root or an ancestor, and `NODE_PATH` is unset or empty |
| R2 | Only for lanes that run here: `checked` minus the reused greens (`check.js:154`), after `leaveOut`, `expandLane`, quick and docs-only (those leave `checked` empty). The local check counts only when `custom`. `--lane` is judged by its one lane. It runs after `staticGreen` (:89) and `cheapGates` (:119), before the lanes |
| R3 | Matcher: the first word of the command after leading `VAR=` assignments, path and quotes stripped, `.cmd` or `.exe` allowed, is `node`, `npm`, `npx`, `yarn` or `pnpm`. A command containing `npm ci`, `npm install`, `npm i`, `yarn`, or `pnpm install` as words installs itself: exempt, the whole stop is skipped |
| R4 | The stop line (stderr): `dependencies missing in this checkout: <name> and the other declared packages do not resolve from <root>; run npm install here, or link the main checkout's node_modules (devEnv.linkDirs)`. A broken link (`lstat` succeeds, `existsSync` false) says `node_modules here is a broken link, its target is gone`; with `devEnv.linkDirs` listing it: `its link target is missing: run npm install in the main checkout` |
| R5 | Exit 1; `names = []` so the run record lists no lane; the record is red with reason `dependencies missing`; `Status.uncertify` still runs on red; `ctx.redLanes` stays empty and no replay starts. Ship prints the line, then `stop(4, ...)` as for any red check |
| R6 | Unreadable or invalid `package.json`: no stop |

## Spec values
1. Stop at once before any lane: one named line, exit 1; ship exits 4 after the line.
2. Resolution is Node's: the first required name through the ancestor `node_modules` chain.
3. `.pnp.cjs`, `.pnp.js` and a set `NODE_PATH` never stop.
4. A command that installs itself never stops.
5. No dependencies, optional-only and non-node lanes never stop.
6. A broken `node_modules` link counts as missing and is named.
7. GitHub route, docs-only, `--plan` and all-reused plans never stop.
8. Size: `check.js` is 240 of 260 lines, so the wiring is at most 5 lines; all logic is in the new module.
9. No config key, no migration; Normal and Light ship take the same route (`ship.js:142`).

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | the stop | 2 |
| B | texts | 1 |

Build items: A1 `scripts/checks/deps-installed.js` (new, under 60 lines): `stop(ctx, lanes, opts)` returns the line or null (R1, R3-R4, R6) · A2 `scripts/lanes/check.js` after `reused` (:155): at most 5 lines call it, print the line, set `reason` and `names = []`, return code 1 (R2, R5) · B1 `docs/checks.md` and `docs/changes/1154-deps-missing.md`. Total 3: one PR.

## Reuse
`appendRun` reasons, the `staticGreen` early return, the `read` JSON helper of `packages.js`, `known-errors.json` wording.

## Touches
| What | Files |
|---|---|
| Stop | `scripts/checks/deps-installed.js` (new), `scripts/lanes/check.js` |
| Docs | `docs/checks.md`, `docs/changes/1154-deps-missing.md` (new) |
| Tests | `test/journeys/missing-dependencies.test.js` (new) and its lane in `trickster.config.json` |
| Old tests | none to change: `test/phase5c-checks.test.js:123-150` calls `checkPackages` (not `runCheck`) and writes its `node_modules`; `test/phase1-hooks.test.js:91` reads this repo's own `package.json`; `test/install/setup-sweep.test.js:153` is setup |
| In flight | `gh pr list` 21-12: only #575 (draft test move); rebase the new test's lane glob after it |

## Alternatives and non-goals
- Not chosen: running `npm install` for the user; reading lane output for `Cannot find module` (a project's test can hide it, as in the feedback); only `<root>/node_modules` (wrong for nested worktrees, workspaces, PnP).
- Not in scope: other ecosystems; nested package folders; version mismatches (packages gate).

## Threat model
None: reads paths and one JSON file, starts nothing. No gate is weakened: it only adds an earlier red.

## Design probe
Screens: none.
Test: the journeys in a temp project with spaces and non-ASCII letters; no real install.
Uncovered: other ecosystems (python venv); a project whose first dependency is optional in practice.
General form: any checkout whose installed tree is absent.
Wins: one clear line instead of a misleading red and a replay.
Cost: a node project that lists no dependencies is never stopped.
Changeability: one small module; extend its tool word list later.

## Rollout
One PR (3 items). No config or state change, no `REPAIRS` step.

## Contract
`trickster check` and `trickster ship` gain one stop line and the run reason `dependencies missing`.

## Test plan
Journey `missing-dependencies` (`test/journeys/missing-dependencies.test.js`). The fixture lane writes a marker file; the test asserts it is absent. Fails today: exact stop line on stderr; marker absent; run reason `dependencies missing` in the run record; no `replay on main inconclusive`; ship exits 4 with the line first; the broken-link line (junction made with `fs.symlinkSync(dir, link, "junction")` on win32, `"dir"` elsewhere, target removed, non-throwing cleanup); the `devEnv.linkDirs` wording. Guards, pass today by design: installed, parent `node_modules`, `.pnp.cjs`, `NODE_PATH`, no dependencies, optional-only, non-node lane, `npm ci` lane, `--lane`, docs-only, unreadable `package.json`, all reused. Temp folders have spaces and non-ASCII letters.

## Critique
Critic: spec-reviewer 21-12 at 4c3e1a8, 8 findings
- 1 taken: R1 is Node's lookup (ancestors, PnP, `NODE_PATH`), journeys added.
- 2 taken: R2 placement after `reused`, order against `staticGreen`, `--lane`.
- 3 taken: R3 exact matcher and install exemption, one journey.
- 4 taken: Old tests row corrected after a fresh search: none to change.
- 5 taken: R5 exit wiring: ship exit 4, `names = []`, uncertify, no redLanes.
- 6 taken: Test plan lists the failing assertion per case; negatives are guards.
- 7 taken: R4 and Test plan: `lstat` for a broken link, junction fixture, `linkDirs` wording.
- 8 taken: `check.js` size (Spec value 8), optional-only use case and journey, Normal route (Spec value 9).
Owner: agreed 21-12, values a95eeefa, main 6e1bc5c04

## Status
Drafted 21-12, revised after the critic. No open owner questions. Next: agree, tests first.
Tests first: 62a423cf. Built.
