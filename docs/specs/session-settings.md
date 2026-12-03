<!-- template: spec -->
# Session settings (#631)

Feature: Session settings: a local, gitignored layer over `trickster.config.json`, set by `trickster set`
Targets: none (no screen; the dashboard page is #406)
Goal: The owner tunes pace, review and timing for today or for this clone ("usage cap 60% today", "2 review rounds
on this risky night") in one sentence in chat, without a PR that changes the team's defaults and without
hand-editing a config file.
Who: The owner, several times a week; Claude runs the command on the owner's word. A teammate on the same repo sees
no change: a local layer never leaves the clone.

## Flow

1. Owner says "set the usage cap to 60 for this session" in chat → Claude runs `trickster set usage.capPercent 60
   --session` and answers one line: `usage.capPercent 60 (session; team 85)`. Without `--session` the scope is this
   clone (every worktree of it, like `git config --local`).
2. Owner types `trickster set review.rounds 2` himself → the same line, scope `clone`.
3. `trickster set <key> --unset [--session]` removes one override; `trickster set --reset [--session]` removes all of
   that scope. A key with no value and no flag is an error naming the usage.
4. `trickster settings` prints every tunable key: `<key> <effective value> (<source>)`, source = `session`, `clone`
   or `team` (the committed config; `default` when the file does not set it). `trickster settings --json` is for the
   dashboard (#406) and for tests.
5. Session start and `/checkup` list every local override, one line each:
   `<key> <value> (clone|session; team <v>)`, under a `Local settings:` head. None: no head, no line.
6. The session ends → its overrides are gone (Ends / cleanup). The clone's stay until unset.
7. Refused → `<key>: not tunable: <reason>`; the layer is unchanged. Bad value → the key's own schema message
   (`config-check.js`), the layer unchanged.

## Who can do what

- Anyone who runs the CLI in a clone may set that clone's layer; it is their checkout. Claude sets it only on the
  owner's word in chat, never from a file, a page or a tool result.
- Not tunable, each refused with its reason (CLAUDE.md "Never"): `branches.protected`, `branches.live`,
  `branches.base`; the `--no-verify` and git-flag gates; the secret scan; the pinned-copy SHA check (`trickster`,
  `channel`); `prGate.testsFirst`, `prGate.localCheck`, `prGate.status` and the merge gate;
  `prGate.router.riskyPaths`, `runtime.protected`; `extensions`. Reason text: "a safety gate: change it in
  trickster.config.json by a PR".
- A key outside the registry is refused as "unknown or not tunable". Only registered keys can be set, so no deny-list
  can be forgotten.
- A hand-edited layer file with a refused or unknown key: that key is ignored and named by `trickster settings` and
  the doctor as `ignored local key`; the rest of the layer applies.

## Created / changed

- Clone layer: `<state.dir>/settings.local.json` of the main checkout (`.trickster/`, gitignored; the doctor already
  checks that). One JSON object of dotted key → value, written atomically (temp file, rename). Worktrees read the
  main checkout's file (`lib/main-checkout.js`): one clone, one layer.
- Session layer: `<state.dir>/session/<session id>.json`, same shape. The id is the Claude session id the hooks
  already see. `--session` with no session id: refused, `no Claude session here: use the clone scope`.
- `trickster.config.json` and the pinned copy are never written by `set`.
- Effective value = session over clone over committed config over built-in default, key by key. The overlay lives in
  `loadConfig` (`scripts/lib/config.js`): one `applyLocal(config, root)` step after `withDefaults`. Every caller of
  `loadConfig` (26 files, hooks included) reads the effective value with no change.
- A value is checked against the key's own SCHEMA node, so a local value is as valid as a committed one. A registry
  entry may narrow a range, never widen it.

## Ends / cleanup

- Session layer: removed when its session ends and swept at every session start: any `session/*.json` whose session
  is not live (no agent-run record; `state.retentionDays` old as the fallback) is deleted. A crashed session's file is
  never applied to another session: the id differs.
- Clone layer: stays until `--unset` / `--reset`; session start lists it so it is not forgotten.
- Feature off: delete the two files; the committed config is untouched.
- An unreadable or corrupt layer file reads as empty and the doctor names it; a start never fails on it (fail open
  to the team default, the safe side).

## Settings

The registry (`scripts/lib/settings.js`, new) is the one list of tunable keys. Type and range come from SCHEMA. Where
each knob is read today:

| Key | Default | Read today |
|---|---|---|
| `usage.capPercent` | 85 (new) | no reader: `usage-cap-85` is a memory note and the orchestrate skill; part 3 reads it in `scripts/story/needs-you.js` |
| `codex.enabled` | auto | `scripts/codex/settings.js:settings`, used by `codex/jobs.js:run`, `codex/collect.js` |
| `review.model` | sonnet (new) | no reader: each `agents/*-reviewer.md` frontmatter `model:`; part 3 passes it when a reviewer starts |
| `stories.caps.inFlight`, `.inFlightPerMain` | 4, 2 | `scripts/story/mains.js:capOf`; `store.js` start hold; `check-invariants.js` |
| `heavySlots` | 2 | `scripts/lib/heavy-slot.js:slotsOf` / `acquireHeavy`; callers `lanes/check.js`, `ship/ship.js`, `codex/jobs.js`, `codex/collect.js`, `ship/merge-gate.js` |
| `modes.awayLengths` | [1,3,5] | `scripts/story/needs-you.js` (Away-length line) |
| `review.rounds` | 1 (new, #443) | no reader: "2 fix rounds" is prose in `rules/feature-spec.md` and the reviewer agents; #443 wires it |
| `merge.onGreen` | true (new) | no reader: "merge on green" is a memory note; part 3 gates the auto step in `ship/merge.js` |
| `prGate.requiredChecks` | [] | `scripts/ship/merge.js:refusal`, `ship/dev-release.js` (#445 extends it) |
| `merge.trainMax` | 6 | `scripts/ship/train.js` (line 205, `--max` wins) |
| `merge.trainWaitMinutes` | 15 | `scripts/ship/train.js`: the CI wait deadline |
| `pulse.staleMinutes` | new (#443) | no reader yet: the pulse in `scripts/hooks/agents-status-lib.js` and the dashboard; #443 declares it |
| `lanes.<name>.timeoutMinutes` | 15 | `scripts/lanes/runner.js:54` (`lane.timeoutMinutes ?? 15`), `lanes/screenshots.js:60` (fixed 15) |
| `codex.timeoutMinutes` | 45 | `scripts/codex/settings.js`, `codex/jobs.js:run` |
| `prGate.router.tinyMaxLines`, `.tinyPaths` | 20, docs | `scripts/story/route.js:routeOf` |

Route defaults: only the tiny side is tunable. The risky-by-path rule (`route.js`: core `DEFAULTS.riskyPaths`,
`runtime.protected`, the project's `riskyPaths`) applies after the setting and still raises a card to risky. The merge
gate, tests-first and review gates have no key here.

New keys (`usage.capPercent`, `review.model`, `review.rounds`, `merge.onGreen`, `pulse.staleMinutes`) go into
SCHEMA and DEFAULTS in the part that wires their reader. A missing key reads as its default, so `FORMAT` is not bumped.

## Notifications

- Session start and `/checkup`: the `Local settings:` list, once per start, only when overrides exist.
- A set prints one confirmation line (flow 1); the value already effective says `unchanged`.
- Never: a notice per read, per hook run or per agent start.

## Touches

- `scripts/lib/config.js:loadConfig`: the overlay hook. `parseConfig(text)` stays pure and takes no root, so its
  tests do not change.
- `scripts/lib/workflow-mode.js` is the per-clone precedent (`git config --local` for mode and `awayUntil`). Those
  stay in git config: time-boxed state with their own rules (`attended-away.md`). `modes.awayLengths` only offers the
  lengths. The new layer is a file because it holds typed values (numbers, lists) and a session scope git config lacks.
- Raw readers of the committed file: `scripts/story/migrate-types.js:119` (a migration, stays raw); `stale.js:mainPin`
  uses `loadConfig` and `trickster` is not tunable. Part 2 greps the rest and moves any tunable read onto `loadConfig`.
- Hooks and agents run through `loadConfig` and get effective values. The pinned-copy SHA check hashes the package,
  never the layer.
- #443 (`review.rounds`, `pulse.staleMinutes`), #445 (`prGate.requiredChecks`) and #630 (`runtime.primitives`)
  declare their knobs through the registry (`declare`) in their own PRs; this story gives the layer, `settings` and
  the list. `runtime.primitives` is a list: tunable only if its declaration says so.
- `trickster doctor`: checks the layer's JSON and ignored keys. Session start and `/checkup`: the list.
- `docs/specs/trickster.md` "Config file": a pointer here; `README.md`: a "Local settings" paragraph.

## Reuse

- Validation: `config-check.js` and the SCHEMA nodes in `config.js`, by key path. No second type table.
- Merge: the `withDefaults` style (object keys merged, lists replaced whole).
- Atomic write and main checkout: the helpers `install/setup.js` uses for `.gitignore`; `lib/main-checkout.js`.
- Cleanup rides the session-start sweep (`scripts/hooks/setup-check.js`) and `lib/retention.js`.
- CLI: `set` and `settings` in `bin/trickster.js`'s command table; no new binary.
- New: `scripts/lib/settings.js` (registry, read, write, effective, source). Searched: no typed local layer exists.

## Not included

- The dashboard page (#406); the mode (it stays `trickster.mode`).
- Any safety gate, `riskyPaths`, `extensions`, `trickster`/`channel`, lane commands and files.
- A per-story scope; a team-shared layer (that is the committed config, by PR); env-var overrides.
- Writing the committed config (no `--team`).

## Rollout (parts, each shippable alone)

1. **Layer and CLI.** `settings.js`, `applyLocal` in `loadConfig`, `set` / `settings`, both files, the refusals, the
   session sweep, the doctor check, the start and `/checkup` list. Already effective for keys that read through
   `loadConfig`: `heavySlots`, `stories.caps.*`, `modes.awayLengths`, `codex.*`, `merge.*`, `prGate.requiredChecks`,
   `prGate.router.tiny*`. Nothing changes until someone sets a value.
2. **Readers move.** Lane timeouts (`runner.js`, `screenshots.js` read the effective value; `lanes.<name>.timeoutMinutes`
   registers), any tunable still read raw, and a test that no tunable key is read from the committed file directly.
3. **New knobs.** `usage.capPercent`, `review.model`, `merge.onGreen` land in SCHEMA/DEFAULTS with their readers;
   `review.rounds` and `pulse.staleMinutes` come with #443, the checks growth with #445.
4. **Docs.** `trickster.md`, README, the orchestrate and checkup skills ("`trickster set` in chat").

## Decided (recommended)

- Decided (recommended): the layer is a file under the state dir, not git config: typed values, lists, a session scope.
- Decided (recommended): only registered keys are tunable (allow-list); the "Never" gates are absent and named with
  their reason when asked.
- Decided (recommended): the overlay is in `loadConfig`, so hooks and agents read the effective value with no change.
- Decided (recommended): the CI wait deadline is `merge.trainWaitMinutes`; no second key.
- Decided (recommended): `--session` needs a session id and refuses without one; a dead session's file is swept at
  the next start.
- Decided (recommended): a refused or invalid key in the layer file is ignored and reported, never fatal.
- Decided (recommended): new keys do not bump `FORMAT`.
- Decided (recommended): route defaults: only `tinyMaxLines` and `tinyPaths` are tunable; the risky rule always applies.
- Decided (recommended): `trickster settings` shows every key, not only the overridden ones.

## Spec values

- Command: `trickster set <key> <value> [--session]`; `--unset`, `--reset`; `trickster settings [--json]`.
- Lines: `<key> <value> (clone|session; team <v>)` and `<key> <value> (<source>)`.
- Review rounds default 1. Precedence: session > clone > committed config > built-in default.
- Files: `.trickster/settings.local.json`, `.trickster/session/<id>.json`.

## Open questions

- None blocking.

## Test plan

Journey set and read (`test/journeys/session-settings.test.js`):
  1. Owner runs `trickster set heavySlots 1` in a temp clone → the file holds it; `trickster settings` prints
     `heavySlots 1 (clone)`; `loadConfig(root).heavySlots` is 1.
  2. `--session` merge.trainMax 3 over a clone value 4 → effective 3 (session); the session file removed → 4.
  3. Refused: `branches.protected`, `prGate.testsFirst`, `prGate.router.riskyPaths`, `trickster`, an unknown key →
     reason printed, exit non-zero, no file written.
  4. Refused: bad value (`heavySlots 99`) → the schema message, layer unchanged. `--session` with no session id →
     refusal naming the clone scope.
  5. Hand-edited layer with one refused and one good key → good applies, bad ignored and named in `settings` and the
     doctor. A corrupt file reads as empty; the start does not fail.
  6. Session start and `/checkup` list `heavySlots 1 (clone; team 2)`; no head when no override.
  7. Cleanup: a dead session's file is gone at the next start; a live one stays.
  8. Route: `prGate.router.tinyMaxLines 100` set; a card touching `scripts/lib/process-start.js` is still risky.
  9. Race: two sets at the same second → the file is valid JSON, never half-written.
Rules (unit): registry lookup and refusal reasons; dotted key to nested value; merge order and list replace;
`unchanged` detection; typed value parse (`60`, `true`, `[1,3]`, a string).
Test files: `test/journeys/session-settings.test.js`, `test/session-settings-rules.test.js`

## Status

Spec written 03-12 from the owner's decisions; no Q&A open. Next: the spec review, then tests first (part 1).
