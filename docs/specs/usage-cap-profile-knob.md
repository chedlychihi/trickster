<!-- template: spec v4 -->
# Usage cap is a per-clone profile knob (#1003)

Feature: the weekly usage cap moves from `modes.usageCap` to the profile knob `work.profiles.<name>.usageCap`.
Targets: none (no screen change).
Goal: the user changes the weekly cap for their own clone with one command and no PR.
Who: the clone's owner, a few times a week; the orchestrator reads the cap before every job it starts.
Not included: a cap for one run only (open question 4).

Builds after #934 (`docs/specs/night-run-stays-normal-not-away.md`). Every statement here is about the tree after #934.

## Today
| What | Where |
|---|---|
| The cap is a committed team key, 50-100, default 85; a clone cannot override it | `scripts/lib/config.js` (`modes` schema and defaults) |
| No script reads it: only the skill texts name it | `skills/orchestrate/notice.md` "Slots", `modes.md` |
| Profile knobs are committed defaults plus a per-clone layer (`settings.json`, `trickster set`) | `scripts/lib/config-work.js`, `scripts/lib/settings.js`, `loadConfig` |
| `trickster settings` prints every knob of every profile and takes no key; `trickster work` asks the user on every call | `scripts/settings/cli.js`, `scripts/install/plugin-settings.js` |
| A second cap key, `work.profiles.night.weeklyCap`, is left accepted and unread by #934 | `config-work.js` |

## Use cases
- Owner wants a higher cap on this clone today, with no PR → Spec value 3
- Orchestrator needs the cap before it starts a job, unattended, with no permission prompt → Spec value 4
- Team wants one default cap for every clone → Spec value 2
- A project whose committed config has `modes.usageCap` updates trickster and keeps its cap → Spec value 6
- A newer package reads a config that is not updated yet → Spec value 7
- A project that never set the cap sees no change (85) → Spec value 1
- An agent tries to raise the cap → Spec value 3
- Owner wants a higher or lower cap for one run only (open question 4) → Not included

## User journeys
First and daily:
- 1. `trickster set work.usageCap 95` 2. `trickster settings work.usageCap` prints 95 3. the committed config is unchanged → test: usage-cap-knob
- 1. the owner switches profile 2. `trickster settings work.usageCap` prints that profile's cap → test: usage-cap-knob
Failure and recovery:
- A value of 49, 101, 85.5 or a word is refused naming the key; `set --unset` returns to the team value or 85. → test: usage-cap-knob
Another person or machine:
- A second clone of the same repository still reads the team value or 85. → test: usage-cap-knob
- A config with `modes.usageCap: 70` loads before the update and after it, with cap 70 in every profile. → test: usage-cap-knob
Leaving and off: none: a cap has no off state, 100 is the highest

## Behaviour
| Rule | What |
|---|---|
| R1 | `usageCap` is a knob of every profile: whole percent, 50-100, default 85. The settings registry picks it up from the schema, so `set` and the owner-only check need no new code |
| R2 | Order as for every knob: clone setting, else committed config, else 85 |
| R3 | `trickster settings <key>` prints that one row; `work.usageCap` names the active profile's knob, as `set` does: `work.profiles.normal.usageCap 95 (clone)`. An unknown key is refused. No key: all rows, as today |
| R4 | `notice.md` and `modes.md` say: run `trickster settings work.usageCap` before a job starts. Plain form only: the ask rule `node *trickster* set*` also matches the node form. No `modes.usageCap`, `awayCap` or `weeklyCap` is left in them |
| R5 | `modes.usageCap` and `work.profiles.night.weeklyCap` leave the schema and the defaults. No reader falls back to them |

## Spec values
1. Default 85, range 50-100, whole percents.
2. The committed config may set `work.profiles.<name>.usageCap` as the team default.
3. A clone overrides it with `trickster set work.usageCap <n>` (active profile) or the full key; owner only, no PR.
4. The one source a skill reads is `trickster settings work.usageCap`, which never asks for permission where `trickster *` is allowed.
5. `modes.usageCap` is refused as an unknown key in a format 21 config.
6. Format step 21: `modes.usageCap` other than 85 is copied into the four profiles' `usageCap`; the key is removed, and `modes` too when empty.
7. A format 20 file is stepped in memory by a newer package, so it loads before `trickster update`.
8. `weeklyCap` is removed by the same step, from the config and from the clone's `settings.json`; its value is not carried over, and a removed clone entry is told.

## Migration
| Before | After `trickster update` | Notice |
|---|---|---|
| `modes.usageCap: 70` | `work.profiles.{light,normal,turbo,night}.usageCap: 70`; no `modes.usageCap` | `modes.usageCap is now work.profiles.<name>.usageCap (70 in each); for this clone only: trickster set work.usageCap <n>` |
| `modes.usageCap: 85` | key removed, nothing added | the same line without the value |
| no key | only `version` changes | none |
| `night.weeklyCap` in the config | removed | none: unread since #934 |
| `night.weeklyCap` in the clone's `settings.json` | entry deleted | `removed work.profiles.night.weeklyCap from this clone's settings: the cap is work.profiles.<name>.usageCap now` |

- New file `scripts/lib/migrations-21.js` (`migrations.js` is at 259 of 260 lines): `STEP { to: 21, notice, config }` and `REPAIR { state }`, both added on existing lines of `migrations.js`. `FORMAT` 20 → 21.
- The clone entry is a `REPAIRS` `state` step because `update` prints what that returns; a `MIGRATIONS` `state` return is dropped.
- This repo's `trickster.config.json` has neither key: only `version` becomes 21.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | the knob, the migration and the read command | 3 |
| B | texts, repo config and notes | 2 |
| C | tests | 2 |

One branch, one PR. Build items:
- A1 `config-work.js`: add `usageCap`, drop `weeklyCap`; `config.js`: drop `modes.usageCap`, `FORMAT` 21
- A2 `migrations-21.js`, wired in `migrations.js`
- A3 `scripts/settings/cli.js`: the key argument; the usage line in `bin/trickster.js`
- B1 `notice.md`, `modes.md`, the night line of `workflow-map-kinds.js`, the "weekly usage cap" words of `README.md` if #934 leaves them
- B2 `trickster.config.json` version; superseded notes in three specs; `docs/changes/1003-usage-cap-knob.md`
- C1 new `test/unit/usage-cap-knob.test.js`
- C2 edit the old tests named in Touches

## Product or this repo
| Change | Which |
|---|---|
| `scripts/`, `bin/`, `skills/` | product |
| `docs/`, `README.md`, `test/`, `trickster.config.json` | this repo |

## Reuse
| Piece | From |
|---|---|
| Schema, defaults | `scripts/lib/config-work.js` `knobs`, `PLAN_DEFAULTS` |
| Per-clone layer, owner check, `work.x` alias | `scripts/lib/settings.js` `resolve`, `details` |
| Format step | `migrations-16.js` as the model; clone entries as in `REPAIR_ISOLATION` |
| Printed row | `scripts/settings/cli.js` `lines` |

## Touches
| What | Files | Also in #934 |
|---|---|---|
| Code | `scripts/lib/config-work.js`, `scripts/lib/config.js`, `scripts/lib/migrations.js`, `scripts/lib/migrations-21.js` (new) | no (#934 leaves them alone) |
| Code | `scripts/settings/cli.js`, `bin/trickster.js` (usage line) | no |
| Text | `skills/orchestrate/modes.md`, `skills/orchestrate/notice.md`, `README.md` (Away line) | yes |
| Text | `scripts/story/workflow-map-kinds.js` (night line, "weekly cap") | no |
| Repo | `trickster.config.json` (`version` only), `docs/changes/1003-usage-cap-knob.md` (new) | no |
| Notes | `docs/specs/one-away-mode.md` (value 16), `docs/specs/night-run.md`, `docs/specs/night-run-stays-normal-not-away.md` (names `modes.usageCap`) | yes |
| Tests, edited | `test/attended-away-rules.test.js` (the two `usageCap` tests), `test/night-run-rules.test.js` (knobs test) | yes |
| Tests, edited | `test/unit/work-profiles.test.js` (full profile tables, `weeklyCap`) | no |
| Tests, new | `test/unit/usage-cap-knob.test.js` | no |

- Paths with #1135 (PR #575) merged: the first two edited tests are in `test/lib/`; the `test/unit/` paths do not move.
- The new test needs no lane edit: the `unit` lane holds `test/unit/**` before and after #575.
- Callers: `withDefaults`, `loadConfig` and `parseConfig` carry the knob with no edit.
- #934 removes the other `weeklyCap` reader (`switch-chat.js`), `night.js` and `--cap`. If `awayCap` survives it in `workflow-mode.js`, delete it here.
- Lanes: as `check` selects them from the files above.
- Build items: 7.
- In flight: #934 lands first. PR #575 and PR #591 (`config.js`, `bin/trickster.js`, config) land first, see Rollout.

## Alternatives and non-goals
| Option | Verdict |
|---|---|
| `trickster settings <key>` | taken: no prompt, one line |
| A line in `trickster work` | not taken: that verb asks on every call, so a night run would stop |
| `trickster settings` as it is | not taken: it prints every profile and does not name the active one |
| No format bump (see Rollout) | not taken |
| One clone key outside the profiles, like `heavySlots` | open question 4 |

Not included: a cap that lapses by itself, reading the plan usage in a script, a gate that enforces the cap, a `--cap` flag, a workflow map setting for the knob.

## Threat model
The cap is pacing, not a safety gate. Raising it spends the user's own quota: `trickster set` stays owner-only, and an agent only prints.

## Design probe
Uncovered: an account with several clones has one weekly limit and one cap per clone: Not included
General form: the existing knob layer; a later pacing value is one more row.
Wins: one key instead of two caps, and a cap change costs no PR or CI run.
Cost: a format bump: the owner runs `/trickster:update` once per clone.
Changeability: the schema row in `config-work.js`; the pacing rule in `notice.md`.

## Rollout
Order: the last config change of a run, merged after #575 and #591. After it, no checkout that holds format 21 can commit, push or merge until the update, so nothing else can merge behind it. If #575 is not merged yet, this PR waits.

After the merge, the clone still runs a format 20 pinned copy, shared by all its worktrees:

| Who | Sees |
|---|---|
| A checkout still at version 20 (a worktree not caught up, a session started in one) | works as before |
| A checkout that holds the merge (main after its pull, a worktree after `story catch-up`): commit, push, `gh pr merge` | `Blocked: no commit, push or merge until the pinned package is trusted` with `trickster.config.json is format 21, newer than trickster <v> reads (20)` |
| The same checkout, other hooks | the same message; the hook does not run |
| The same checkout, a `trickster` command of the pinned copy | refused: `config format newer than this package knows (20)` |
| A session starting there | told first that no commit or push works |
| An unattended `trickster update --auto` | `needs the owner: this update migrates the config or state format (to 21)`; nothing changes |

A running agent sees what the checkout its hooks were started in sees.
Fix: the owner types `/trickster:update` once in the clone (plugin and pinned copy move to the format 21 version). Every worktree then works; one still at version 20 is stepped in memory.

Without a format bump: keep `version` 20, make the step a `REPAIRS` entry, and map `modes.usageCap` inside `parseConfig` before validation. Nothing halts tonight. Cost: that mapping stays for good (a compatibility layer), and an older copy reading a committed `usageCap` says `unknown key` instead of "update trickster".

Undo: revert the PR, then `update` back; a clone's `usageCap` entry shows as `ignored:`.

## Contract
| Item | Change |
|---|---|
| `modes.usageCap` | removed, migrated |
| `work.profiles.night.weeklyCap` | removed |
| `work.profiles.<name>.usageCap` | new, committed or per clone |
| `trickster settings [<key>]` | new optional key; output without one unchanged |
| hand-off line `paused at <n>% weekly usage` | kept |

## Test plan
Journey usage-cap-knob (`test/unit/usage-cap-knob.test.js`):
  1. Owner sets 95 on one clone → `settings work.usageCap` prints 95 there, 85 in a second clone, committed config unchanged
  2. Refused: 49, 101, 85.5, a word; an agent's `set`; an unknown key for `settings` → the key or "only the owner" is named, nothing stored
  3. Cleanup: `set --unset` → the team value, else 85
  4. Profile switch → that profile's cap
  5. Format 20 config with 70 → loads with 70; after update the four profiles hold 70, the old key is gone
  6. Format 20 with 85, or no key → no `usageCap` written; a clone's `weeklyCap` entry is deleted and the notice says so
  7. Format 21 config with `modes.usageCap` → refused as unknown key
Race: none added; clone settings are already written under a lock.
Rules (unit tests): step 21 run twice changes nothing; `notice.md` and `modes.md` name `trickster settings work.usageCap` and no old key.
Test files: `test/unit/usage-cap-knob.test.js`, `test/attended-away-rules.test.js`, `test/night-run-rules.test.js`, `test/unit/work-profiles.test.js`.

## Open questions
Drafted with option a of each.

| # | Question | Options |
|---|---|---|
| 1 | May the committed config set the knob? | a) yes, like every knob (Recommended) · b) clone only, refused in the committed config |
| 2 | What happens to a committed `modes.usageCap`? | a) copied into the four profiles (Recommended) · b) dropped, the notice prints the `set` command |
| 3 | `night.weeklyCap`? | a) removed in this step (Recommended) · b) left accepted and unread · c) copied to night's `usageCap` |
| 4 | What does a cap belong to: a profile, the clone, or one run? A `set` stays until unset and applies to one profile | a) per profile, as the story says; one run: set and unset by hand (Recommended) · b) one clone key, so a profile switch never changes the cap; one run: by hand · c) per profile, plus a cap that lapses with a night run (more code) |

## Critique
Critic: spec-reviewer a-1003-spec-reviewer at 0546639, 5 findings
- Finding 1: taken: `trickster work` asks on every call; no existing command prints one cap (`settings` takes no key), so `settings` gets a key argument (value 4, R3, R4).
- Finding 2: owner question 4.
- Finding 3: taken: `migrations-21.js`, README, the #934 spec and #575 are in Touches; the new test sits in `test/unit/`, so no lane edit.
- Finding 4: taken: Rollout sets the merge order, what a format 20 clone sees and the fix, and the no-bump cost.
- Finding 5: taken: a `REPAIRS` state step tells the deleted clone entry (value 8, Migration).

## Status
Drafted 21-12, updated after the critic's 5 findings. Waiting: owner answers, #934 merged. No tests, no code.
