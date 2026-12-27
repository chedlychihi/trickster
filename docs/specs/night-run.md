<!-- template: spec v4 -->
# A night is Away with a longer timer and a cap; auto merge is asked at the start and lapses with it (#1072)

> Superseded for the night run by [night-run-stays-normal-not-away.md](night-run-stays-normal-not-away.md) (#934): a night run is
> not Away; it is the `nightRun` switch on the clone's own profile.

> Note (#1417, [typed-setting-at-night.md](typed-setting-at-night.md)): in Away and a night run a typed setting, profile or switch that
> loosens no safety check applies; a looser one waits.

> Usage rule (#1417, [typed-setting-at-night.md, Part B](typed-setting-at-night.md#part-b-one-usage-limit)): `modes.usageCap` is the one limit, day and night; the phrase's `cap <50-100|off>` sets it for the clone and it stays after the run.
> Old stored caps are ignored without migration; the hand-off line is `paused: weekly stop N% reached`, and the day estimate never stops work.

Goal: "night" means one thing and a night merges. A night is a kind of Away (same holds) with a longer timer (until 12:00) and a weekly
usage cap. Starting Away or night asks one question, "auto merge on?"; the answer lapses when that Away or night ends; the owner's typed
"auto merge on|off" and "night run until <time>" work during Away. Feedback issue 533 (a project on dev.345, light profile): the owner
asked for a night run with auto merge, the session ran `trickster work night` (Away), `trickster merge` refused "Away merges only with the
autoMerge switch on", the owner's typed "auto merge on" was refused "Away never loosens a switch: only you do", and nothing merged all
night. Owner 19-12 04:00: "auto merge is part of the night run"; Q&A 04:15 fixed the design below.

## Root cause
`work night` starts Away (`scripts/work/cli.js:60`) and Away holds every switch change (`awayHold(..., "switch")`, `workflow-mode.js`
WHAT.switch, called by `scripts/hooks/switch-chat.js:22`), yet an Away merge needs `autoMerge` on (`away-merge.js:23`). The owner cannot
turn on what the run needs. A second "night" exists (the chat phrase, the `nightRun` switch, Normal pace) and nothing joins the two.

## Behaviour
Modes today and now (the conflicts marked C1-C6). "Risky" = a PR on the risky-path list; a PR that changes `trickster.config.json` or
`.github/**` always waits for the owner.

| Part | Who merges | Risky PR | Loosen a switch | Starts | Ends | Owner types |
|---|---|---|---|---|---|---|
| Light, Normal, Turbo | owner; session with `merge <pr> --auto` only if autoMerge on | waits | owner's phrase works | `work <profile>` | never | `work normal` |
| Away, today | `work.awayMerge`, autoMerge on, approved fact, main conversation | waits: `auto-merge.js:20` needs `nightOn`, and `nightRun` cannot be set in Away (C2) | refused, all rows (C2) | `work --away <h\|HH:MM\|open>` | its time, 24 h cap, "back" / "stop away" / "normal mode" | "away until 12" |
| Away, now | same | waits | only `autoMerge` and `nightRun` pass (value 3); every other row held | same, plus the auto merge question | same; the answer lapses with it | same |
| night, today | none (it is Away) | waits (C2) | refused (C2) | `work night`, ends at `modes.morning` 08:00 (C3) | its Away; the profile `night` knobs apply only here | "night" |
| night, now | as Away; `work.awayMerge` respected (`none`: `--auto` waits; `train`: train only) | **merges, main conversation only** | as Away now | the owner's phrase or Allow tap only (value 4), until the typed time else knob `until` 12:00 | its time, the cap, "back"; the answer lapses with it | "night run until 12:00" |
| `nightRun` switch, today | adds risky PRs to `--auto` | merges | owner's phrase, blocked in Away (C2) | phrase / `switch nightRun HH:MM` | lapses at the time | the phrase |
| `nightRun`, now | the same row, set by a night start or typed in Away | merges, main conversation only | exempt from the Away hold | as today, or by the night start | lapses; ended with its night | the phrase |
| `autoMerge`, today | on: `--auto` merges green approved PRs | waits | owner's phrase, blocked in Away (C2) | typed | never lapses (C6) | the phrase |
| `autoMerge`, now | same | waits unless a night | exempt from the Away hold | typed, or the start answer | a typed one stays; a start answer lapses with that Away or night | the phrase |
| `work.awayMerge` | Away and night | n/a | n/a | base config | n/a | n/a |

Conflicts today: C1 `night` is a profile, Away's start and the phrase's name; C2 Away blocks the switches a merge needs; C3 two end times
(08:00 vs the typed one); C4 `refinement: never` and `builderCheck: related` apply only where `work night` ran; C5 `guided-collab.js`
and `README.md` say "never merge while Away"; C6 `autoMerge` never lapses.

## Use cases
- The owner types "night run until 12:00": night starts as Away with profile `night`, the question "auto merge on?" is asked, yes sets it; green approved PRs merge, risky ones too, from the main conversation; at 12:00 Away, the night and that auto merge end. -> Spec value 1
- The owner says "away until 12" and answers no: nothing merges; later types "auto merge on" mid-Away: it passes and stays until the owner types off. -> Spec value 3
- A subagent runs `trickster work night` or `trickster switch autoMerge on`: refused. -> Spec value 4
- A project set `work.awayMerge: none`: a night's `--auto` waits. -> Spec value 6
- Weekly usage passes the night's cap: no new job starts, running ones finish, the report says "paused at <n>% weekly usage". -> Spec value 1
- The owner types "back" at 07:00: Away ends and the start-answer auto merge with it. -> Spec value 2

## User journeys
First and daily: phrase, question, answer; the plan works in order; merges as `work.awayMerge` allows; the night report is `story status`.
Failure and recovery: a red PR is skipped and reported; a restart mid-run keeps everything (git config and `switches.json` hold it, the lapse is computed on read, no timer).
Another person or machine: per clone (git dir); a second clone's run and its autoMerge are its own; a worktree shares its clone's.
Leaving and off: lapse at the time, the cap, "back" or "night run off"; a past or unreadable time reads as off.

## Spec values
1. **Night is Away with two profile knobs.** `work night [HH:MM]` and "night run until <time>" start Away on profile `night`. New knobs `work.profiles.night.until` (HH:MM, default `12:00`; the typed time wins; replaces `modes.morning` for night) and `work.profiles.night.weeklyCap` (50-100) holds the default cap offered at the start (the day's pace line, else `modes.usageCap`); the cap itself is asked at the start (value 2) and stored with the night's record: at or over it no new build, test-writer or Codex job starts (the existing usage-cap check, read from the record while the night runs, else `modes.usageCap`). Both are knobs, never code literals. A night's end is at most 24 h away: the first HH:MM after the start, as `nightOn` computes; a test pins 23:59 and a time equal to now.
2. **The start asks two things once, "auto merge on?" and the weekly cap** (like "night run until 12%"; the default offered is `weeklyCap`) (skill text: `orchestrate/modes.md`, the Away block). The answer is stored in the one `switches.json` entry of `autoMerge` as `{ value, at, by, until }`, `until` = the Away's end; a reader treats an entry past `until` as the default, and `endAway` removes an entry with `until`. No second store. The cap is a field of the Away record (`trickster.awayCap`, a git key written with `awayStarted`) and is unset by `endAway`: it lapses with the night. A typed "auto merge on" has no `until` and stays. A typed "night run until T" while plain Away is on turns that Away into a night: it takes the night's end T, profile `night`, the cap and the auto merge question. The start's `nightRun` entry is set the same way (a night only).
3. **Typed switches pass in Away.** A per-row flag `awayOk: true` on `autoMerge` and `nightRun` in `SWITCHES`; `awayHold(..., "switch")` skips a flagged row. Every other loosening stays held; approve a lane and dashboard restart stay held in Away and night.
4. **Starting is the owner's act.** The phrase reaches `switch-chat.js` only from the owner's own message; `work` refuses a subagent with the existing `callerAgent(stateDir, started, ["work", ...args], undefined, true)` check (`scripts/work/cli.js`); `switches.change` refuses with `callerAgent(dir, ..., ["switch"], Infinity, true)`. The start answers are set through `trickster work night --auto-merge on|off --cap <pct>`: `work` is already ask-listed on every call (`scripts/install/plugin-settings.js` `ASK`, and this repo's `.claude/settings.json`), so no new rule is added; one Allow tap per start is the proof, and a subagent is refused by the same rule. A test pins that the ASK list still holds `work`.
5. **Risky merges in a night, main conversation only.** `auto-merge.js:20` merges a risky PR when `nightOn`, and in Away also needs no `TRICKSTER_AGENT` and `callerAgent` null (the check `away-merge.js` already has). Away without a night keeps today's rule: risky waits.
6. **`work.awayMerge` applies to a night** (`none`, `train`, `any`) as to Away; `away-merge.js` already reads it.
7. **Night couplings.** `endAway` (`workflow-mode.js:60`) also drops the night profile and every `until`-bound entry; `awayEnd` (`:111`) takes the night end from the knob `until`, not `modes.morning`; `currentMode` keeps reading an old night as Away. Words: `modes.md`, README, `guided-collab.js`, the workflow map name night as a kind of Away with a cap and auto merge asked.
8. **Knob schema and repair.** `config-work.js` `knobs` gets `until` and `weeklyCap` as optional keys with defaults, `DEFAULTS.profiles.night` carries them; an absent key is valid, so no `migrations.js` step and no `REPAIRS` entry; the test proves an old config without them loads.

## Open questions for the owner
None. Answered 19-12 04:25: (1) the cap is asked at the start with auto merge, default from `weeklyCap`, stored with the night's record; (2) a typed "night run until T" in plain Away turns it into a night; (3) the `--auto-merge` call with one Allow tap per night: yes.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Night as Away with its end and cap | 4 |
| B | Start question and auto merge lapse | 4 |
| C | Typed switches and merges in a night | 4 |
| D | Words and docs | 2 |

## Touches
Part A: `scripts/lib/config-work.js` (knobs, DEFAULTS), `scripts/lib/workflow-mode.js` (`awayEnd`, `endAway`, `currentMode`), `scripts/work/cli.js`, the usage-cap reader (`modes.usageCap` users).
Part B: `scripts/lib/switches.js` (`get`, `write`, `until`), `scripts/work/cli.js`, `scripts/hooks/switch-chat.js`, `scripts/install/plugin-settings.js` (the `ASK` list already holds `work`; the test pins it; `update.js:228,:239` only name the old key), `skills/orchestrate/modes.md`.
Part C: `scripts/lib/switches.js` (`awayOk`), `scripts/lib/workflow-mode.js` (`awayHold`), `scripts/ship/auto-merge.js`, `scripts/ship/away-merge.js`. Every reader of the two switches, by grep: `scripts/ship/merge.js:160`, `scripts/ship/train.js:32-36,:211`, `scripts/story/next.js:39,:43`, `scripts/story/workflow-map-steps.js:37`, `scripts/install/update.js`.
Part D: `skills/orchestrate/modes.md`, `batch.md`, `README.md`, `scripts/hooks/guided-collab.js`, `scripts/story/workflow-map-kinds.js`, `docs/specs/one-away-mode.md`, `attended-away.md`, `auto-merge-setting.md`, `switches-from-chat.md` (a note each).
Tests that change by this decision (named): `test/one-away-mode.test.js`, `test/attended-away.test.js`, `test/switch-part-d-away.test.js`, `test/work-router.test.js`, `test/merge/away-merge.test.js`, `test/local-gate-switch-registry.test.js`. Before building: `trickster map uses nightOn`.

## Alternatives and non-goals
Night as Normal with the switches (the first draft): dropped by the owner. A third mode: no. A separate store for the start answer: no, one entry with `until`. Auto merge set by the session: no, an owner's act. Not in scope: the merge gates, `awayMerge` itself.
Threat model: a sloppy agent (`trust-model.md`); the owner's message and Allow tap are the proof.

## Design probe
Uncovered: Away ended by "back" while an `until` entry stays (value 7 removes it); the clock moving; two clones.
General form: what an unattended run loosens carries that run's end; nothing loosened outlives it.
Wins: a night merges, nothing stays loosened.
Cost: one question per start and one ask-listed flag.
Changeability: `until` and `weeklyCap` are knobs.

## Rollout
Part A first (defaults, no migration), then B, C, D. Rule check: a new optional config key needs no migration; the test of value 8 shows it.

## Contract
`work night [HH:MM]`, `work ... --auto-merge on|off`, phrase "night run until HH:MM|off", knobs `work.profiles.night.until`, `.weeklyCap`, `switches.json` field `until`, the printed line `night run: until 12:00`.

## Test plan
Journeys: phrase starts a night, question, yes: a green risky PR merges from the main conversation; the end removes the answer; no: nothing merges, typed "auto merge on" passes in Away and stays. Rule tests: a subagent cannot start or set; every other switch still held in Away; `awayMerge: none` and `train`; cap at 85 stops new jobs; 23:59 and equal-time ends within 24 h; an old config loads without the knobs; "back" removes `until` entries; restart mid-run keeps it; two clones independent; config and `.github` PRs wait; each reader (merge, train, next, workflow map) agrees on the switch value.

## Critique
- 1 taken: the start is the owner's act only (phrase or Allow tap on `work night --auto-merge`), callerAgent named → value 4.
- 2 taken: no new store: the start answer is a field `until` on the autoMerge entry, the cap on the Away record → value 2.
- 3 taken: readers `next.js:39`, `workflow-map-steps.js:37` and every autoMerge/nightRun reader in Touches.
- 4 taken: the "Away today: risky cannot merge" row corrected (`auto-merge.js:20` checks only nightOn) → value 5.
- 5 taken: a night respects `work.awayMerge` (none waits, train by train) → value 6.
- 6 taken: only autoMerge and nightRun are exempt from the Away loosen hold (per-row flag) → value 3.
- 7 taken: the past-time rule (nightOn rolls to the next day), a 24 h maximum, a test → value 1.
- 8 taken: the endAway and awayEnd night couplings (`workflow-mode.js:60`, `:111`) follow the night knobs → value 7.
- 9 taken: risky PRs merge in a night only from the main conversation → value 5.
- 10 taken: night keeps its profile knobs; new knob keys in the schema, no migration or REPAIRS step → value 8.
- 11 declined: no split; the owner chose to build it all at once (19-12).
Idea 1: night stays Away with a weekly cap and a longer timer → Spec value 1
Idea 2: starting asks auto merge on, lapses with the run → Spec value 2
Idea 3: typed auto merge and night run pass in Away, only those rows → Spec value 3
Idea 4: the start is the owner's act only → Spec value 4
Idea 5: risky merge in a night only from the main conversation → Spec value 5
Idea 6: a night respects work.awayMerge → Spec value 6
Owner: agreed 19-12, values 7afbfc50, main 3518b4432

## Status
tests first: 2b18637f. Owner answers in (19-12, 04:25), ready for spec-ready. Rewritten 19-12 after the Q&A of 04:15 (story #1072); spec only, no code or tests.
