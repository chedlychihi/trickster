<!-- template: spec v4 -->
# Two projects on one PC each get a dashboard: every project defaults to 7777 (#1065)

Goal: each project clone gets its own stable dashboard port derived from its root, every printed address names the real port, and an agent can ask for the running address with a command, the start token untouched.

Targets: none (no screen change).

Owner decisions 21-12: recommended options taken, no open questions. Part of #34.

## Root cause
| Cause | Where |
|---|---|
| every clone defaults to port 7777; the second stops with "port 7777 is taken by another program" | `scripts/lib/config.js:201`, `scripts/dashboard/launch.js:125-132` |
| the one fixed port is also the only place `--ensure`, `findOurs` and the orphan lookup search | `launch.js:101,107`, `ensure.js:decide` |
| the running address is only in the pid file, which a subagent may not read (fact-guard: "start token is the owner's"), so an agent cannot find the live page | `scripts/hooks/fact-guard.js:49` |

Facts: every GET address is a "read" right and needs no key; only POSTs are "key" (`routes.js`). A page for a screenshot needs no key, so no shot token is needed: an agent only needs the address.

## Use cases
- Two clones on one PC, both started: each gets its own port → Spec value 1
- Same clone restarts, updates itself or starts again later: same port → Spec value 2
- The derived port is held by a foreign program, or Windows reserves it (EACCES): the next free port → Spec value 3
- `--port N` or `dashboard.port` set: that port, no probe; taken still says so → Spec value 4
- Every start, `--ensure`, `--link`, `--restart` and `--new-key` use the real port → Spec value 5
- An agent needs the live page for a screenshot → Spec value 6
- An orphan dashboard of this clone still on legacy 7777 after the default moved → Spec value 7
- A project that wrote 7777 in its config keeps it → Spec value 4
- Two roots with the same derived port (hash collision) → Spec value 3

## User journeys
First and daily:
- Two temp clones A and B, `--ensure` in each: two dashboards on two ports, each line names its own. → test: dashboard-port
- A restarts: same port; `--ensure` in A keeps it and does not touch B. → test: dashboard-port
- `trickster dashboard --address` in A prints A's URL only. → test: dashboard-port
Failure and recovery:
- A foreign server holds A's derived port: A starts on the next free one, the line names it. → test: dashboard-port
- A fake listen error EACCES on a port: A goes to the next. → test: dashboard-port
- All 20 ports taken: refused with the line in Spec value 3. → test: dashboard-port
- `--port N` taken: refused as today, nothing probed. → test: dashboard-port
- `--ensure --port N`: refused, nothing started. → test: dashboard-port
- No dashboard of this clone runs: `--address` prints the none line, exit 1. → test: dashboard-port
Another person or machine:
- Another clone's dashboard on A's derived port: never stopped or adopted; A probes on. → test: dashboard-port
- A foreign program answers `/api/ping` on a probed port: skipped, never sent the key. → test: dashboard-port
Leaving and off:
- The dashboard stops: `--address` prints the none line; a pid file naming a dead or foreign pid is never trusted. → test: dashboard-port

## Spec values
1. Each clone derives a start port: `base + n % span` with `base` 7777, `span` 1000 (7777 to 8776); `n` is the first 4 bytes (uint32) of the SHA-256 of the lower-cased `fs.realpathSync.native` of the main checkout (`mainCheckout` is not realpathed itself, `main-checkout.js:26`, so R1 does it). Lower-casing also merges `/A` and `/a` on a case-sensitive system: the same port for both, the probe separates them if both run.
2. Stable: a start tries the port of this clone's live record, then the derived port, then the next ones. A clone that stopped gets the same port again while it is free.
3. Probe: from the derived port upward, wrapping inside the range, at most 20 ports; `EADDRINUSE` and `EACCES` go to the next, any other error stops. All taken: refused, exit 1, the line `trickster dashboard: no free port in <first>-<last> (20 tried): --port <N> or dashboard.port in trickster.config.json`.
4. Precedence: `--port N`, then `dashboard.port` in the config, then Spec values 2 and 3. An explicit port is never probed; its refusal text stays as today. The built-in default of `dashboard.port` becomes `null`, so `null` never reaches `listen`: `createDashboard` takes the chosen port for each attempt. A config that wrote 7777 keeps 7777. No migration: a number stays valid. `--ensure` with `--port` is refused (`--port goes with a start, not --ensure`), so no port is silently ignored.
5. The real port: every start line, `--ensure` line, "already running" line and refusal names the port in `server.address().port` or tried; `--link`, `--new-key` and `--restart` use the found or recorded port, never the config value.
6. Agents find the page: `trickster dashboard --address` prints the URL of this clone's running dashboard (`http://127.0.0.1:<port>/`) and nothing else. It reads the pid file inside the process and checks the port with `/api/ping` (app is `trickster-dashboard`, and with the key's proof the pid and main checkout match; `pidAlive` alone is not enough). None runs or the proof fails: `trickster dashboard: no dashboard of this clone is running`, exit 1. A subagent runs the command; it never reads the pid file or the start token (fact-guard unchanged). No address file is written, no shot token is added.
7. Lookup (for `findOurs`, `ensure.decide`, `--address`): the record port, the derived port, legacy 7777, then the probe ports up to the first free one. Pings run in parallel, GET `/api/ping` only, 500 ms timeout; the first proven dashboard of this clone in list order wins; a foreign or another clone's answer is skipped. A proven orphan of this clone on 7777 is kept when its code sha matches the pinned copy, else replaced on the derived port: its bookmark moves at the next update or `--restart`.
8. Test knob: `choosePorts` takes `{ base, span, tries }`; the env `TRICKSTER_DASHBOARD_PORT_BASE` and `TRICKSTER_DASHBOARD_PORT_SPAN` set the defaults, so a test never touches 7777 to 8776. `span` 1 makes every root collide and shows the probe.

## Rules
| Rule | What |
|---|---|
| R1 | `startPort(root, { base, span })` is pure after the realpath: lower-case, SHA-256, uint32, `base + n % span` |
| R2 | `choosePorts({ opts, config, record, root, base, span, tries })`: `[--port]`, or `[config port]`, or `[record port?, start, start+1 ... (tries, wrapped)]`; explicit entries have length 1 |
| R3 | `launch.js` listens through the list, one `createDashboard` port per attempt; next on `EADDRINUSE` or `EACCES` only. The pid file keeps `port` and `url` |
| R4 | The lookup of Spec value 7 is one function used by `findOurs`, `ensure.decide` and `--address`; `provenOurs` is unchanged; nothing foreign is stopped |
| R5 | `--address` is a new option on `options()`: no key, one line, no start side effect |
| R6 | The start token is untouched: `readKey`, `tokenOk`, `proofOf`, `api/key*` and the fact-guard rule are not edited |
| R7 | Texts: `README.md:58`, `docs/specs/trickster.md:306,412`, the `port-owner.js:12` comment; `docs/changes/1065-dashboard-port.md` (new) says the old dashboard on 7777 is replaced after the update and the bookmark moves |

## Touches
| What | Files |
|---|---|
| Port choice | `scripts/dashboard/ports.js` (new: `startPort`, `choosePorts`, lookup), `scripts/dashboard/launch.js` (lines 101, 107, 108, 125, 129), `scripts/dashboard/ensure.js`, `scripts/dashboard/server.js` (line 66), `scripts/dashboard/key-cli.js` (lines 57, 71), `bin/trickster.js` (help line) |
| Config | `scripts/lib/config.js` (line 102: nullable schema, the rule used at line 115; line 201: default `null`) |
| Texts | `README.md`, `docs/specs/trickster.md`, `scripts/dashboard/port-owner.js` (comment), `docs/changes/1065-dashboard-port.md` (new), `docs/specs/two-projects-on-one-pc-each-get-a-dashbo.md` (this spec) |
| Config ui.files | `trickster.config.json`: the screen sources (dashboard-src, the dashboard assets and new folders, ui) and the single renderer files (rows, tokens, html, markdown, documents, reports, stages); a scan in `test/unit/dashboard-ports.test.js` keeps it equal to the files that draw markup (Owner decision 21-12: ui.files lists screen sources and renderers, not server code) |
| New tests | `test/journeys/dashboard-port.test.js`, `test/journeys/dashboard-port-probe.test.js`, `test/unit/dashboard-ports.test.js`, `test/helpers/dashboard-port.js`, `test/helpers/range-tripwire.js` |
| Old tests asserting 7777 | `test/phase2-config.test.js`, `test/journeys/new-finish-edges.test.js`, `test/dashboard/key-cli.test.js`, `test/dashboard/key-rules.test.js`, `test/helpers/dashboard-key.js` |
| Tests touched after CI | `test/helpers/source.js` (the nullable port schema), `test/one-away-mode.test.js` (ensure takes no port), `test/switch-part-d-traps.test.js` (red on main too: call-log times), `test/screen-targets-docs.test.js`, `test/lanes-fixture-cleanup.test.js` (the dashboard clone owns its cleanup order) |

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | per-clone port: derive, probe, precedence, real port in every line, lookup | 3 |
| B | `--address` for agents | 1 |

Build items: A1 `ports.js` `startPort`, `choosePorts` and the config schema and default (R1-R2, Spec 1, 3, 4, 8) · A2 `launch.js`, `server.js`, `key-cli.js` listen per attempt, real port in every line, `--ensure --port` refused (R3, Spec 4-5) · A3 the lookup in `findOurs` and `ensure.decide`, texts and `docs/changes` (R4, R7, Spec 7) · B1 `--address` (R5, Spec 6). Total 4: one PR; parts are steps and commits (`Part A:`, `Part B:`), tests first.

## Reuse
`stateDir`, `mainCheckout`, `provenOurs`, `ownsPort`, `ping`, `findOurs`, `createDashboard`, the nullable schema rule at `config.js:115`.

## Alternatives and non-goals
- Not chosen: an OS-assigned random port each start (bookmarks and open tabs break on every restart).
- Not chosen: a read-only shot token (reads need no key) or an address file (a second copy of the address, atomic write and stale cases for no gain over a command).
- Not in scope: a machine-wide registry, a port picker page, what the dashboard shows; `shot --steps` never firing `load` (unproven, a note on #34).

## Threat model
- Start token and fact-guard: not weakened. `--address` prints a loopback URL any local program can already find by scanning ports; reads are open by design (#900); writes still need the key (`tokenOk`).
- Pings to foreign local ports send only `GET /api/ping` with no key; the key goes only to a port that proves the HMAC of a fresh nonce (`launch.js:55`). The lookup never stops or adopts another clone's or a foreign dashboard: `provenOurs` is required, as today.
- Risky route (a process start): security review once at the end of the branch.

## Design probe
Screens: none.
Test: the journeys above; `startPort` and `choosePorts` are pure and take `{ base, span, tries }`.
Uncovered: 20 ports all taken or reserved (`--port` is the way out); a project that also uses port 7777 by hand keeps its config.
General form: any number of projects on one PC, each on its own port, found by command.
Wins: no second-project failure, stable ports, agents find the live page without the key.
Cost: a hash, a probe list, a lookup of up to 23 local pings.
Changeability: base, span and tries are arguments and env knobs in `ports.js`.

## Rollout
One PR (4 items), parts as steps. Owner decision 21-12: ui.files lists screen sources and renderers, not server code. No migration: a config number stays valid and this repo's `trickster.config.json` is not changed. A clone that wrote no port moves from 7777 to its derived port at its next start; an old dashboard on 7777 is replaced by the update or `--restart` (`docs/changes` says the bookmark moves).

## Contract
`trickster dashboard [--port N | --address | ...]`; start and `--ensure` lines name the real port; `dashboard.port` default `null`; env `TRICKSTER_DASHBOARD_PORT_BASE` and `_SPAN` for tests; no change to the key, routes or hooks.

## Test plan
Journey `dashboard-port` (`test/journeys/dashboard-port.test.js`), each fails today:
- `startPort`: same root same port; roots in range; case and 8.3 forms of one root give one port.
- Two temp clones (spaces and non-ASCII names, base and span set by the knob): both `--ensure`, two ports, each line right; a fake foreign server on A's port makes A probe on; a fake listen error EACCES goes to the next; `span` 1 (collision) separates by probe; 20 taken ports refuse with the exact line.
- `--port` taken: refused, no probe. `--ensure --port`: refused. Config 7777: honoured, not probed. `listen` never gets `null`.
- Restart: same port; `--ensure` keeps; another clone's dashboard on the port is never stopped; an orphan of this clone on a legacy port: kept at the same sha, replaced at another.
- `--address`: prints the URL only; none line when stopped; a pid file with a dead pid or a foreign answer gives the none line; a foreign `/api/ping` never gets the key.
- Guard: fact-guard still refuses a subagent the pid file and the start-token file.
Guards (pass before and after): `tokenOk` refuses a POST without the key; `/api/ping` without the key shows no pid.
Old tests updated as listed in Touches.

## Critique
Critic findings 21-12, all 8 taken:
- 1 taken: probe on `EACCES` as well as `EADDRINUSE` (Windows reserved ranges), fake listen error test (Spec 3).
- 2 taken: default `null` must never reach `listen`: schema nullable, per-attempt port, all `launch.js`, `server.js`, `key-cli.js` and old-test lines in Touches (Spec 4).
- 3 taken: no address file; `--address` reads the pid file in the process and checks `/api/ping` for app and pid (Spec 6); Part B is 1 item.
- 4 taken: no `shot` change; it needs its own wait constant and flags for both events and a fake-browser DOMContent-only mode, so it is out (finding 5).
- 5 taken: Part C removed, `load` never firing is unproven (a "skeleton only" picture means `load` fired); a note on #34.
- 6 taken: lookup order, parallel short pings, first proven wins, legacy 7777 orphan (Spec 7, R4).
- 7 taken: test knob, collision test, exact refusal and none lines, `--ensure --port` refused (Spec 3, 4, 6, 8).
- 8 taken: update replaces the old dashboard and the bookmark moves (R7); realpath done in R1, lower-case merge said; docs list; ping safety in the threat model.
Critic: spec-reviewer 21-12 at 18c0f9b, 8 findings
Owner: agreed 21-12, values 975f6ffd, main 6e1bc5c04

## Status
Revised 21-12 for the critic's findings; recommended options taken, no open owner questions. shot never-fires-load: unproven, a note on #34, not built here. Tests first: 68e9247f (subject "Tests first: two projects on one PC each get a dashboard (failing)"). Built; card review round 1 fixes: legacy-orphan journey, createDashboard test, ui.files adds `scripts/dashboard/new/**`.
