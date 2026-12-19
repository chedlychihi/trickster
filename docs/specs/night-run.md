<!-- template: spec v4 -->
# One night run: Normal pace, auto merge on, both lapse by themselves; Away stays separate (#1072)

Goal: "night" means one thing. A night run is the owner's unattended work in the Normal pace with auto merge on until the morning;
Away is a different thing (the owner is gone, strict). Feedback issue 533 (a project on dev.345, light profile): the owner asked for a
night run with auto merge, the session ran `trickster work night`, which turns Away on; `trickster merge` then refused "Away merges only
with the autoMerge switch on", the owner's typed "auto merge on" was refused "Away never loosens a switch: only you do", and nothing
merged all night. Owner 19-12, 04:00: "a night run is not Away; auto merge is part of the night run"; first a refinement of the modes
and their expected behaviours, so the core of this spec is the table below.

## Root cause
Two meanings of "night". (1) `trickster work night` sets the profile `night` and starts Away until `modes.morning`
(`scripts/work/cli.js:60`; `workflow-mode.js` "night is away", and an old `trickster.mode night` is read as profile night plus Away).
(2) The chat phrase "night run until <time>" sets the owner switch `nightRun` (`scripts/lib/switches.js`, `scripts/hooks/switch-chat.js`):
the pace stays Normal, risky PRs may merge until the time, and it lapses by itself. A night started by (1) cannot reach (2)'s merges:
Away holds a switch change (`awayHold(..., "switch")`, `workflow-mode.js` WHAT.switch) and a merge needs `autoMerge` on first.

## Behaviour
Today and proposed for every mode and switch. "Conflict" marks where two rows disagree today.

| Part | Who merges | Risky PR | Loosen a switch | Starts | Ends | Owner types |
|---|---|---|---|---|---|---|
| Light, Normal, Turbo (profiles) | the owner; the session with `merge <pr> --auto` only when autoMerge is on | waits | owner's chat phrase works | `work <profile>` | never; the owner changes it | `work normal` |
| Away (today) | only with `work.awayMerge` (any, train, none), autoMerge on, an approved fact, no config or `.github` change, main conversation | **cannot**: `away-merge.js` allows it but `auto-merge.js` needs nightRun, which Away blocks (conflict 2) | **refused** (conflict 2) | `work --away <h\|HH:MM\|open>`; `work night` | at its time, 24 h cap, or "back" / "stop away" / "normal mode" | "away until 12" |
| Away (proposed) | unchanged | unchanged (waits) | the owner's typed phrase passes (question 3); agents never | unchanged, not by `work night` | unchanged | unchanged |
| profile `night` (today) | none by itself | waits | n/a | `work night`, which also starts Away (conflict 1) | with its Away | "night" |
| profile `night` (proposed) | is the night run's pace | merges | owner's phrase | `work night [HH:MM]` or the phrase "night run until HH:MM" | at its time | "night run until 12:00" |
| `nightRun` switch (today) | adds risky PRs to `--auto` | merges, until the time | the owner's phrase only; blocked inside Away | "night run until HH:MM" (chat), `switch nightRun HH:MM` | lapses at HH:MM; "night run off" | the phrase |
| `nightRun` (proposed) | one record of the night run, profile and autoMerge included | merges | same | one start (value 1) | lapses and ends the whole run | the phrase |
| `autoMerge` switch (today) | on: `--auto` merges green approved PRs | waits | owner types "auto merge on" (blocked inside Away) | typed | only "auto merge off" (never lapses) | the phrase |
| `autoMerge` (proposed) | set by the night run for its time | merges only in a night run | same | typed, or by the night run | the night run's end puts it back where it was | the phrase |
| `work.awayMerge` (config) | Away only | n/a | n/a | base config | n/a | n/a |

Conflicts today, each fixed by a spec value:
1. `night` is three things: a profile, Away's start, and the chat phrase's name (`modes.md`: "night is not a mode: a way into Away"). -> 1
2. Away blocks the owner's typed switch phrases, but a merge needs a switch the owner could not set. -> 3
3. Two end times: `work night` ends at `modes.morning` (08:00); the phrase takes the owner's time (12:00 for this owner). -> 2
4. `profile night` knobs (`refinement: never`, `builderCheck: related`) apply only inside Away; a phrase-started night run keeps Normal's. -> 1
5. `guided-collab.js` and `README.md` still say "never merge while Away" and "night is a way into Away". -> 5
6. `autoMerge` never lapses; a night run is meant to. -> 2

## Use cases
- The owner types "night run until 12:00" before bed: Normal pace, auto merge on, risky PRs merge; at 12:00 all of it is off. -> Spec value 1
- The session runs `trickster work night` from chat: the pace is the night profile, nothing loosens, and the output names the phrase to type. -> Spec value 4
- The owner types the phrase in a plain terminal: `trickster work night` starts the whole run. -> Spec value 4
- The owner leaves the machine and says "away until 12" on top of a night run: Away's limits stack on the night run. -> Spec value 3
- A PR changes `trickster.config.json` or `.github/**` in a night run: it still waits for the owner. -> Spec value 6
- The owner wakes at 07:00, types "night run off": the pace goes back, auto merge goes back to what it was. -> Spec value 2

## User journeys
First and daily: "night run until 12:00"; builders work the plan in order; green approved PRs merge with `--auto`; at the end the night report (`story status`).
Failure and recovery: the merge of a PR fails or a check is red: the run goes on with the next story; the night report lists it.
Another person or machine: the switches and the profile are per clone; another clone's night run is its own.
Leaving and off: lapses at its time (a past or unreadable time reads as off, as `nightRun` does today); "night run off" ends it at once; a restart of the session keeps it.

## Spec values
Proposed, for the owner's Q&A; none is agreed.
1. **One night run.** "night run until <time>" and `trickster work night` are the same start. It sets, in one change: the work profile `night` (Normal pace, `work.profiles.night` knobs), `nightRun` until the time, and `autoMerge` on. Away is not touched.
2. **It lapses by itself.** One end time: the typed one, else the profile knob `work.profiles.night.until` (default `12:00`, a profile knob, never a code literal). At the end the profile returns to `work.default`, `nightRun` is off, `autoMerge` returns to the value it had before. "night run off" does the same at once. A manual "auto merge off" during the run ends only the merging.
3. **Away stays separate and strict.** Away is the owner away: `work --away`, "away", "brb"; `work night` never starts it. Inside Away the owner's own typed switch phrases pass (they come from the owner's message, an agent cannot send one); an agent never sets a switch; approve a lane and dashboard restart stay held.
4. **Who starts it.** The owner's chat phrase (the hook runs on the owner's message) or the owner's own terminal. `trickster work night` run by the session from chat sets the profile only and prints `type "night run until 12:00" to start the merges`; it never sets a switch (switches are owner-only).
5. **Words.** `modes.md`, README, `guided-collab.js`, the workflow map and this repo's playbook say: night run = Normal + auto merge until the morning; Away = owner away; "night is a way into Away" is removed.
6. **What a night run does not loosen.** The secret scan, protected branches, `--no-verify`, tests-first, the approved-fact requirement and the refusal of a PR that changes `trickster.config.json` or `.github/**` stay. Risky PRs (the existing risky-path list) merge.
7. **Old state.** A clone with `trickster.mode night`, or `trickster.work night` plus Away from the old `work night`, keeps that Away until it ends by itself; it is then read as the profile `night` without Away. `currentMode` stops turning an old night into Away.
8. **The night report is unchanged:** `trickster story status` and `status.md` at the end; no other report file.

## Open questions for the owner (Q&A)
1. Is `night` still a profile with its own knobs (`builderCheck: related`, `refinement: never`, 8 stories), or only a name for Normal plus the switches? (Recommended: keep the profile; the owner asked for a refinement of the modes, and a night run asks no refinement questions.)
2. End time: the profile knob `until` default 12:00 (the owner's), or `modes.morning` 08:00? (Recommended: 12:00 knob; `work night 07:00` overrides.)
3. Does the owner's typed "auto merge on" pass inside Away? (Recommended: yes; otherwise an Away night can never merge.) Does the night run keep Away's limits on lane approval and dashboard restart? (Recommended: yes, both stay held.)
4. Does `work night` in the main conversation set the switches (the owner said "night run" in chat), or only print the phrase? (Recommended: print; the owner's typed phrase is the only proof.)
5. Does `work.awayMerge: none` or `train` also limit a night run? (Recommended: no; it limits Away only. A project that wants no unattended merges leaves autoMerge off.)
6. May the night run also set a risky PR merge when Away is on top of it? (Recommended: no, Away's waits win.)

## Touches
Code: `scripts/work/cli.js`, `scripts/lib/workflow-mode.js` (`endAway`, `currentMode`, `awayEnd`, `WHAT`, `awayHold`), `scripts/lib/switches.js` (`nightRun`, `nightOn`, the `autoMerge` end), `scripts/hooks/switch-chat.js` (phrase, one start), `scripts/ship/auto-merge.js`, `scripts/ship/away-merge.js`, `scripts/lib/config-work.js` (`until`), `scripts/story/workflow-map-kinds.js`, `scripts/hooks/guided-collab.js`.
Texts: `skills/orchestrate/modes.md`, `skills/orchestrate/batch.md`, `README.md`, `docs/specs/one-away-mode.md` and `docs/specs/attended-away.md` (a note: night is no way into Away), `docs/specs/auto-merge-setting.md`, `docs/specs/switches-from-chat.md`.
Tests that change by owner decision (named, never silent): `test/one-away-mode.test.js`, `test/attended-away.test.js`, `test/switch-part-d-away.test.js`, `test/work-router.test.js`, `test/merge/away-merge.test.js`, `test/local-gate-switch-registry.test.js`.
Reuse before building: `trickster map uses nightOn`, `trickster map uses currentMode`.

## Alternatives and non-goals
A third mode "Night": no, a mode is a pace, away a switch (`one-away-mode.md`). Keep `work night` as Away and add a second command: no, two words for one thing is the bug. Let `work night` set the switches from the main conversation: no, that is an agent loosening a switch. A config key for the end time: no, a profile knob. Not in scope: the Away rules themselves, `awayMerge`, the merge gates.
Threat model: a sloppy agent, not an attacker (`trust-model.md`); the owner's chat message is the proof.

## Design probe
Uncovered: Away on top of a night run (value 3); the owner types the phrase at 23:59 for 00:00 (the existing next-HH:MM rule); a clone with a half-written state (a locked config).
General form: one record per unattended run says what it loosened and when it ends; every loosened thing lapses with it.
Wins: the owner's phrase and the command mean one thing; a night merges.
Cost: `night` as a profile name stays, so the word is used for a pace and a run.
Changeability: the end time is a profile knob; the start is one function.

## Rollout
One part, 4 build items: (1) the one start and the lapse, (2) `work night` without Away and the old-state read, (3) Away accepts the owner's typed phrase, (4) words. The knob `until` has a default, so no config migration; check `migrations.js` rule for a new key before building.

## Contract
`trickster work night [HH:MM]`; chat phrase "night run until HH:MM" / "night run off"; profile knob `work.profiles.night.until`; the printed line of `work` (`night run: until 12:00`).

## Test plan
Journeys: phrase starts profile, nightRun and autoMerge; a green risky PR merges in it; the lapse restores all three; `work night` from chat sets the profile only and prints the phrase; in a plain terminal it starts the run. Away and a night run together: typed phrase passes, an agent's set is refused, approve and restart held. Old state: the old night's Away runs out, then profile `night`. Rule tests: a config or `.github` PR waits in a night run; autoMerge returns to its earlier value (on or off); `night run off` mid-run; a past or unreadable time reads as off.

## Critique
Not yet run (critic before the Q&A, rule feature-spec).

## Status
Draft 19-12, spec only (story #1072): the table and open questions are for the owner's Q&A. No code or tests.
