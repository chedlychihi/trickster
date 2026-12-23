<!-- template: spec v4 -->
# Settings that nothing reads go out (#1255)

Feature: five work-profile settings that nothing reads any more disappear, here and in every project at its next update.
Targets: none (no screen change).
Threat model: a sloppy agent, never a hostile one. Bug classes: a project whose settings file is refused after an update, a setting that still counts taken out by mistake.
Goal: whoever opens the settings list finds only settings that do something.
Who: users of the settings list; projects that update. Notifications: at most two lines at the update, one for the project's file and one for this computer. Settings: five fewer.
Reuse: the format steps of `scripts/lib/migrations.js`, `cloneSettings` of `scripts/lib/main-checkout.js`.
Not included: a watch for new dead settings; any other setting; the word "triage" in Needs you and in the refused old commands.

## Use cases
- Opens `trickster settings` and wants only settings that work → Spec value 1
- Updates a project whose settings file still names one of the five → Spec value 2
- Had set one of the five on this computer only → Spec value 3
- Types one of the five by hand later → Spec value 4

## User journeys
First and daily:
- 1. The user runs `trickster settings` 2. none of the five is listed. → test: old-settings
Failure and recovery:
- 1. A project at format 22 holds all five 2. it updates 3. the file loads, the other values are the same, one line names what went. → test: old-settings
Another person or machine:
- 1. A teammate updates after the settings file was merged 2. their own clone settings lose the five too. → test: old-settings
Leaving and off:
- 1. A project that never set any of the five updates 2. nothing is said, the file gets only its new format number. → test: old-settings

## Spec values
1. **Gone from trickster:** `triage`, `planOrder`, `prepareMinutes`, `planSize` and `weeklyCap` of every work profile: defaults, allowed settings, workflow map, `docs/checks.md`. Searched 23-12: no code, skill, rule or page reads them.
2. **Format 25** takes the five keys out of `work.profiles.<name>` in a project's settings file. It says in one line which keys held a value; with none, it says nothing. Running it twice changes nothing.
3. **This computer's own settings** (`work.profiles.<name>.<key>`) lose the five in the same step; every other entry stays as it is, with its date. The step has `report: true`: one line names the keys taken out, or why the file was left as it is (locked, unreadable); with none, nothing.
4. **Typed later,** in the file or with `trickster set`, one of the five is refused like any unknown setting, with its name.
5. **This project's own file stays at 23 in this pull request:** the git hook of the installed version refuses a newer format. Right after the merge and this computer's update, a one-line pull request moves it to the new format.

## Touches
**Files and callers**: `scripts/lib/config.js` (the format number), `scripts/lib/config-work.js`, `scripts/lib/migrations.js` (259 of 260 lines: the step joins its last list line), new `scripts/lib/migrations-25.js`, `scripts/install/backup.js` (saves and restores this computer's settings; its path and cache from `scripts/lib/main-checkout.js`), `scripts/story/workflow-map-steps.js`, `docs/checks.md`, `scripts/story/archive.js` (no second archive line for unchanged texts).
**Gone or changed**: the five keys, the sentence about them in `docs/checks.md`, the format number.
**Old tests** (searched by hand):

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/lib/night-run-rules.test.js` | update | the `weeklyCap` cases go, `until` stays | A |
| `test/story/story-pipeline.test.js` | update | the `planSize` case goes | A |
| `test/unit/story-next-list.test.js` | update | its unused `planKnobs` go | A |
| `test/unit/work-profiles.test.js` | update | the five leave the expected defaults, the `weeklyCap` assert and the `triage` test go | A |
| `test/unit/ready-sets-rules.test.js` | update | the five leave the list of silent settings | A |
| `test/unit/update-own-migration.test.js` | update | this repository's file may stay at 23 while the format is 25 | A |
| `test/story/light-archive.test.js` | update | a race the story lane met: story 8 may rightly get two archive lines | A |
| `test/story/light-archive.test.js` | update | a forced-order test for the second archive line the story lane met (`scripts/story/archive.js`) | A |
| `test/unit/old-settings-out.test.js` | new | also the backup: a failed update keeps this computer's settings | A |

**Lanes**: unit, lib, story. **Build items**: 4. **Route**: risky (a settings format step).
**In flight**: setup asks (#1211) changes the reader of clone settings; this story leaves their reading alone.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The five settings go, with their step | 4 |

## Alternatives and non-goals

| Taken | Tune what exists | Another way | Drop it |
|---|---|---|---|
| A format step | accept and ignore them: today, the list shows settings that do nothing | refuse without a step: every old project breaks at its update | the list stays misleading for new users |

## Design probe
Relies on it: Yes: every project's update runs the step.
Uncovered: A new setting can go dead again without anyone noticing.
General form: A setting that nothing reads leaves with a step, never by a refusal alone.
Wins: The settings list is shorter before friends see it.
Loop: The owner's yes opens it; the step at each project's update ends it; a file that still names one is refused with its name, so the user sees it.
Cost: One small file; nothing per session.
Changeability: The five names stand in one list in the step.

## Rollout
- Projects get it at their next update. A failed update puts this computer's settings back with the rest of its backup.
- Going back: `update --rollback` only switches the version. Revert the settings file in git, then update to the older version; the keys removed from this computer's settings do not come back, and they did nothing.

## Contract
- Changed: the settings format is 25; five keys of a work profile are unknown.
- Unchanged: `until`, `cleanup`, `waitDays`, `modes.usageCap` and every other setting.

## Test plan
Journey old-settings (`test/unit/old-settings-out.test.js`):
  1. A project at format 22 with the five set in two profiles → loads at the newest format (`FORMAT`, at least 25), other values unchanged, one line names the five; a second run changes nothing; with none set, no line.
  2. Clone settings with two of the five and one other → the update prints one line with the two; they are gone, the other keeps value and date. A locked file: one line says why, the update goes on.
  3. A file at the newest format that names one of the five → refused with its name; `trickster set` too.
  4. `trickster settings` lists none of the five.
  5. This project's own settings file loads (its number is checked by `test/docs/dev-config-format.test.js`, as today).
Test files: `test/unit/old-settings-out.test.js`

## Critique
Critic: spec-reviewer 23-12 at 16f1df2f, 4 findings, all taken
- 1: this project's own file moves in its own one-line pull request after the update; the hook refuses it earlier
- 2: the clean-up of this computer's settings says what it did, or why not
- 3: `config.js` and the `triage` test were missing under Touches
- 4: the tests ask for the newest format, not for the number 25
Owner: recommended answers, unattended 23-12, values ce580d4d, main c505c6c9c

## Status
- 23-12: drafted from the owner's answers: "Remove them", then "Yes, merge when green". Critic done. Next: failing tests, build.
- 23-12: tests first: the commit "Tests first: old settings go out (failing)", `test/unit/old-settings-out.test.js`, 8 failing, 1 guard. Next: build.
