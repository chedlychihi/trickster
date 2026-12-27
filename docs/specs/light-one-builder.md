<!-- template: spec v4 -->
# Light and Turbo merge into Normal: builders, Codex and PC busy are its settings (#1078)

Feature: one way of working, Normal, with three settings: how many builders, Codex on or off, PC busy on or off
Goal: the user decides how much is built side by side, and nobody has to learn what a mode name means.
Concepts: problem hard-coded special case; code configuration default, single source of truth
What it is: Light and Turbo become numbers of Normal. The `night` profile, a night run and Away stay as they are.
Why: Light and Turbo are Normal with other numbers, yet each has its own checks, texts and rules, and in Light the main conversation builds itself.
How it works for you: you say how many builders run. With Codex on, one more story is built beside them. With PC busy on, trickster leaves the computer to you.
What changes: Light and Turbo go as modes; the checks are the same at every number of builders.
Who: every user of trickster; the conversation that starts agents and Codex jobs.
Flow:
  1. The user sets a number (`trickster set work.builders 1`) → that many builders run; a card saved for Codex goes to Codex.
  2. A builder start past the number is refused with who holds the place (Refusals, data file).
  3. The user says they are gaming and work goes on → PC busy on, until they say it is over.
Who can do what: only the user changes the settings; the conversation starts agents and Codex jobs; agents may only read them.
Created / changed: the setting `pcBusy`; `codex.enabled` can be turned off for one clone; config format 26; the fact `codex-refused`.
Ends / cleanup: a place frees when its agent or job ends. `work.default` and the profiles `light` and `turbo` leave the config and the clone's settings.
Settings: `builders` and `stories` of the profile; `pcBusy` and `codex.enabled`, each one value per clone.
Notifications: the update says once what moved and what was dropped.
Reuse: extends `config-work.js:DEFAULTS`, `workflow-mode.js:profileOf`, `agent-slots.js:take`, `codex/jobs.js:run`, `planner.js:idleLines`, `steps-plan.js:textOf`, `checks/hotfix.js:hotfixOf`, the `migrations-25.js` step form
Not included: any change to the `night` profile's numbers or to Away; more than one Codex job; PC busy that notices a game by itself; a place for test-writers, reviewers or pr-shipper.
Open questions: none (what the writer decided, for the owner to confirm: Status).

## Use cases
- A user wants one builder and a free chat → Spec value 1
- A user with a strong PC wants three builders → Spec value 1
- A user with Codex wants one more story built → Spec value 2
- A user plays a game while the work goes on → Spec value 3
- A user wants no Codex on their own PC → Spec value 4
- A user types the old names out of habit → Spec value 6
- A project or clone on Light or Turbo updates → Spec value 7
- A user needs an urgent hotfix while the places are full → Spec value 11

## User journeys
First and daily:
- 1. The user sets 1 builder 2. one builder starts 3. Codex takes a second story whose card is saved for it 4. trickster ships the builder's head. → test: one-builder
- 1. With 2 builders both run 2. a third card goes to Codex if saved for it, else waits. → test: codex-place
- 1. The user says they are gaming 2. one heavy job runs, at low priority 3. they say it is over 4. the old limits are back. → test: pc-busy
Failure and recovery:
- 1. A start past the places is refused and says why 2. a builder ends 3. the start passes. → test: codex-place
- 1. A builder dies silently 2. the refusal says the last sign and when the place frees 3. it frees. → test: one-builder
- 1. A Codex start fails 2. a builder may take the story. → test: codex-place
Another person or machine:
- 1. A project on Light updates 2. it is on Normal with 1 builder and PC busy 3. the update says so. → test: merge-into-normal
- 1. A clone with 0 builders updates 2. its main conversation still builds. → test: own-number
Leaving and off:
- 1. Codex is off 2. no Codex job starts, no extra builder, and a card saved for Codex goes to a builder. → test: codex-place
- 1. The user removes their own number 2. the project's number is back. → test: one-builder

## Spec values
**What the user sets**
1. `builders`: how many builders run. Offered: 0 to 3; Normal ships 2. The setting still takes up to 8, and a saved number is kept. 0 means the main conversation builds.
2. Codex adds one place beside the builders when it is on. Owner, 26-12: "B because for builders they have the setting number!".
3. `pcBusy` (new, off by default): one heavy job at a time in this session, and low priority where priority is read today (Codex jobs).
    - While on it wins over `heavy` and `priority`. A job already waiting keeps the limit it began with.
    - It is one setting per clone, not per profile. The `night` profile ignores it.
    - "I'm gaming, keep working" turns it on; the user's word that it is over turns it off.
4. `codex.enabled` stays the project's setting. A clone may only turn it off (`trickster set codex.enabled false`, `--unset` to go back). Turning it on where the project says off is refused: code would go to an outside service. `trickster codex collect` works for a job that exists, Codex on or off.
5. `stories` in flight: a saved `stories`, else the project's `stories.caps.inFlight`, else 2 × builders + 2 (0→2, 1→4, 2→6, 3→8), at most 20. The `night` profile keeps its 8.

**One way of working**
6. Owner, 27-12: "its rather merge light and turbo into normal" and "keep night as it is". The profiles are `normal` and `night`. `trickster work light` and `turbo` stay as shortcuts: they set 1 and 3 builders of `normal`, nothing else, and say the old number; during `night` they add "counts by day". `trickster work normal` changes no number and leaves Away as it is, as today.
7. An update moves a project or clone from Light to Normal with 1 builder and PC busy, and from Turbo to 3 builders. Saved numbers win; PC busy is set only where neither `heavy` nor `priority` was saved. No clone's numbers change unsaid: what would differ is saved in the clone, what is dropped is named (data file, Migration).
8. Light's two softer checks end: the After picture is asked, and a gap in a spec stops the start instead of warning.

**Who builds**
9. The conversation does not build where `builders` is above 0. The direct path (docs, rules, skill text, `notice.md`) stays. Exception: value 11.
10. A changed number counts from the next start, in a night run too, as today.
11. Hotfix: only while the builder places are full, the conversation may build what `hotfixOf` accepts, and runs `trickster ship` itself. It is a rule in `modes.md`; ship refuses nothing. Ship records `built` for such a head, so the reviewer is still called.
12. "Fits Codex" means only: the card was saved `--for codex`.
    - A builder start for such a card is refused while Codex can take it; any card's is refused while its story's own Codex job runs or waits for collect.
    - It holds for the first build only: a story with a `built` fact, or a builder start newer than the card's save, goes to a builder.
    - A red Codex job or a recorded refused start frees the story. Recorded: a never-kind, `codex` missing, an incomplete card, a failed clone; no other refusal.
    - Other cards pass, with the note `Codex could take this`.
13. `ci-fixer` counts as a builder, but the places never refuse it: a red main or pull request must not wait.
14. A refusal says the holder's last sign and when the place frees, by the earliest that applies: a start that never ran 5 minutes, one stopped without a report `quietMinutes`, else 30. The idle line and the start use the same count; in Away the idle line still names one story at most, as today.

Counting, refusal lines, migration and every place that changes: [light-one-builder-data.md](light-one-builder-data.md).

## Parts
One branch and one merge. Each build item is its own commit with its tests green.

| Part | One concern | Build items |
|---|---|---|
| 1 | Builders and the Codex place | 3 |
| 2 | Light and Turbo merge into Normal | 4 |

Build items:
- Part 1: a. the count: `ci-fixer`, free times, refusal and idle line; b. `codex-refused` and who takes a card; c. `built` for a hotfix.
- Part 2: a. `pcBusy`, `stories` from builders, Codex off for a clone; b. two profiles, shortcuts, one set of checks; c. format 26; d. texts.

Part 1 works without part 2. Part 2 needs part 1: without the count, Light's old rule has no replacement.

## Touches
**Files and callers**: data file, Per place and Files and callers.
**Gone or changed**: gone: `work.default`, `work.profiles.light`, `work.profiles.turbo` (with them the modes Light and Turbo), `mode: "Light"` (the heavy slot's argument); changed: `<n> builders run` (Refusals).
**Old tests**: data file. About 70 test files name Light or Turbo; the test-writer lists each one before the build.
**Lanes**: those the files select (not tried). **Build items**: 7.
**In flight**:
- #1427 (PR 743) merges first: it changes `plan.md`, `notice.md`, `ship-a-branch`. This story takes main in.
- #1415: shares `modes.md`, `config-work.js`, `orchestrate.js`. Its wording for Light's "next specs" is reread once this spec is agreed.

## Alternatives and non-goals
| Option | Verdict |
|---|---|
| Normal with settings; Light and Turbo as shortcuts | taken |
| Keep Light, with 1 builder (this spec before 27-12) | dropped by the owner: it is Normal with 1 builder |
| Drop the `night` profile too | rejected by the owner |
| PC busy as two settings (`heavy`, `priority`) | rejected: one answer to one question |
| "Codex, else one more builder" | rejected by the owner |

## Design probe
Uncovered: PC busy does not lower the priority of a builder's own tests: follow-up of this story.
General form: no code asks for a mode's name to pick a number or a check; it reads the setting.
Wins: one set of checks and texts.
Cost: a project on Light now pays a builder start for each story and gets stops where it had warnings. `builders 0` undoes the first, `specReady warn` and `specCases warn` the second.
Changeability: numbers in `DEFAULTS`; each rule in one function.
Loop: a start takes a place; the agent's stop or the job's end frees it; a silent one frees by value 14. PC busy is ended by the user; the session start names it while it is on, so it is not forgotten.

## Rollout
- Config format 25 → 26. The config change is the project's own pull request, as with every format step; until it merges the old config is read as the new one in memory.
- A friend on Light: 1 builder, chat free, PC busy on, stricter checks. On Turbo: 3 builders. On Normal: nothing moves, except stories in flight where builders is not 2 and no cap is saved (1 builder: 6 to 4; 4: 6 to 10).
- This repository: the clone's 4 builders and the project's 8 stories stay. Its saved Light settings and the project's `light.codexNever` are dropped and named.
- Old run records that say Light or Turbo stay readable.

## Contract
| What | Change |
|---|---|
| `work.profiles.light`, `.turbo`, `work.default` | removed (format 26) |
| `pcBusy` | new, config and clone: true or false |
| `work.profiles.normal.stories` | default: the project's cap, else from `builders` |
| `trickster set codex.enabled` | new for a clone: `false` or `--unset` |
| `trickster work light`, `turbo` | set `builders`; no longer a mode |
| Fact `codex-refused` | new; never shown as `check red` |

## Test plan
Journey one-builder (`test/story/agents-per-profile.test.js`):
1. 1 builder: the first start passes, a second is refused, a Codex job starts; `--unset` brings the project's number back.
2. The builder gives no sign → the refusal and the idle line count it, with when it frees; after 30 minutes the start passes.
Journey codex-place (`test/story/codex-place.test.js`):
1. A builder for a card saved `--for codex` → refused with the command; another card → passes with the note.
2. A red job, or each recorded refusal → a builder passes, no `check red`; a new card save → Codex again. Another refusal records nothing.
3. A ci-fixer beside full builders → passes, and counts: the next builder is refused.
4. Codex off, for the project or the clone, or another story's job running → a card saved for Codex goes to a builder; builders full → refused.
5. Hook, `can-start`, call line and idle line name the same taker for each card.
6. Idle lines equal the free places; in Away, one. A never-run start frees at 5 minutes, a stopped one at `quietMinutes`.
7. This story's job running, then done and not collected → a builder is refused with the line for each.
8. A fix round, or a story with a `built` fact → a builder, also with Codex free.
9. A crashed job, or one older than its timeout plus 10 minutes → Codex counts as free; the story's builder passes.
10. An `either` card, builders full, Codex free → the line says `trickster codex run <id>`.
11. A finished job, then Codex off → collect still works.
Journey own-number (`test/story/story-facts-by-check.test.js`):
1. 0 builders → a builder is refused; the check records `tests-written` and `built`.
Journey pc-busy (`test/lib/pc-busy.test.js`, new):
1. On → the second heavy job of this session waits, and a Codex job runs at low priority, with `heavy` 5 saved. Off, or in the `night` profile → both as before.
2. On → the session start names it.
Journey merge-into-normal (`test/install/merge-into-normal.test.js`, new):
1. A project on Light, on Turbo, on Normal → the numbers of value 7; a second update changes nothing.
2. Saved numbers of the profile in use win; those of another are dropped and named.
3. A clone on another profile than its project (each pair, `night` too) → the same daytime numbers before and after, except what value 7 names.
4. A settings file that cannot be read → the update ends normally and says so. An update stopped halfway and run again → the result of one run.
5. `night` settings and a running night run → unchanged.
6. `trickster work light` → 1 builder and the old number is said, during `night` too, whose numbers stay; `trickster work normal` → no number changes.
Journey hotfix-full (`test/ship/hotfix.test.js`):
1. Places full, a branch `hotfixOf` accepts → the ship goes through and records `built`; a branch it rejects → no `built`.
Rules (unit tests): `stories` for 0 to 8 builders, with a saved number, with a project cap; the clone cannot turn Codex on; an After picture and a spec gap stop at 1 builder as at 2; the `night` defaults unchanged.

## Critique
Read 27-12 at 3636bde61: 10 findings, all taken. Values 3 to 7, 10 and 14 changed; one migration rule replaced a table of cases. Not read again since. Earlier findings: git, e7170a0df.

- 1: Codex turned off with a finished job locks the story out → Spec value 4
- 2: a clone's numbers change silently when its profile is not the project's → Spec value 7
- 3: the state step lacks the old config and is not safe to retry → Spec value 7
- 4: `trickster work normal` does not end Away today; shortcuts during `night` → Spec value 6
- 5: which profile PC busy belongs to → Spec value 3
- 6: stories from builders does nothing under a project's own cap → Spec value 5
- 7: drop the heavy slot's mode test instead of passing a new limit → Spec value 3
- 8: the spec does change Away and night runs → Spec value 10
- 9: a saved `heavy` or `priority` is lost against PC busy → Spec value 7
- 10: tests already on the branch contradict this version → Spec value 7 (and others): data file, Test plan
Owner: agreed 27-12, values 4e32e588, main 8134af436

## Status
- 26-12: the owner agreed to the version before this one (1 builder in Light). That yes no longer counts: the values changed.
- 27-12: rewritten from the owner's words: both parts, no build yet, night as it is, Light and Turbo merge into Normal. Nothing was run: not tried.
- 27-12: tests first: 4b4b4bab1 (part 1) and the commit that adds this line (part 2).

Decided by the writer, for the owner to confirm:

| Point | Decision |
|---|---|
| Light's softer checks | end (value 8) |
| `trickster work light` and `turbo` | stay as shortcuts for 1 and 3 builders (value 6) |
| Projects on Light | PC busy on, because Light meant one heavy job at low priority (value 7) |
| PC busy during the `night` profile | ignored, so night stays as it is (value 3) |
| Codex off | per clone; on only by the project (value 4) |
