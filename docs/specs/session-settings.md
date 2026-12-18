<!-- template: spec v4 -->
# Clone and session settings (#631)

Goal: the owner changes any tunable workflow value for this clone or this session, with no PR.

## Problem
Only the work profile's name is per clone (`git config trickster.work`) plus one knob (`trickster work --checks`).
Every other value (codexNever, in-flight stories, heavy slots, review rounds, usage cap…) needs a config PR, so the
owner keeps uncommitted edits in one worktree (codexNever, 19-12) that other worktrees and agents never see.

## Threat model
Defends against a sloppy agent loosening its own workflow, not the owner. Proof: the Allow tap on `trickster set`
(an `ask` rule, as for `trickster switch`) and a `deny` on editing the layer files; the command refuses an agent
(the check of `switches.js`). Safety gates are never tunable (CLAUDE.md "Never" list). Bug classes tested: an agent's
set, a hand-edit of the file, a safety key, a bad value, a corrupt file, two sets racing.

## Behaviour
1. `trickster set <key> <value> [--session]` writes one override; `--unset <key>`, `--reset` remove one or all of a
   scope. Clone scope by default.
2. Layer files in the trust folder (`.git/trickster/`, shared by every worktree of the clone, outside every branch):
   `settings.json` (clone) and `sessions/<id>.json` (session; `--session` without a session id is refused naming the
   clone scope). A dead session's file is swept at the next session start.
3. Precedence: session > clone > committed config > built-in default. The overlay is applied in `loadConfig`, so hooks,
   scripts and agents read the effective value with no change of their own. A list replaces, never merges.
4. Tunable keys are an allow-list registry: every `work.profiles.<name>.*` knob (codexNever, codexPromptPaths, stories,
   builders, builderCheck, builderCheckOn, …), `heavySlots`, `merge.trainMax`, `merge.trainWaitMinutes`,
   `review.rounds`, lane `timeoutMinutes`, `prGate.router.tinyMaxLines` and `tinyPaths`. Anything else is refused:
   `<key>: not tunable: <reason>` (safety gate, format, branch names, unknown key). A bad value gets the key's schema
   message. Nothing is written on a refusal.
5. `trickster settings [--json]` prints every tunable key: `<key> <effective value> (<source>)`, source = session,
   clone, config or default. Session start (`story orchestrate`) and doctor list each override:
   `<key> <value> (clone; team <v>)`; nothing when there is none.
6. `trickster work --checks` stays and writes through the same layer (`work.profiles.<current>.builderCheckOn`); its
   old git config value is read once and moved by a REPAIRS step.
7. A hand-edited file: a refused or invalid key is ignored and named by `settings` and doctor; a corrupt file reads as
   empty and never fails a start. Writes are atomic (temp file and rename) under the clone's lock.

## Use cases
- The owner sets codexNever to empty for this clone; every worktree and agent sees it → Spec value 1
- The owner lowers heavy slots for tonight's session only → Spec value 2
- An agent tries to raise its own in-flight cap → Spec value 4
- The owner asks which values differ from the team's → Spec value 5

## User journeys
First and daily:
- `trickster set work.profiles.normal.codexNever []`, Allow tap, `trickster settings` shows it (clone). → test: session-settings
Failure and recovery:
- a safety key or bad value is refused with its reason; a corrupt file reads as empty and doctor names it. → test: session-settings
Another person or machine:
- another clone keeps the committed values; nothing reaches the branch or a PR. → test: session-settings
Leaving and off:
- `--unset`, `--reset`; a session's overrides end with it. → test: session-settings

## Spec values
1. One overlay in `loadConfig`, clone and session scopes. 2. Session overrides end with the session. 3. Precedence
session > clone > config > default. 4. Allow-listed keys only; safety gates and agents refused. 5. `trickster settings`
and the start list show every effective value and its source. 6. `--checks` moves onto the layer.

## Touches
**Files and callers:** `scripts/lib/config.js` (`loadConfig` applies the overlay), new `scripts/lib/settings.js`
(registry, layer read and write), `bin/trickster.js` (verbs `set`, `settings`), `scripts/lib/workflow-mode.js`
(`setChecks` writes through the layer), `scripts/install/plugin-settings.js` and `scripts/lib/switch-rules.js` (ask and
deny rules), `scripts/install/update-parts.js` (REPAIRS step), `scripts/story/orchestrate.js` and
`scripts/checks/setup.js` (override lines), docs: `docs/specs/trickster.md`, README, skill orchestrate.
**Old tests:** `trickster work --checks` tests, plugin-settings tests, config tests. **Lanes:** a gate-adjacent config
read: risky route. **Reuse:** `trustDir` (main-checkout.js), the agent refusal and lock of `switches.js`, the
`SCHEMA` checks of config.js, `SWITCH_ASK` shape.

## Alternatives and non-goals
Profile knobs only in git config (`trickster work --set`): rejected by the owner (19-12), the full layer was chosen.
A file under `.trickster/`: rejected, agents can write it. Agents setting non-safety keys: rejected (owner only).
Non-goals: a Settings page on the dashboard (#930 later), team-wide changes (still a config PR).

## Design probe
Uncovered: none found.
General form: one overlay and one registry; a new tunable key is one registry row.
Wins: no config PR and no uncommitted edits for a workflow value.
Cost: one module, two verbs, one REPAIRS step.
Changeability: one row per key.

## Rollout
Parts, each shippable alone: 1. layer, registry, `set` and `settings`, rules; 2. `--checks` moves onto it (REPAIRS);
3. start and doctor lines; 4. docs. No config format change.

## Contract
Verbs `trickster set`, `trickster settings`; the `<key> <value> (<source>)` line; the layer files' place.

## Test plan
Journey session-settings (`test/journeys/session-settings.test.js`), temp clones with spaces and non-ASCII letters:
set codexNever empty, read from a second worktree of the clone; session over clone, session file removed; refused
safety key, unknown key, bad value (no write); agent payload refused; hand-edit with one bad key; corrupt file; two
sets racing leave valid JSON; `--checks` old git config value moved once; route tiny keys never make a risky path tiny.
Rules (`test/session-settings-rules.test.js`): registry lookup and reasons, dotted keys, precedence, list replace,
typed value parse (`60`, `true`, `[]`, a string).

## Status
03-12: first spec (session layer). 05-12: parked after GNG. 19-12: owner Q&A: full layer kept, owner-only changes
(Allow tap), codexNever as the first key; spec redone in v4 against today's `trickster work` and switches.
