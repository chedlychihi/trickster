<!-- template: spec v4 -->
# A checkout without node_modules stops the check with one named line (#1154)

Goal: a ship or check in a checkout whose dependencies are not installed stops before any lane and says "dependencies missing in this checkout", instead of a named test red and "replay on main inconclusive".

Targets: none (no screen change).

Owner decision 21-12: take the recommended option everywhere (GitHub feedback #577 item 2).

## Root cause
| Cause | Where |
|---|---|
| `runCheck` goes from the plan straight to the lanes; no step asks whether the checkout can run them | `scripts/lanes/check.js:73-135` (plan at ~86, `cheapGates` at ~118, lanes after) |
| the packages gate compares `node_modules` only for a nested folder (`installedHere`), never reports a root with no `node_modules` as one line | `scripts/checks/packages.js:21-25` |
| a lane that dies with `Cannot find module 'x'` is judged like any red: the first failing test is named, then the replay on main finds no complete failing-file list and prints `replay on main inconclusive (no complete list of failing files)` | `scripts/lanes/check.js` red list (~205); `scripts/lanes/replay-red.js:21,52` |
| the only hint is a hook note for the shell, not for ship or check | `scripts/hooks/known-errors.json` id `missing-module` |
| a new worktree has no `node_modules`; `devEnv.linkDirs` links it only for the Before and merge worktrees | `scripts/lanes/base-worktree.js:17-20,63-68` |
| ship's Light route reaches the lanes through `runCheck` | `scripts/ship/ship.js:142` |

## Use cases
- Fresh worktree, `package.json` lists dependencies, no `node_modules`, a lane runs `node` or `npm`: check and ship stop at once → Spec value 1
- A project with no dependencies (this repo): nothing changes → Spec value 2
- GitHub-route ship (CI runs the lanes): no lanes run here, no stop → Spec value 3
- `node_modules` is a broken link: counts as missing → Spec value 4
- Docs-only plan, `--lane` on a lane with no node command, `check --plan`: no stop → Spec value 5

## User journeys
First and daily:
- Checkout with `package.json` dependencies and no `node_modules`: `trickster check` prints `dependencies missing in this checkout (<root> has no node_modules): run npm install, or link the main checkout's node_modules (devEnv.linkDirs)`, exit 1, no lane started, run recorded with reason `dependencies missing`. → test: missing-dependencies
- `trickster ship` there: stops at the same line, no push, no replay line. → test: missing-dependencies
- After `node_modules` appears: the check runs as before. → test: missing-dependencies
Failure and recovery:
- Broken junction as `node_modules`: the same stop. → test: missing-dependencies
- `package.json` unreadable: no stop, the lanes run as today (the packages gate names that file). → test: missing-dependencies
Another person or machine:
- A clone with `node_modules` installed: no change. → test: missing-dependencies
Leaving and off:
- No dependencies in `package.json`, no `package.json`, or no lane command with `node`/`npm`/`npx`: no stop. → test: missing-dependencies

## Behaviour
| Rule | What |
|---|---|
| R1 | Before the lanes start (after the plan and approval checks, before `cheapGates`) and only when lanes run here: stop when root `package.json` has non-empty `dependencies` or `devDependencies`, root `node_modules` does not exist (`fs.existsSync` follows links, so a broken one is missing), and a planned lane or the local check command starts with `node`, `npm`, `npx` (word match, `.cmd` or `.exe` allowed) |
| R2 | The stop: one line on stderr as in Journeys, exit code 1, run record `status: red`, `reason: "dependencies missing"`, no lane record rows run. The line names the root path and, when `devEnv.linkDirs` lists `node_modules`, says the link target is missing |
| R3 | Not applied when no lane runs here (docs-only plan, `quick`, the GitHub route, `--plan`) |
| R4 | An unreadable `package.json` never stops (the packages gate reports it) |
| R5 | Optional dependencies alone do not count |

## Spec values
1. Stop at once, before any lane, with one named line and exit 1.
2. A project without dependencies, or with a non-node lane set, never stops.
3. The GitHub route, docs-only plans and `--plan` never stop.
4. A broken `node_modules` link counts as missing.
5. The message names the fix: `npm install` or `devEnv.linkDirs`.
6. No config key and no migration; the rule is always on.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | the stop | 2 |
| B | texts | 1 |

Build items: A1 `scripts/checks/deps-installed.js` (new, under 60 lines): `missingDeps(root, lanes)` returns a line or null (R1, R4-R5) · A2 `scripts/lanes/check.js` calls it before `cheapGates`, records the reason (R2-R3) · B1 `docs/checks.md` and `docs/changes/1154-deps-missing.md`. Total 3: one PR.

## Reuse
`checkPackages` read helper in `packages.js`, `appendRun` reasons, the `staticGreen` early return, `known-errors.json` wording.

## Touches
| What | Files |
|---|---|
| Stop | `scripts/checks/deps-installed.js` (new), `scripts/lanes/check.js` |
| Docs | `docs/checks.md`, `docs/changes/1154-deps-missing.md` (new) |
| Tests | `test/journeys/missing-dependencies.test.js` (new; fixture project from `test/helpers/project.js`, a temp folder with spaces and non-ASCII letters) and its lane in `trickster.config.json` |
| Old tests | those that run `check` in a fixture with a `package.json` and node lanes (`test/phase5c-checks*.test.js`, `test/lane-lock.test.js`): fixtures with dependencies get a `node_modules` folder |

## Alternatives and non-goals
- Not chosen: running `npm install` for the user (a download and a write the owner never asked for); reading lane output for `Cannot find module` (the project's test can hide it, as in the feedback).
- Not in scope: other ecosystems (python, go); nested package folders; version mismatches (packages gate).

## Threat model
None: reads two paths, runs nothing. No gate is weakened: it only adds an earlier red.

## Design probe
Screens: none.
Test: the journeys above in a temp project with spaces and non-ASCII letters; no real install.
Uncovered: a project whose lanes need other installs (a python venv); the file-based test only covers node.
General form: any checkout whose installed tree is absent.
Wins: one clear line instead of a misleading test red and a replay.
Cost: a project with dependencies listed but no node lanes is exempt by the lane word match.
Changeability: one small module; extend its word list for other tools later.

## Rollout
One PR (3 items). No config or state change, no `REPAIRS` step.

## Contract
`trickster check` and `trickster ship` gain one stop line and the run reason `dependencies missing`; nothing else changes.

## Test plan
Journey `missing-dependencies` (`test/journeys/missing-dependencies.test.js`), each fails today:
- Dependencies listed, no `node_modules`, a node lane: exit 1, the line, no lane started, run reason recorded.
- Ship stops with it, no replay line.
- With `node_modules` present, with no dependencies, with a non-node lane, docs-only: no stop.
- Broken junction: stop. Unreadable `package.json`: no stop.
Guards: `test/phase5c-checks.test.js` and the lane-lock tests stay green with their fixtures given a `node_modules`.

## Critique
Critic: pending

## Status
Drafted 21-12 from the code. No open owner questions. Next: critic, agree, tests first.
