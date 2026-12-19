<!-- template: spec v4 -->
# Clone and session settings (#631)

Goal: the owner changes any tunable workflow value for this clone (later: this session), with no PR.
Not included: the session scope, a later part (Behaviour 9).

## Problem
Only the work profile's name is per clone (`git config trickster.work`) plus one knob (`trickster work --checks`).
Every other workflow value (codexNever, in-flight stories, heavy slots…) needs a config PR, so the owner keeps
uncommitted edits in one worktree (codexNever, 19-12) that other worktrees and agents never see.

## Threat model
Defends against a sloppy agent loosening its own workflow, not the owner. Proof: the Allow tap on `trickster set`
(an `ask` rule) and `deny` rules on editing the layer files; the command refuses an agent through `Switches.change`'s
own check (`callerAgent`, `TRICKSTER_AGENT`), reused, not copied. No gate ever reads the overlay. The chat route of
switches (#998) is not offered for `set`. Bug classes tested: an agent's set, a hand-edit, a gate-read key, a bad
value, a corrupt file, two sets racing, the overlay leaking into `loadBaseConfig`.

## Behaviour
1. `trickster set <key> <value>` writes one clone override; `trickster set --unset <key>` removes one; `--reset`
   removes all. Each entry stores `{ value, at, by }` as `switches.json` does.
2. Layer file `settings.json` in the trust folder (`.git/trickster/`, shared by every worktree of the clone, outside
   every branch). Found by reading `.git` through fs, memoized per process; any error or timeout reads as no overlay,
   never a failed start.
3. Two loaders: `loadConfig` (local readers: hooks, scripts, agents) applies the overlay; `loadBaseConfig`, the merge
   gate, CI and every raw JSON reader stay plain. Precedence: clone > committed config > built-in default. A list
   replaces, never merges.
4. Tunable keys are an allow-list registry of keys no gate reads: every `work.profiles.<name>.*` knob and
   `heavySlots`. A key path names its profile (`work.profiles.normal.codexNever`); `work.<knob>` means the clone's
   current profile. Anything else is refused: `<key>: not tunable: <reason>` (gate reads it, safety, format, unknown).
   A bad value gets the key's schema message. Nothing is written on a refusal.
5. Value parse: JSON first (`60`, `true`, `[]`, `["risky"]`, `"60"` for a string), else the bare word as a string.
6. `trickster settings [--json]` prints every tunable key: `<key> <effective value> (<source>)`, source = clone, config
   or default; a clone entry adds `set <date>` and, when `by` is missing, `hand-edited`. Session start (`story
   orchestrate`) and doctor list each override: `<key> <value> (clone; team <committed or default value>)`.
7. `trickster work --checks` writes through the layer (`work.profiles.<current>.builderCheckOn`) and the overlay also
   sets `builderCheckOnSet` for that profile; a REPAIRS step moves an old `trickster.builderCheckOn` git value once,
   and `fact-guard`'s pattern follows the new place.
8. A hand-edited file: a refused or invalid key is ignored and named by `settings` and doctor; a corrupt file reads as
   empty. Writes are atomic (temp file and rename) under the switches lock.
9. Later part: session scope (`--session`), with the session id written by the SessionStart hook into the trust
   folder; a file whose session id is no longer the recorded one is swept at the next start.

## Use cases
- The owner sets codexNever empty for this clone; every worktree and agent sees it → Spec value 1
- An agent tries to raise its own in-flight cap → Spec value 3
- An override of a key the merge gate reads is refused → Spec value 3
- The owner asks which values differ from the team's → Spec value 4
- Tonight's heavy slots only → Not included

## User journeys
First and daily:
- `trickster set work.profiles.normal.codexNever []`, Allow tap, `trickster settings` shows it (clone). → test: session-settings
Failure and recovery:
- a gate key or bad value is refused with its reason; a corrupt file reads as empty and doctor names it. → test: session-settings
Another person or machine:
- another clone keeps the committed values; nothing reaches the branch, a PR or the gate. → test: session-settings
Leaving and off:
- `--unset`, `--reset` bring back the team values. → test: session-settings

## Spec values
1. One overlay in `loadConfig`, clone scope, every worktree. 2. Gates and `loadBaseConfig` never see it. 3. Allow-listed
non-gate keys only; agents refused. 4. `settings`, start and doctor show each effective value, its source and age.
5. `--checks` moves onto the layer. 6. Session scope is a later part.

## Touches
**Files and callers:** `scripts/lib/config.js` (`loadConfig` overlay), `scripts/lib/config-base.js` (stays plain), new
`scripts/lib/settings.js` (registry, read, write), `bin/trickster.js` (`set`, `settings`), `scripts/lib/workflow-mode.js`
(`setChecks`), `scripts/lib/config-work.js` (`builderCheckOnSet`), `scripts/lib/switches.js` (agent check, lock),
`scripts/lib/switch-rules.js` and `scripts/install/plugin-settings.js` (ask `trickster set:*`, deny
`Edit(.git/trickster/settings.json)`), `scripts/hooks/fact-guard.js` (file list and builderCheckOn pattern),
`scripts/hooks/trust-guard.js` (covers `.git/trickster`, checked), `scripts/install/update-parts.js` (REPAIRS),
`scripts/story/orchestrate.js`, `scripts/checks/setup.js`; docs `docs/specs/trickster.md`, README, skill orchestrate.
**Old tests:** `trickster work --checks`, plugin-settings, fact-guard, config tests. **Lanes:** a config read and a
guard: risky route. **Reuse:** `trustDir`, `Switches.change`'s agent check and lock, `SCHEMA` checks, `SWITCH_ASK`.

## Alternatives and non-goals
Profile knobs only in git config: rejected by the owner (19-12). A file under `.trickster/`: rejected, agents can write
it. Gate keys (merge train, router, lane timeouts) local-only: rejected by the owner (19-12), dropped. Non-goals: a
Settings page (#930), team-wide changes (a config PR).

## Design probe
Uncovered: a forgotten override diverges for good; its age on every start and doctor line is the answer.
General form: one overlay for local readers and one registry; a new key is one row.
Wins: no config PR and no uncommitted edits for a workflow value.
Cost: one module, two verbs, one REPAIRS step; 49 `loadConfig` callers read one memoized file.
Changeability: one row per key.

## Rollout
Parts, each shippable alone: 1. layer, registry, `set` and `settings`, rules and guards; 2. `--checks` moves onto it
(REPAIRS); 3. start and doctor lines; 4. session scope; 5. docs. After part 1 this repo's uncommitted codexNever edit
moves onto `trickster set` and the file is reverted. No config format change.

## Contract
Verbs `trickster set`, `trickster settings`; the `<key> <value> (<source>)` and `(clone; team <v>)` lines; the layer
file's place.

## Test plan
Journey session-settings (`test/journeys/session-settings.test.js`), temp clones with spaces and non-ASCII letters:
set codexNever empty, read from a second worktree; `loadBaseConfig` ignores the overlay; refused gate key, safety key,
unknown key, bad value (no write); agent payload refused; hand-edit shows `hand-edited`, one bad key ignored and named;
corrupt file and an unreadable `.git` read as no overlay; two sets racing leave valid JSON; `--checks` git value moved
once and honoured through `builderCheckOnSet`; a `loadConfig` budget run stays within its budget.
Rules (`test/session-settings-rules.test.js`): registry lookup and reasons, `work.<knob>` to the current profile,
precedence, list replace, value parse (`60`, `true`, `[]`, `"60"`, a bare word).

## Status
03-12: first spec (session layer). 05-12: parked until the first project install. 19-12: owner Q&A: full layer, owner-only (Allow tap),
codexNever first. Critic (8 findings) and owner Q&A: gate-read keys dropped, session scope a later part.
Tests first: f9d1ad30
