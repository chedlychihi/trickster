<!-- template: spec v4 -->
# Two projects on one PC each get a dashboard: every project defaults to 7777 (#1065)

Goal: each project clone gets its own stable dashboard port derived from its root, the printed address always names the real port, and an agent can find the running address to open a live page, with the start token untouched.

Targets: none (no screen change).

Owner decisions 21-12: recommended options taken, no open questions. Part of #34.

## Root cause
| Cause | Where |
|---|---|
| every clone defaults to port 7777; the second one stops with "port 7777 is taken by another program" | `scripts/lib/config.js:201`, `scripts/dashboard/launch.js:125-132` |
| one fixed port is also the only place `--ensure`, `findOurs` and the orphan lookup search | `launch.js:101,107`, `ensure.js:decide` |
| the running address sits only in `dashboard.json`, which a subagent may not read (fact-guard: "start token is the owner's"), so an agent cannot find the live page | `scripts/hooks/fact-guard.js:49` |
| `trickster shot --steps` waits for `Page.loadEventFired` with no way out; a page whose load never fires times out (part C run 21-12) | `scripts/lib/browser.js:93,112` |

Facts: every GET address is a "read" right and needs no key; only POSTs are "key" (`routes.js`). A page for a screenshot needs no key; the "skeleton only" finding came from the `load` event (C1 proves it by a test first).

## Use cases
- Two clones (the first project and trickster) on one PC, both started: each gets its own port → Spec value 1
- Same clone restarts, updates itself or is started again later: same port → Spec value 2
- The derived port is taken by a foreign program: the next free port is used and written down → Spec value 3
- `--port N` or `dashboard.port` set: that port, no probe, and a taken port still says so → Spec value 4
- Every start prints the address it really listens on; `--ensure`, `--link`, `--restart` find it → Spec value 5
- An agent needs the live page for a screenshot → Spec value 6
- A page with a stream or a slow resource is shot with `--steps` → Spec value 7
- A project that wrote 7777 in its config earlier keeps it → Spec value 4

## User journeys
First and daily:
- Two temp clones A and B, `--ensure` in each: two dashboards on two different ports, each line names its own. → test: dashboard-port
- A restarts: the same port; `--ensure` in A keeps it and does not touch B. → test: dashboard-port
Failure and recovery:
- A foreign server holds A's derived port: A starts on the next one, the line names it, the address file follows. → test: dashboard-port
- Every port of the probe range is taken: refused with one line naming the range and `--port <N>`. → test: dashboard-port
- `--port N` taken: refused as today, nothing probed. → test: dashboard-port
- A page whose `load` never fires: `shot --steps` goes on after its wait and the picture is made. → test: dashboard-port
Another person or machine:
- Another clone's dashboard on A's derived port: never stopped or adopted; A probes on. → test: dashboard-port
- A subagent reads the address file and gets a live page of its own clone: no start token in it. → test: dashboard-port
Leaving and off:
- The dashboard stops: the address file goes with it; a stale file naming a dead pid is never trusted. → test: dashboard-port

## Spec values
1. Each clone derives a start port from its main checkout: `7777 + hash % 1000` (range 7777 to 8776), the hash from the real path lower-cased (`fs.realpathSync.native`), SHA-256 first 4 bytes. Two clones on one PC get two ports unless the hash collides, and the probe then separates them.
2. Stable: a start tries, in order, the port of this clone's live record (`dashboard.json`), then the derived start port, then the next ports. A clone that stopped and starts again gets the same port while it is free.
3. Probe: from the derived port upward, wrapping inside the range, at most 20 ports, `EADDRINUSE` goes to the next. All 20 taken: refused, one line, `--port <N>`.
4. Precedence: `--port N` first, then `dashboard.port` from the config, then Spec values 2 and 3. An explicit port is never probed. The built-in default of `dashboard.port` becomes unset (`null`); a config that wrote 7777 keeps 7777 and its refusal text. No migration: a config with a number stays valid.
5. The real port, always: every start line, `--ensure` line and "already running" line names the port it listens on (from `server.address().port`); the "taken" refusal names the tried port and, for a probe, the range.
6. Agents find the page: a start writes `dashboard-address` in the clone's state folder next to `dashboard.json`: one line, the URL only (`http://127.0.0.1:<port>/`), written whole by temp file and rename, removed with the process when it is ours. It holds no pid, key or path. Reading stays open as today (spec dashboard-key, "reading: every program on this PC"), so no new right is given. `trickster dashboard --address` prints the same URL (exit 1, one line, when none runs). A read-only shot token is not added: reads need no key, so a second token would only be one more secret.
7. `shot`: the steps run after `Page.loadEventFired` or, when it has not fired after `waitMs` (existing `WAIT_MS`), after `Page.domContentEventFired`; a page that fires neither within the existing timeout fails as today with its message. A page that loads normally is shot as before.

## Rules
| Rule | What |
|---|---|
| R1 | `startPort(root)` is pure: realpath lower-case, SHA-256, first 4 bytes as uint32, `7777 + n % 1000`. Pure function, own test |
| R2 | `choosePorts({ opts, config, record, root })` returns the ordered list the start tries: `[--port]`, or `[config port]`, or `[record port?, start, start+1 ... (20, wrapped)]`. Explicit entries have length 1 (never probed) |
| R3 | `launch.js` listens through the list in order, on `EADDRINUSE` only; any other error stops. The pid file keeps `port`, `url` as now |
| R4 | `findOurs` and `ensure.decide` look at the same list for a proven dashboard of this clone (HMAC proof as today, never a foreign one, `provenOurs` unchanged); a port that answers as another clone's or a foreign program's is skipped, not stopped |
| R5 | `dashboard-address` follows `dashboard.json`: written after `listen`, removed on exit only when this pid wrote it (as the pid file). Never read by the dashboard, only by agents and humans |
| R6 | `--address` is a new option on `options()`; it needs no key and prints nothing but the URL; it reads the file and verifies the pid in `dashboard.json` is alive, else reports none |
| R7 | The start token is untouched: `dashboard-key`, `tokenOk`, `proofOf`, `api/key*` and the fact-guard rule are not edited. The address file and the key file share a folder only |
| R8 | `shot` waits per Spec value 7 inside `devtoolsHeight`; steps validation and every other path are unchanged |
| R9 | Texts: `README.md:58` and docs naming 7777; `docs/changes/1065-dashboard-port.md` (new) |

## Touches
| What | Files |
|---|---|
| Port choice | `scripts/dashboard/ports.js` (new: `startPort`, `choosePorts`), `launch.js`, `ensure.js`, `server.js:66` |
| Address file and option | `launch.js` (`options`, write and remove), `scripts/dashboard/address.js` (new, small) |
| Config | `scripts/lib/config.js:101,201` (`port` may be null; default null) and its schema test |
| Shot | `scripts/lib/browser.js` |
| Texts | `README.md`, `docs/changes/1065-dashboard-port.md` (new), docs naming 7777 |
| Tests | `test/journeys/dashboard-port.test.js` (new, incl. the shot case), old tests that assume 7777 (`grep 7777 test/`) |

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | per-clone port: derive, probe, precedence, real port in every line | 3 |
| B | address file and `--address` for agents | 2 |
| C | `shot` goes on when `load` never fires | 1 |

Build items: A1 `ports.js` `startPort`, `choosePorts` (R1-R2) and config default null (Spec 4) · A2 `launch.js` listen through the list, line names the real port, `findOurs` and `ensure.decide` use the list (R3-R4, Spec 5) · A3 tests-first commit, texts and `docs/changes` (R9) · B1 `address.js` write and remove, `dashboard-address` at start (R5) · B2 `--address` option and its tests (R6-R7) · C1 `browser.js` load fallback (R8). Total 6: one PR; parts are steps and commits (`Part A:` to `Part C:`), tests first.

## Reuse
`stateDir`, `mainCheckout`, `writeJson`, `provenOurs`, `ownsPort`, `ping`, `findOurs`, `createDashboard({ port })`, `WAIT_MS`.

## Alternatives and non-goals
- Not chosen: an OS-assigned random port each start (the owner's bookmark and open tabs break on every restart).
- Not chosen: a read-only shot token (reads are keyless; a second secret adds risk and no ability).
- Not in scope: a machine-wide registry, a port picker page, what the dashboard shows.

## Threat model
- Start token and fact-guard: not weakened. The address file carries only a loopback URL, which any local program can already learn by scanning ports; the dashboard's reads are open by design (#900). Writes still need the key (`tokenOk`).
- The probe never stops or adopts a dashboard of another clone or a foreign program: proof by HMAC under this clone's key plus `provenOurs` is required, as today.
- Risky route (a process start and a hook-adjacent file): security review once at the end of the branch.

## Design probe
Screens: none.
Test: the journeys above; `startPort` and `choosePorts` are pure.
Uncovered: two clones whose hashes collide and start together (the OS bind decides, the loser probes on); 20 ports all taken (`--port` is the way out).
General form: any number of projects on one PC, each on its own port, with the address found from the clone's state.
Wins: no second-project failure, stable ports, agents find the live page without the key.
Cost: a hash, a probe list, one small file.
Changeability: range, probe count and file name are constants in `ports.js` and `address.js`.

## Rollout
One PR (6 items), parts as steps. A config change (default `null`) needs no migration: numbers stay valid; this repo's `trickster.config.json` keeps whatever it has. A clone that wrote no port moves from 7777 to its derived port at its next dashboard start (`--ensure` reports the new address); the old dashboard on 7777 is replaced by the normal self-update or `--restart`.

## Contract
`trickster dashboard [--port N | --address | ...]`; start and `--ensure` lines name the real port; `dashboard-address` in the state folder; `dashboard.port` default unset; no new config key; no change to the key, routes or hooks.

## Test plan
Journey `dashboard-port` (`test/journeys/dashboard-port.test.js`; the shot case in the same file), each fails today:
- `startPort`: same root same port; different roots in range 7777..8776; case and 8.3 path forms of one root give one port (Windows: realpath).
- Two temp clones (names with spaces and non-ASCII): both `--ensure`, two different ports, each address line right; a fake foreign server on A's port makes A probe on; 20 taken ports refuse with the range line.
- `--port` taken: refused, no probe. Config port 7777 (old clone): honoured, not probed.
- Restart: same port; `--ensure` keeps; another clone's dashboard on the port is never stopped.
- `dashboard-address`: exists after start, holds the URL only (no key, no pid, no path), gone after stop, stale file with a dead pid ignored by `--address`.
- Guard: fact-guard still refuses a subagent the start-token file and the pid file (unchanged) and allows `dashboard-address`.
- `shot`: a local page that holds a request open so `load` never fires: today times out, after the change a picture is made; a normal page unchanged.
Guards (pass before and after): `tokenOk` refuses a POST without the key; `/api/ping` without the key still shows no pid; fact-guard still blocks the key file and `dashboard.json`.

## Critique
Critic: pending

## Status
Drafted 21-12 for the first project's move (#34); recommended options taken, no open owner questions. Next: critic, then tests first.
