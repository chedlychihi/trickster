<!-- template: spec v4 -->
# Light and Turbo become numbers of Normal (#1078)
Feature: one way of working, Normal; how many builders run is its setting
Goal: the user decides how much is built side by side, and nobody has to learn what a mode name means.
Concepts: problem hard-coded special case; code configuration default, single source of truth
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
Reuse: `migrations-25.js:STEP` (step form), `config-work.js:DEFAULTS`, `workflow-mode.js:profileName`, `steps-plan.js:textOf`
Not included: any other value, guard, message or setting.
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

1. **One rule:** `normal` and `night` are only sets of numbers; no code asks for a profile's name to choose a number or a check.
   - `NAMES` is `normal`, `night`; `MODES` is Normal, Away. `work.default` goes and each reader takes `normal`: `agent-slots.js:63`, `config-work.js:153,162,166`, `workflow-mode.js:17,76,84,151,159`, `one-list.js:199`, `codex/kinds.js:8`, `needs-you.js:63`, `settings/ready.js:117-184`.
   - `built-gate.js:50` loses its name test; `tool-facts.js:9` asks `builders === 0`. The heavy slot loses its `mode` argument (`heavy-slot.js:95`), and so do its callers.
2. **Format 26**, like `migrations-25.js`, one function for config and clone: `normal = { ...normal, ...START[name], ...own settings of name }`.
   - `name` is the profile in use. `START`: light `{ builders: 1, heavy: 1, priority: "low" }`, turbo `{ builders: 3 }`.
   - Then the old keys are deleted, an old `trickster.work` or `trickster.mode` naming Light or Turbo is unset, and one notice line says it.
   - The state step needs the old `work.default`; today it gets only the state and the backup (`update.js:144`).
   - `parseConfig` runs the config step in memory (`config.js:253`), else `config-check.js:39` refuses the whole config.
3. **Call line and sets:** `steps-plan.js:153` names `codex run` only when `card.for` is not `builder` and Codex is on. The sets in `ready-table.js` and `ready-list.js` write to `normal` (Fast: 3 builders).
4. **Texts:** `modes.md`, the other lines naming Light or Turbo, the workflow map, a change note.
## Spec values
1. `builders`, 0 to 8 (`config-work.js:50`): how many builders run. At 0 the conversation builds; above 0 it does not (the direct path of `notice.md` stays).
2. One Codex job runs beside the builders, as today. `ci-fixer` keeps its own place per story, and stories in flight stay a fixed 6.
3. Only `normal` and `night`; `night` is unchanged. Light's softer checks end.
4. No "PC busy" setting: on "I'm gaming" the conversation sets `heavy` 1 and `priority` low; on "done gaming" it sets them back. It is one text line in `modes.md`.
5. A project or clone on Light or Turbo gets its numbers in `normal` (build item 2).
## Touches
**Files and callers**: those of the build items; callers of `profileName` and `profileOf` need no change of their own.
**Gone or changed**: gone `work.default` (1); gone `work.profiles.light` (1); gone `work.profiles.turbo` (1); gone `mode: "Light"` (1), the heavy slot's argument
**Old tests**: on this branch.
| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/lib/pc-busy.test.js`, `test/unit/normal-settings.test.js`, `test/story/one-builder.test.js` | drop | removed extras | 1 |
| `test/ship/hotfix.test.js` | update | the `hotfix-full` cases go (#1467 deletes the file) | 1 |
| `test/story/codex-place.test.js` | update | one call-line test is left | 1 |
| `test/install/merge-into-normal.test.js` | update | about 60 lines: the cases of the Test plan | 1 |
| `test/unit/agents-per-profile.test.js`, `test/story/agents-per-profile.test.js`, `test/story/story-list-safety-rules.test.js`, `test/unit/workflow-self-fixes.test.js`, `test/story/start-list.test.js` | update | single cases and pinned lines of the removed extras go | 1 |
| `test/lib/heavy-slot.test.js`, `test/lib/heavy-slot-sharing.test.js`, `test/ship/heavy-slots-config.test.js`, `test/ship/ship-gates.test.js` | update | `pcBusy: true` becomes `heavy: 1`; the `pcBusy` checks go | 1 |
| `test/unit/work-profiles.test.js` | update | no `work.default`; `pcBusy: true` becomes `heavy: 1`, the `pcBusy` checks go | 1 |
| `test/lib/phase2-config.test.js` | update | the `work.default` refusal and default go | 1 |
| `test/lib/session-settings-rules.test.js` | update | `normal` in place of `work.default` | 1 |
| `test/unit/typed-setting-chat.test.js` | update | `normal` in place of `work.profiles.light` | 1 |

**Lanes**: those the files select (not tried). **Build items**: 4.
**In flight**: #1467 deletes `test/ship/hotfix.test.js` (from the job card, not tried).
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
- Format 25 → 26; the config change is the project's own pull request. An older pinned copy refuses format 26 (`update.js:62`), as with every format step.
- Accepted: a project moving from Light goes from 2 to 6 stories in flight. A clone set to `normal` inside a project on Light gets Light's numbers.
## Contract
- Removed: `work.default`, `work.profiles.light`, `work.profiles.turbo`, the modes Light and Turbo.
- `trickster work light` and `turbo` are refused as unknown words (`work/cli.js:39`).
## Test plan
Journey call-line (`test/story/codex-place.test.js`):
1. A card saved for Codex → `codex run`; saved `--for builder`, or Codex off → the builder line.

Journey merge-into-normal (`test/install/merge-into-normal.test.js`):
1. A project on Light, on Turbo, on Normal → the numbers of build item 2; a second run changes nothing.
2. A clone on Light with an own number keeps it; `night` stays as it is.

Test files: `test/story/codex-place.test.js`, `test/install/merge-into-normal.test.js`
## Critique
spec-reviewer 27-12 at 0b5d57202, 6 findings, all taken:
- 1: no own PC busy switch → Spec value 4
- 2: no Codex off per clone, stories stay 6 → Spec value 2
- 3: no shortcuts for the old names → Spec value 3
- 4: no hotfix exception when the places are full → Spec value 1
- 5: no refusal for a Codex card, no "free at", ci-fixer keeps its place → Spec value 2
- 6: faults the short version must cover (call line, old keys, readers, name tests) → Spec value 5
Owner: agreed 27-12, values 61fa7084, main ef16ab77a
## Status
27-12: cut to one part, agreed by the owner (story log). No product code; the branch's tests still hold the removed extras.
