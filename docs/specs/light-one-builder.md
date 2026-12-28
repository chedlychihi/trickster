<!-- template: spec v4 -->
# Light and Turbo become numbers of Normal (#1078)
Feature: one way of working, Normal; how many builders run is its setting
Goal: the user decides how much is built side by side, and nobody has to learn what a mode name means.
Concepts: problem hard-coded special case; code configuration default, single source of truth
Area: `docs/features/night-and-away.md`, `reviews-and-building.md`, `switches.md`
What it is: Light and Turbo become numbers of Normal; `night`, a night run and Away stay as they are.
Why: Light and Turbo are Normal with other numbers, yet each has its own checks, texts and rules.
How it works for you: you set how many builders run, and with Codex on one more story is built beside them.
What changes: Light and Turbo go as modes; the checks are the same at every number of builders.
Who: every user of trickster; the conversation that starts agents and Codex jobs.
Flow:
  1. The user says how many builders (`trickster set work.builders 1`) → that many run, and one Codex job beside them.
Who can do what: only the user changes the settings; the conversation starts agents and Codex jobs.
Created / changed: config format 26, written by the update.
Ends / cleanup: `work.default`, `work.profiles.light` and `.turbo` leave the config and the clone's settings.
Settings: no new one.
Notifications: the update says in one line what moved.
Reuse: `migrations-25.js:STEP` (step form), `config-work.js:DEFAULTS`, `workflow-mode.js:profileName`, `codex/settings.js:settings`
Not included: any other value, guard, message or setting; the `night` profile and `work <profile>` (the removal story).
Open questions: none
## Use cases
- A user wants fewer or more builders → Spec value 1
- A user plays a game while the work goes on → Spec value 4
- A project or clone on Light or Turbo updates → Spec value 5
## User journeys
First and daily:
- 1. Set the builders 2. save a card 3. the next-step line names Codex only where the card and the project allow it → test: call-line
Failure and recovery: none: every start and refusal stays as it is today
Another person or machine:
- 1. A project or clone on Light or Turbo updates 2. it is on Normal with those numbers → test: merge-into-normal
Leaving and off: none: no new thing to switch off or remove
## Parts
| Part | One concern | Build items |
|---|---|---|
| 1 | Light and Turbo become numbers of Normal | 4 |

1. **One rule:** code reads a number, never a profile's name. Files under `scripts/`.
   - `NAMES` (`lib/config-work.js:28`) and `PROFILES` (`lib/workflow-mode.js:12`) are `normal`, `night`; `MODES` (`lib/config.js:9`) is Normal, Away.
   - `work.default` goes; each reader takes `normal`: `lib/config.js:224`, `config-work.js`, `workflow-mode.js`, `story/one-list.js:200`, `story/needs-you.js:63`, `codex/kinds.js:8`, `hooks/agent-slots.js:63`, `settings/ready.js`.
   - Deleted: the name test at `hooks/built-gate.js:50`; the heavy slot's `mode` argument (`lib/heavy-slot.js:95`, callers `ship/ship.js`, `ship/merge-gate.js`, `lanes/check.js`, `lanes/why.js`, `codex/collect.js`).
   - `checks/tool-facts.js:7` asks `builders === 0` (also read by `checks/cheap-gates.js`).
   - The ready sets (`settings/ready*.js`) lose `DAY` and each set's `profile`: they write `normal` and clear the clone's own profile. Fast keeps its 3 builders, 8 stories.
2. **Format 26**, a step in the shape of `migrations-25.js`, but without its catch around the settings write: a failed write fails the update, which restores the backup. `START`: light `{ builders: 1, heavy: 1, priority: "low" }`, turbo `{ builders: 3 }`.
   - Config: `normal = { ...normal, ...START[default], ...profiles[default] }`.
   - Clone: its own keys of the profile in use move to `normal`. The profile in use is its `trickster.work` or `trickster.mode`, else the old `work.default`. `night` and `away` there name no profile.
   - Only when the clone itself names Light or Turbo: `START`, then the project's old values of that profile, fill only the keys `normal` still lacks after the move, never one equal to the project's new `normal`. A second run changes nothing.
   - Then the old keys are deleted and one notice line says it, with each moved or dropped key and its value. A leftover `trickster.work` or `trickster.mode` stays: an unknown name reads as Normal.
   - Old default unknown (file already format 26) and no name in the clone: its Light and Turbo keys go and the notice names them.
   - The state step gets the old `raw.work`; today it gets only the state and the backup (`install/update.js:144`).
   - `parseConfig` already runs a config step in memory for an older file (`lib/config.js:253`).
3. **Call line:** `story/steps-plan.js:152` also asks for a card not saved `--for builder` and for Codex on.
4. **Texts:** the lines naming Light or Turbo in `rules/feature-spec.md`; the skills `orchestrate` (`SKILL.md`, `modes.md`, `notice.md`, `plan.md`), `where`, `ci-failure`, `feature-build`, `ship-a-branch`; `team-playbook.md`; the workflow map; the three area pages, `checks.md`, `ship-and-merge.md`; a change note.
   - Also: `scripts/hooks/switch-chat.js:5` (drop `light|turbo`), `scripts/lib/settings.js:33` (`work.default`), `CLAUDE.md:63`, `rules/no-shortcuts.md:52`.
## Spec values
1. `builders`, 0 to 8 (`config-work.js:50`): how many builders run. At 0 the conversation builds; above 0 it does not (the direct path of `notice.md` stays).
2. One Codex job runs beside the builders, as today. `ci-fixer` keeps its own place per story, and stories in flight stay a fixed 6.
3. Only `normal` and `night`; `night` is unchanged. Light's softer checks end.
4. No "PC busy" setting: on "I'm gaming" the conversation sets `heavy` 1 and `priority` low; on "done gaming" it sets them back. It is one text line in `modes.md`.
5. A project or clone on Light or Turbo gets its numbers in `normal` (build item 2).
## Touches
**Files and callers**: those of the build items; callers of `profileName` and `profileOf` need no change of their own.
**Gone or changed**: gone `work.default` (1); gone `work.profiles.light` (1); gone `work.profiles.turbo` (1); gone `mode: "Light"` (1)
**Old tests**: the tests-first commit `e170c503e` stays, except the rows below; the tests it rewrote or deleted are settled.
| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/lib/night-stays-normal.test.js` | update | `work turbo` becomes a profile that exists | 1 |
| `test/lib/attended-away-rules.test.js` | update | the refusal names `Normal \| Away` (line 115); `notice.md` no longer has to name `Light` (line 255) | 1 |
| `test/unit/switch-chat-words.test.js`, `test/unit/typed-setting-base.test.js` | update | `work turbo` and `work light` become `work night` or `work normal` | 1 |
| `test/unit/work-profiles.test.js` | update | after #1483: the `work.awayMerge` default goes (line 39) | 1 |
| `test/story/review-release.test.js`, `test/ship/one-hotfix-way.test.js` | keep | they set the mode `Light`; not tried whether they stay green (else `builders: 0`) | 1 |

Tests that use `work light` or `work turbo` only as a command a guard reads: not tried.
**Lanes**: those the files select (not tried). **Build items**: 4.
**In flight**: #1483 (`docs/specs/ship-simpler.md`) lands first; both change `config-work.js`, `lib/settings.js`, `modes.md`, `notice.md`, `team-playbook.md`, the workflow map.
## Alternatives and non-goals
- Taken: only the merge.
- Dropped by the owner (27-12): a PC busy switch, Codex off per clone, stories tied to builders, `work light` and `work turbo`, a builder refused for a Codex card, a hotfix exception, "free at", `ci-fixer` counted as a builder.
## Design probe
Uncovered: none known.
General form: a profile is a set of numbers; code reads the number.
Wins: one set of checks and texts.
Cost: a project on Light now pays a builder start per story and gets stops where it had warnings.
Changeability: numbers in `DEFAULTS`.
Loop: none: nothing is opened that must be closed, except "I'm gaming", which the user ends.
## Rollout
- Format 25 → 26; the config change is the project's own pull request. An older pinned copy refuses format 26 (`install/update.js`), as with every format step.
- This repository's `trickster.config.json` loses `work.profiles.light`.
- Accepted: a project moving from Light goes from 2 to 6 stories in flight. A clone set to `normal` inside a project on Light gets Light's numbers.
## Contract
- Removed: `work.default`, `work.profiles.light`, `work.profiles.turbo`, the modes Light and Turbo. A leftover `trickster.work` or `trickster.mode` naming them reads as Normal.
- `trickster work light` and `turbo` are refused as unknown profiles (`work/cli.js:37`).
## Test plan
Journey call-line (`test/story/codex-place.test.js`):
1. A card saved for Codex → `codex run`; saved `--for builder`, or Codex off → the builder line.

Journey merge-into-normal (`test/install/merge-into-normal.test.js`):
1. A project on Light, on Turbo, on Normal → the numbers of build item 2; a second run changes nothing.
2. A clone on Light with an own number keeps it; `night` stays as it is.
3. A clone that names nothing, in a project on Light with `builders: 3`, stays at 3; none of `START` lands in its own settings.
4. The clone's step runs twice with `trickster.work` still `light` → its own number stays.
5. The settings write fails → the update fails and the old settings are back.
6. `night` is on at the update, in a project on Light → the clone's own Light numbers move.

Test files: `test/story/codex-place.test.js`, `test/install/merge-into-normal.test.js`
## Critique
spec-reviewer 27-12 at 0b5d57202, 6 findings, all taken:
- 1: no own PC busy switch → Spec value 4
- 2: no Codex off per clone, stories stay 6 → Spec value 2
- 3: no shortcuts for the old names → Spec value 3
- 4: no hotfix exception when the places are full → Spec value 1
- 5: no refusal for a Codex card, no "free at", ci-fixer keeps its place → Spec value 2
- 6: faults the short version must cover (call line, old keys, readers, name tests) → Spec value 5
spec-reviewer 28-12 at 5d3334b57, 5 findings, all taken:
- 1: clone step: `START` only for a clone that itself names Light or Turbo → Spec value 5
- 2: no unset of `trickster.work` or `trickster.mode` → Spec value 3
- 3: Spec value 1 back word for word as agreed → Spec value 1
- 4: second old-test line in `attended-away-rules` (255) → Spec value 3
- 5: places missed (`switch-chat.js`, `settings.js`, `CLAUDE.md`, `no-shortcuts.md`) → Spec value 3
security-reviewer 28-12 at 63e5ad0e4, 2 findings and 2 lows, all taken:
- 1: a failed settings write was passed over → Spec value 5
- 2: a second run could overwrite an own number → Spec value 5
- lows: `night` and `away` name no profile; no copy of a value equal to the project's → Spec value 5
Owner: agreed 27-12, values 61fa7084, main ef16ab77a
## Status
28-12: checked against main at 0.2.1-dev.86. Tests first is on the branch; no product code. Next: build after #1483. Spec values are as agreed: in value 1, `config-work.js:50` is an old line number and the direct path goes later with the removal story. Not tried: no test run.
