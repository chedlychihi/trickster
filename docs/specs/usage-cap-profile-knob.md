<!-- template: spec v4 -->
# Usage cap is a per-clone profile knob (#1003)

Feature: the weekly usage cap moves from `modes.usageCap` to the profile knob `work.profiles.<name>.usageCap`.
Targets: none (no screen change).
Goal: the user changes the weekly cap for their own clone with one command and no PR.
Who: the clone's owner, a few times a week; the orchestrator reads the cap before every job it starts.

Builds after #934 (`docs/specs/night-run-stays-normal-not-away.md`). Every statement here is about the tree after #934.

## Today
| What | Where |
|---|---|
| The cap is a committed team key, 50-100, default 85; a clone cannot override it | `scripts/lib/config.js` (`modes` schema and defaults) |
| No script reads it: only the skill texts name it | `skills/orchestrate/notice.md` "Slots", `modes.md` |
| Profile knobs are committed defaults plus a per-clone layer (`settings.json`, `trickster set`) | `scripts/lib/config-work.js`, `scripts/lib/settings.js`, `loadConfig` |
| A second cap key, `work.profiles.night.weeklyCap`, is left accepted and unread by #934 | `config-work.js` |

## Use cases
- Owner wants a higher cap on this clone today, with no PR → Spec value 3
- Orchestrator needs the cap before it starts a builder, test-writer or Codex job → Spec value 4
- Team wants one default cap for every clone → Spec value 2
- A project whose committed config has `modes.usageCap` updates trickster and keeps its cap → Spec value 6
- A newer package reads a config that is not updated yet → Spec value 7
- A project that never set the cap sees no change (85) → Spec value 1
- An agent tries to raise the cap → Spec value 3

## User journeys
First and daily:
- 1. `trickster set work.usageCap 95` 2. `trickster work` prints `usage cap: 95%` 3. the committed config is unchanged → test: usage-cap-knob
- 1. the owner switches profile 2. `trickster work` prints that profile's cap → test: usage-cap-knob
Failure and recovery:
- A value of 49, 101, 85.5 or a word is refused naming the key; `set --unset` returns to the team value or 85. → test: usage-cap-knob
Another person or machine:
- A second clone of the same repository still reads the team value or 85. → test: usage-cap-knob
- A config with `modes.usageCap: 70` loads before the update and after it, with cap 70 in every profile. → test: usage-cap-knob
Leaving and off: none: a cap has no off state, 100 is the highest

## Behaviour
| Rule | What |
|---|---|
| R1 | `usageCap` is a knob of every profile: whole percent, 50-100, default 85. The settings registry picks it up from the schema, so `trickster set`, `settings` and the owner-only check need no new code |
| R2 | Order as for every knob: clone setting, else committed config, else 85 |
| R3 | `trickster work` prints `usage cap: <n>%` for the active profile, the clone layer applied. Printing is allowed to agents, as today |
| R4 | `notice.md` and `modes.md` say: read the `usage cap` line of `trickster work` before a job starts. No `modes.usageCap`, `awayCap` or `weeklyCap` is left in them |
| R5 | `modes.usageCap` and `work.profiles.night.weeklyCap` leave the schema and the defaults. No reader falls back to them |

## Spec values
1. Default 85, range 50-100, whole percents.
2. The committed config may set `work.profiles.<name>.usageCap` as the team default.
3. A clone overrides it with `trickster set work.usageCap <n>` (active profile) or the full key; owner only, no PR.
4. The one source a skill reads is the `usage cap: <n>%` line of `trickster work`.
5. `modes.usageCap` is refused as an unknown key in a format 21 config.
6. Format step 21: `modes.usageCap` other than 85 is copied into the four profiles' `usageCap`; the key is removed, and `modes` too when empty.
7. A format 20 file is stepped in memory by a newer package, so it loads before `trickster update`.
8. `weeklyCap` is removed by the same step, from the config and from the clone's `settings.json`; its value is not carried over.

## Migration
| Committed config before | After `trickster update` | Notice |
|---|---|---|
| `modes.usageCap: 70` | `work.profiles.{light,normal,turbo,night}.usageCap: 70`; no `modes.usageCap` | `modes.usageCap is now work.profiles.<name>.usageCap (70 in each); for this clone only: trickster set work.usageCap <n>` |
| `modes.usageCap: 85` | key removed, nothing added | the same line without the value |
| no key | only `version` changes | none |
| `work.profiles.night.weeklyCap` | removed | none: unread since #934 |

- One step `{ to: 21, notice, config, state }` in `scripts/lib/migrations.js`; `FORMAT` 20 → 21.
- `state` deletes clone entries `work.profiles.*.weeklyCap`, else `settings` shows them as `ignored:` for good.
- No `REPAIRS` entry: the format step covers every config the old format allowed.
- This repo's `trickster.config.json` has neither key: only `version` becomes 21.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | the knob, the migration and the printed line | 3 |
| B | skill texts, repo config and notes | 2 |
| C | tests | 2 |

One branch, one PR. Build items:
- A1 `config-work.js`: add `usageCap`, drop `weeklyCap`; `config.js`: drop `modes.usageCap`, `FORMAT` 21
- A2 `migrations.js`: step 21
- A3 `scripts/work/cli.js`: the `usage cap` line
- B1 `notice.md`, `modes.md`, the night line of `workflow-map-kinds.js`
- B2 `trickster.config.json` version; superseded notes in two specs; `docs/changes/1003-usage-cap-knob.md`
- C1 new `test/usage-cap-knob.test.js`
- C2 edit the old tests named in Touches

## Product or this repo
| Change | Which |
|---|---|
| `scripts/`, `skills/` | product |
| `docs/`, `test/`, `trickster.config.json` | this repo |

## Reuse
| Piece | From |
|---|---|
| Schema, defaults | `scripts/lib/config-work.js` `knobs`, `PLAN_DEFAULTS` |
| Per-clone layer, owner check | `scripts/lib/settings.js`, `trickster set`: unchanged |
| Format step | `scripts/lib/migrations.js`; clone entries as in `REPAIR_ISOLATION` |
| Printed line | `scripts/work/cli.js` `main`, the loaded config and `WM.profileName` |

## Touches
| What | Files | Also in #934 |
|---|---|---|
| Code | `scripts/lib/config-work.js`, `scripts/lib/config.js`, `scripts/lib/migrations.js` | no (#934 leaves them alone) |
| Code | `scripts/work/cli.js` | yes |
| Text | `skills/orchestrate/modes.md`, `skills/orchestrate/notice.md` | yes |
| Text | `scripts/story/workflow-map-kinds.js` (night line, "weekly cap") | no |
| Repo | `trickster.config.json`, `docs/changes/1003-usage-cap-knob.md` (new) | no |
| Notes | `docs/specs/one-away-mode.md` (value 16), `docs/specs/night-run.md` | yes |
| Tests, edited | `test/attended-away-rules.test.js` (the two `usageCap` tests) | yes (another test) |
| Tests, edited | `test/night-run-rules.test.js` (knobs test) | yes (rewrites the file, keeps this test) |
| Tests, edited | `test/unit/work-profiles.test.js` (full profile tables, `weeklyCap`) | no |
| Tests, new | `test/usage-cap-knob.test.js` | no |

- Callers: `withDefaults`, `loadConfig` and `parseConfig` carry the knob with no edit.
- #934 removes the other `weeklyCap` reader (`switch-chat.js`), `night.js` and `--cap`. If `awayCap` survives it in `workflow-mode.js`, delete it here.
- Lanes: as `check` selects them from the files above.
- Build items: 7.
- In flight: #934 lands first. PR #591 also edits `config.js` and `trickster.config.json`: the later one merges the base in.

## Alternatives and non-goals
| Option | Verdict |
|---|---|
| Profile knob, shown by `trickster work` | taken: one new line of output, no new command |
| Skills read `trickster settings` | not taken: over 100 lines of output to find one value |
| One clone key outside the profiles, like `heavySlots` | open question 4 |

Not included: reading the plan usage in a script, a gate that enforces the cap, a `--cap` flag, a workflow map setting for the knob.

## Threat model
The cap is pacing, not a safety gate. Raising it spends the user's own quota: `trickster set` stays owner-only, and an agent only prints.

## Design probe
Uncovered: an account with several clones has one weekly limit and one cap per clone: Not included
General form: the existing knob layer; a later pacing value is one more row.
Wins: one key instead of two caps, and a cap change costs no PR or CI run.
Cost: a format bump: each clone runs `trickster update` once.
Changeability: the schema row in `config-work.js`; the pacing rule in `notice.md`.

## Rollout
- A pinned copy older than format 21 refuses a format 21 config and says to update: run `trickster update`.
- Undo: revert the PR; a clone's `usageCap` entry then shows as `ignored:`.

## Contract
| Item | Change |
|---|---|
| `modes.usageCap` | removed, migrated |
| `work.profiles.night.weeklyCap` | removed |
| `work.profiles.<name>.usageCap` | new, committed or per clone |
| `trickster work` output | new line `usage cap: <n>%` |
| hand-off line `paused at <n>% weekly usage` | kept |

## Test plan
Journey usage-cap-knob (`test/usage-cap-knob.test.js`):
  1. Owner sets 95 on one clone → `work` prints 95 there, 85 in a second clone, committed config unchanged
  2. Refused: 49, 101, 85.5, a word; an agent's `set` → the key or "only the owner" is named, nothing stored
  3. Cleanup: `set --unset` → the team value, else 85
  4. Profile switch → that profile's cap
  5. Format 20 config with 70 → loads with 70; after update the four profiles hold 70, the old key is gone
  6. Format 20 with 85, or no key → no `usageCap` written; a clone's `weeklyCap` entry is deleted
  7. Format 21 config with `modes.usageCap` → refused as unknown key
Race: none added; clone settings are already written under a lock.
Rules (unit tests): step 21 run twice changes nothing; `notice.md` and `modes.md` name the `usage cap` line and no old key.
Test files: `test/usage-cap-knob.test.js`, `test/attended-away-rules.test.js`, `test/night-run-rules.test.js`, `test/unit/work-profiles.test.js`.

## Open questions
Drafted with option a of each.

| # | Question | Options |
|---|---|---|
| 1 | May the committed config set the knob? | a) yes, like every knob (Recommended) · b) clone only, refused in the committed config |
| 2 | What happens to a committed `modes.usageCap`? | a) copied into the four profiles (Recommended) · b) dropped, the notice prints the `set` command |
| 3 | `night.weeklyCap`? | a) removed in this step (Recommended) · b) left accepted and unread · c) copied to night's `usageCap` |
| 4 | Per profile, or one value for the clone? | a) per profile, as the story says (Recommended) · b) one clone key, so a profile switch never changes the cap |

## Critique

## Status
Drafted 21-12. Waiting: critic, owner answers, #934 merged. No tests, no code.
