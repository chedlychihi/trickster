<!-- template: spec v4 -->
Feature: Night run and Away become one way to work unattended (#1491)
Goal: Leaving trickster to work alone takes one sentence and follows one set of rules.
Concepts: problem two modes for one job; design one mode; implementation single source of truth; code `workflow-mode.js`
What it is: One way to work while you are gone, called Away, started and ended by your own words.
Why: A night run, Away and the `night` profile differ in who may merge, when they end and what they ask.
How it works for you: You send "away" or "night run until 07:00" and leave; "back" ends it and shows what happened.
What changes: One mode, one set of rules, no questions unless you ask to prepare.
Who: the user, each time they leave.
Flow:
  1. user sends a start phrase in chat → `Away until HH:MM`; the ready table is shown and ready stories start, no question
  2. the time is up → no new story starts; running work is built, reviewed and merged, then the closing jobs and report
  3. user sends any other message → it is answered, Away stays, one line once: `Away is still on (time was up at HH:MM); "back" ends it.`
  4. user sends "back" → Away ends; what changed since the start, one recap, then the open questions
Who can do what: only your own message starts, extends or ends Away; an agent or a script only reads it.
Created / changed: `<git dir>/trickster/away.json` = `{ at, until, cap? }`, at your start phrase; nothing before it.
Ends / cleanup: the file goes at "back", "stop away" or "normal mode". The update removes the old keys (Rollout).
Settings: `work.profiles.normal.awayHours`, 2, whole hours 1 to 24; `modes.morning` (kept, the one end of a night); `modes.usageCap` (unchanged).
Notifications: the start line, the time-up line once per run, the report at "back"; nothing else new.
Reuse: `switch-chat.js:PHRASES` (new phrases), `workflow-mode.js` (the Away functions, on one file), `away-merge.js` (the one merge rule), `night-status.js` (report table), `config-work.js:dropOld` (removed keys).
Not included: gaming ("I'm gaming, keep working" still sets heavy 1 and low priority, no Away); the gaps moved in from #1268; storing switches and settings (#1494).

## Use cases
- You want to leave for a while without a Q&A → Spec value 2
- You want to leave overnight and have the open points asked first → Spec value 6
- You want risky work finished while you are gone → Spec value 8
- You want a lower or higher weekly stop for this run only → Spec value 4
- You come back late and nothing new has started → Spec value 5
- You play a game on the same PC and stay → Not included

## User journeys
First and daily:
- 1. Send "away". 2. Ready stories run. 3. Send "back", read the recap. → test: short
- 1. Ask to prepare the night. 2. Answer one session. 3. Send "night run until 07:00, cap 90". → test: prepared
Failure and recovery:
- 1. The time is up with a build running. 2. It is reviewed and merged, nothing new starts. → test: time up
Another person or machine: same as First and daily above
Leaving and off:
- 1. Update a clone with a running night run and old keys. 2. It goes on as Away; the rest is gone. → test: carry

## Parts

Builder 1 takes A to C, builder 2 D to F; they share no file. Builder 2 codes against the Contract.

| Part | One concern | Build items |
|---|---|---|
| A | one Away state | 1. `away.json` in `workflow-mode.js`; mode keys and profile choice go. 2. rows `nightRun`, `riskyMerge` go. 3. `work` keeps `--checks` only; typed `work` line goes. 4. `away.json` guarded like `switches.json`. |
| B | one rule while away | 1. merges (value 8). 2. no new story after the time (value 5). 3. risky start, round cap, ready list, weekly stop line. 4. ask gate and its sentences. |
| C | the update | 1. state carried. 2. config and clone keys dropped, `awayHours` added. 3. `awayPlan` and the settings rows of `night` go. |
| D | your words | 1. start and end phrases, cap. 2. start, "back" and time-up lines. 3. leaving offer in one line, prepare rule. |
| E | screens | 1. box button words. 2. `story status --away`. 3. workflow map and usage text. |
| F | texts, one home each | 1. `modes.md` holds the rules, `preparation.md` the steps. 2. other skills and rules link them. 3. feature pages, "Agreed to go" deleted. 4. `docs/parity.md` row. |

## Spec values

1. The one way is called Away, in every text and screen. "night run" phrases work and do the same.
2. Start, as the whole message: `away`, `night run`, `brb`, `continue until I'm back` (2 hours); `away until H[:MM]`, `night run until H[:MM]`, `away for N hours` (at most 24). A start phrase while away sets the end anew. It starts at once, without questions.
3. The 2 hours are the profile setting `awayHours`.
4. A start phrase may end `, cap N` (50 to 100, or `off`). It is the weekly stop for that run only; afterwards the usual one is back.
5. When the time is up no new story starts. Running work is finished, reviewed and merged, then everything waits with the report ready.
6. Question rounds run only when you ask to prepare: a message with "prepare" about Away, a night or a run. Then: planning, every story's round, specs and critiques, one answer session; you send the start phrase after it.
7. Only "back", "stop away" or "normal mode" (whole message) ends Away. Any other message is answered and the run goes on.
8. While away, by day or night, a green, approved risky PR merges by itself with auto merge on. The `riskyMerge` setting is gone. When you are not away, a risky PR waits for your yes.
9. While away nothing merges with auto merge off; a config, workflow or permission change and a ship-blocker's or hotfix's fix wait for you; lanes are not approved and your dashboard is not restarted; no setting that protects something is loosened.
10. Gaming stays apart from Away.
11. The `night` profile, `trickster work <profile>` and `work --away` are gone. A night has one setting, `modes.morning`.

## Safety gates

| Check | Today | New | Effect |
|---|---|---|---|
| Risky PR merges by itself | night run, or `riskyMerge` by day; never in Away | Away with auto merge | loosens for Away; by day at the PC now always waits |
| Risky story with an agreed spec starts | night run; held in Away | Away | loosens for Away |
| One more fix round over a security `CHANGES` | night run; not in Away | Away; the merge still needs the approval | loosens for Away |
| Merging after the time | nothing until your next message | running work is merged | loosens |
| Start in the last 30 minutes | nothing new | allowed until the time | loosens |
| Ordinary committed settings change | night run merges it; Away does not | waits | tightens |
| Lane approval, dashboard restart | night run: a rule; Away: code | refused by code | tightens |
| Merge with auto merge off | night run: after your Allow | refused | tightens |
| Weekly stop from the sentence | stays set | that run only | tightens |

Unchanged: green checks, approval at the PR head, tests first, security review, merge by the main conversation or trickster's own start.

## Touches

**Files and callers** (under `scripts/` unless named; callers found by search, `map touches` not tried)

- A: `lib/workflow-mode.js` (callers: every part), `lib/switches.js`, `work/cli.js`, `settings/typed.js`, `lib/switch-rules.js`, `hooks/fact-guard.js`, `hooks/trust-guard.js`
- B: `ship/auto-merge.js`, `ship/away-merge.js`, `ship/auto-next.js`, `hooks/agents-status.js`, `codex/jobs.js`, `story/{next-start,spec-ready,round-cap,ready-list,orchestrate,needs-you}.js`, `hooks/ask-gate.js`, `lib/asks.js`
- C: `lib/migrations.js`, new `lib/migrations-<format>.js`, `lib/config.js`, `lib/config-work.js`, `settings/{ready,ready-list,ready-table}.js`. `awayPlan` in `needs-you.js` is B's edit.
- D: `hooks/switch-chat.js`, `hooks/guided-collab.js`, `lib/away-back.js`
- E: `hooks/band/{ask,buttons,register}.tsx` and `chips.mjs`, `hooks/menu-section.js`, `story/{night-status,cli-status,workflow-map-kinds,workflow-map-steps}.js`, `lib/usage.js`
- F: `skills/orchestrate/*.md`, `skills/{session-end,recap,ship-a-branch,questions,settings}/SKILL.md`, `rules/{feature-spec,playbook-homes}.md`, `docs/features/{night-and-away,ship-and-merge,safety,screens}.md`

**Gone or changed**: gone `nightRun`, `riskyMerge` (A); gone `work --away`, `work <profile>`, profile `night` (A, C); gone mode keys `trickster.mode`, `trickster.away*`, `trickster.work` (A); gone `modes.awayLengths`, `modes.default`, `work.profiles.night` (C); gone the "Then Away for up to" line and the attended block (B, F); changed `story status --night` to `--away` (E)
**Old tests**: `one-away-data.md`, with what you can still do and its tests.
**Lanes**: not tried.
**Build items**: 20.
**In flight**: #1492 (`feature/a-1492-planning-gets-simpler-one-question-round`) merges first; F builds on its `preparation.md` and `modes.md` wording. #1494 (`chore/a-1494-safety-gets-simpler`) part D lands after this. Shared with it: `switches.js`, `switch-chat.js`, `typed.js`, `asks.js`, `ask-gate.js`, `switch-rules.js`, `fact-guard.js`, `trust-guard.js`, `migrations.js`, `docs/features/safety.md`. Its draft keeps a typed `work <profile>` line; that line goes here. Open PRs: not tried.

## Alternatives and non-goals

- Chosen: one state file that only your message writes.
- Rejected: keep the `nightRun` switch as the state: #1494 removes the switch store.
- Rejected: keep the git config keys: an agent could write them, and Away now unlocks risky merges.

## Design probe

Uncovered: a start in other words ("I'm out till two"): Spec value 2; Claude asks for the phrase.
General form: one unattended state with an end, read by every gate.
Wins: one rule to read per gate; a new unattended rule has one home.
Cost: two builders, one CI run; fewer question messages per absence.
Changeability: phrases in `switch-chat.js`, the state in `workflow-mode.js`.
Loop: a start phrase opens; "back" closes; the time-up line and the box show an Away still on.

## Rollout

| Stored | The update does |
|---|---|
| `nightRun` before its end | Away with that start and end |
| `nightRun` past its end, `riskyMerge` | removed, `riskyMerge` with a notice |
| a running `work --away` | ends, notice `send "away" again`: carrying it would unlock risky merges |
| `trickster.mode`, `awayUntil`, `awayStarted`, `awayEndedAt`, `awayEndedFrom`, `awayCap`, `work` (git config) | unset |
| config and clone keys `work.profiles.night`, `modes.awayLengths`, `modes.default` | removed, one notice each |
| `modes.morning`, `modes.usageCap` | kept |

- One format step with the next free number (#1492 takes 28). Removed config keys are also dropped at every read.
- The update adds the deny rule for `away.json`.
- Not updated yet, or an older pinned copy: no Away and no night run is read, the strict side.
- Undo: revert the merge; send the night phrase again.

## Contract

- New in `workflow-mode.js`: `away(root, now)` → `null | { since, until, over, cap }`; `startAwayFromChat(root, { hours | until, cap })`; `endAwayFromChat(root)` → the start or `null`; `weeklyStop(root, config)`. `currentMode` keeps `Away | Normal`; Away stays past its time.
- Start line (hook): `Away until HH:MM. Start what is ready (trickster story orchestrate --ready), ask nothing; rules: skill orchestrate, modes.md.`
- `trickster work` prints `away: on, until HH:MM`, `away: on, time was up at HH:MM` or `away: off`.
- Refusals name `"back"`: `Away is on: only you <merge|approve|restart>. Say "back".`
- `auto merge on` answers, once: `Risky PRs merge by themselves only while you are away.`
- Leaving phrases answer with one line: `Start Away? Send "away" (2 h) or "away until HH:MM".` "going gaming" no longer triggers it.
- `PREPARATION` (`ready-list.js`) is sent on a prepare request only, no longer after a start.
- Removed: `trickster switch nightRun|riskyMerge`, `risky merge on|off`, `night run off` (open question 1), `end the session and the night run` (now `end the session and away`).
- Words: "Start night" → "Away"; "Night to {time}" → "Away to {time}"; "End night" → "End away"; "Night status" → "Away status"; "Night starting…" → "Away starting…"; "Start a night run until 12:00?" → "Go away for 2 h?" (box gets `away`; the end button puts `stop away`).

## Test plan

Journey short (`test/unit/away-phrases.test.js`):
  1. each start phrase → `away.json` with its end; `away` with `awayHours` 3 → 3 hours
  2. Refused: an agent's or script's write, `away for 30 hours`, `cap 40` → nothing changed, why said
  3. "what is running?" → Away stays; "back" → file gone, changes since the start shown
Journey prepared (`test/lib/unattended-prep.test.js`):
  1. "prepare the night" → the preparation text; a start phrase → no preparation, no question
  2. `night run until 07:00, cap 90` → weekly stop 90; after "back" the usual one
Journey time up (`test/merge/night-run.test.js`):
  1. past the end, a builder or Codex job of a started story → runs; its risky PR merges
  2. Refused: a story not started → `Away's time is up`, no job; auto merge off → no merge
  3. a second message past the end → the time-up line only once
Journey carry (`test/install/one-away-update.test.js`):
  1. running night run → Away with the same end; old keys, `riskyMerge`, night keys gone; a second run does nothing
  2. running `work --away` → off with the notice; lapsed `nightRun` → off
Rules (unit tests):
- risky PR: away and auto merge on merges; not away waits; config change, ship-blocker fix wait
- while away: lane approval, dashboard restart and a looser `set` refused
- `H` and `H:MM` end at the next such time
- a text test: no "Night run" left as a mode name in skills, rules, feature pages and box words

Test files: `test/unit/away-phrases.test.js`, `test/lib/unattended-prep.test.js`, `test/merge/night-run.test.js`, `test/install/one-away-update.test.js`

## Open questions

| # | Question | Recommended |
|---|---|---|
| 1 | Does "night run off" still end Away? Your answer names "back", "stop away" and "normal mode" only. | Yes, keep it: both start phrases work, so the old end should not be silently ignored. |
| 2 | By day at the PC, does a risky PR always wait? | Yes: "auto merge alone" was said about being away. |
| 3 | Ordinary committed settings change while away: wait (Away today) or merge (night run today)? | Wait. |
| 4 | Are the gaps moved in from #1268 part of this story? | No: move them to their own story. |

## Status

- Draft; no critic, no test run. Next: critic, the answers, agreement.
