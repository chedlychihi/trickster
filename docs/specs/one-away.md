<!-- template: spec v4 -->
# One way to work unattended (#1491)

Feature: One way to work unattended
Goal: Leaving trickster to work alone takes one sentence and follows one set of rules.
Concepts: problem two modes for one job; design one mode; implementation single source of truth; code `workflow-mode.js`
What it is: One way to work while you are gone, called Away, started and ended by your own words.
Why: A night run, Away and the `night` profile differ in who may merge, when they end and what they ask.
How it works for you: You send "away" or "night run until 07:00" and leave; "back" ends it and shows what happened.
What changes: One mode, one set of rules, no questions unless you ask to prepare.
Who: the user, when leaving.
Flow:
  1. user sends a start phrase → `Away until HH:MM`; the run limit and the ready table are shown, ready stories start, no question
  2. the time is up → no new story starts; running work is finished, then the closing jobs and report
  3. user sends any other message → it is answered, Away stays, one line once: `Away is still on (time was up at HH:MM); "back" ends it.`
  4. user sends "back" → Away ends, running work goes on; what changed since the start, one recap, then the open questions
  5. user says "I'm off" (Away not on) → the phrases in one line and one question: answer the open points now, or go at once
Who can do what: only your own message starts, extends or ends Away; an agent or a script only reads it.
Created / changed: `<git dir>/trickster/away.json` = `{ at, until, cap? }` at your start phrase; `<state>/away-run.json` = `{ at, used }` at the first usage reading of the run.
Ends / cleanup: both go at an end phrase; no time limit ends Away by itself. The update removes the old keys (Rollout).
Settings: `work.profiles.normal.awayHours`, 2, whole hours 1 to 24; `modes.morning` (kept, the one end of a night); `modes.usageCap` (unchanged).
Notifications: the start lines, the time-up line once per run, the report at "back".
Reuse: `switch-chat.js:PHRASES`, `workflow-mode.js` (on one file), `away-merge.js` (the one merge rule), `night-status.js`, `config-work.js:dropOld`, the marker `night-over.json` (the once-only line), the 12.5 of the day estimate.
Not included: gaming ("I'm gaming, keep working" still sets heavy 1 and low priority, no Away); the gaps moved in from #1268; held loosening sentences ("auto merge on" applies at once), storing switches and settings (#1494).

## Use cases
- You want to leave for a while without a Q&A → Spec value 2
- You want to leave overnight and have the open points asked first → Spec value 6
- You want reviewed, green risky work merged without asking → Spec value 8
- You want one night to leave most of the week's limit → Spec value 13
- You say you are leaving and want to clear the open points first → Spec value 12
- You play a game on the same PC and stay → Not included

## User journeys
First and daily:
- 1. Send "away". 2. Ready stories run. 3. Send "back", read the recap. → test: short
- 1. Ask to prepare the night. 2. Answer one session. 3. Send "night run until 07:00, cap 90". → test: prepared
Failure and recovery:
- 1. Say "I'm off". 2. Take "now", run the block. 3. Send "away". → test: leaving
- 1. The time is up with a build running. 2. Its story is finished and merged, nothing new starts. → test: time up
Another person or machine: same as First and daily above
Leaving and off:
- 1. Update a clone with a running night run and old keys. 2. It goes on as Away; the rest is gone. → test: carry

## Parts

Builder 1 takes A to C, builder 2 D to F; they share no file. A is committed first: D and E test what it writes.

| Part | One concern | Build items |
|---|---|---|
| A | one Away state | 1. `away.json` in `workflow-mode.js`; mode keys and profile choice go. 2. rows `nightRun`, `riskyMerge` go. 3. `work` keeps `--checks` only; typed `work` line goes. 4. `away.json` guarded like `switches.json`. |
| B | one rule while away | 1. merges, trickster's own too. 2. running work and new starts. 3. risky start, round cap, ready list, the other callers. 4. run limit, ask gate and its sentences. |
| C | the update | 1. state carried. 2. config and clone keys dropped, `awayHours` added. 3. the settings rows of `night` go. |
| D | your words | 1. start phrases. 2. end phrases and the return text. 3. start and time-up lines. 4. leaving offer, prepare rule. |
| E | screens | 1. the box. 2. `story status --away`. 3. workflow map and usage text. |
| F | texts, one home each | 1. `modes.md` holds the rules, `preparation.md` the steps. 2. other skills and rules link them. 3. feature pages, "Agreed to go" deleted. 4. `docs/parity.md` row. |

## Spec values

1. The one way is called Away, in every text and screen. "night run" phrases work and do the same.
2. Start, as the whole message: `away`, `night run`, `brb`, `continue until I'm back` (2 hours); `away until H[:MM]`, `night run until H[:MM]`, `away for N hour(s)` (at most 24). It starts at once, without questions. A second start phrase while away only moves the end.
3. The 2 hours are the profile setting `awayHours`.
4. A start phrase may end `, cap N` (comma optional; 50 to 100, or `off`). It is the limit of that run only, in place of value 13's; every end phrase drops it.
5. When the time is up no new story starts. Running work is finished whole (review, fix rounds, later parts, merge), as is a red main's repair, until a limit is reached. Running: a story with an agent, or in a stage from tests to merge. Then everything waits with the report ready. "back" stops no running work.
6. Question rounds run only when you ask to prepare: a message with "prepare" about Away, a night or a run. Then: planning, every story's round, specs and critiques, one answer session; you send the start phrase after it.
7. Only "back", "stop away", "normal mode", "night run off" or "end the session and away" (whole message) ends Away, however long ago its time was. Any other message is answered and the run goes on; a leaving phrase offers nothing while Away is on.
8. One rule: with auto merge on, a reviewed, green risky PR merges by itself, away or at the PC. The `riskyMerge` setting is gone. While away trickster's own merge start works too; other agents stay refused.
9. While away nothing merges with auto merge off; a config, workflow or permission change and a ship-blocker's or hotfix's fix wait for you (at the PC a risky such fix waits too); lanes are not approved and your dashboard is not restarted.
10. Gaming stays apart from Away.
11. The `night` profile, `trickster work <profile>` and `work --away` are gone. A night has one setting, `modes.morning`.
12. "I'm off" or another leaving phrase without "away" offers the leaving block in one question: answer the open points now, or `Go at once: type "away" now`. "Now" runs the block's steps as today. A typed "away" asks nothing.
13. The weekly stop stays for everything. A run also gets its own limit: the weekly usage at its start plus one day's share (12.5 points), never past the weekly stop.

## Run limit

| Question | Answer |
|---|---|
| Counted | `min(used at start + 12.5, weekly stop)`; weekly stop `off`: 100. `used` = the week's plan usage in percent |
| Who reads usage | the session, with the app's usage tool, as before each job today; trickster itself cannot |
| Stored | `trickster story orchestrate --limits --used N`: the first reading of a run is kept, never raised. A lower later reading (weekly reset) replaces it |
| Shown | at the start, and in every `--limits` after: `run limit: 52% (39% used at start + 12.5; weekly stop 85%)`; the status table too |
| Reached | as the weekly stop: nothing new starts, running agents finish; `paused: run limit N% reached` |
| Usage unreadable | `run limit: usage not read, only the weekly stop applies`, said once; work goes on as today |

## Safety gates

| Check | Today | New | Effect |
|---|---|---|---|
| Risky PR merges by itself | night run, or `riskyMerge` by day at the PC; never in Away | auto merge alone, away or not | loosens |
| Trickster's own merge start | night run yes, Away no | yes | loosens |
| Risky story with an agreed spec starts | night run; held in Away | Away | loosens for Away |
| One more fix round over a security `CHANGES` | night run; not in Away | Away; the merge still needs the approval | loosens for Away |
| After the time | Away: nothing until your next message; night: nothing merged | running work is finished and merged | loosens |
| Start in the last 30 minutes | nothing new | allowed until the time | loosens |
| Ordinary committed settings change while away | night run merges it; Away does not | waits | tightens |
| Lane approval, dashboard restart | night run: a rule; Away: code | refused by code | tightens |
| Merge with auto merge off | night run: after your Allow | refused | tightens |
| A night's usage | up to the weekly stop | one day's share | tightens |

Unchanged: checks, approval at the head, tests first, security review.

## Touches

**Files and callers** (under `scripts/` unless named; by search)

- A: `lib/workflow-mode.js`, `lib/switches.js`, `work/cli.js`, `settings/typed.js`, `lib/switch-rules.js`, `hooks/{fact-guard,trust-guard}.js`
- B: `ship/{auto-merge,away-merge,auto-next}.js` (`auto-merge.js:42`, `away-merge.js:27`, `auto-next.js:15,47`), `hooks/{agents-status,ask-gate,welcome}.js`, `codex/jobs.js`, `switch/cli.js`, `lib/{asks,cost}.js`, `story/{next,next-start,spec-ready,round-cap,ready-list,orchestrate,needs-you,open-steps}.js`
- C: `lib/migrations.js`, new `lib/migrations-<format>.js`, `lib/{config,config-work}.js`, `settings/{ready,ready-list,ready-table}.js`
- D: `hooks/{switch-chat,guided-collab}.js`, `lib/away-back.js`
- E: `hooks/band/{ask,buttons,register}.tsx`, `chips.mjs`, `hooks/menu-section.js`, `story/{night-status,cli-status,workflow-map-kinds,workflow-map-steps}.js`, `lib/usage.js`
- F: `skills/orchestrate/*.md`, `skills/{session-end,recap,ship-a-branch,questions,settings}/SKILL.md`, `rules/{feature-spec,playbook-homes}.md`, `docs/features/{night-and-away,ship-and-merge,safety,screens}.md`

**Gone or changed**: gone `nightRun`, `riskyMerge` (A); gone `work --away`, `work <profile>`, profile `night` (A, C); gone mode keys `trickster.mode`, `trickster.away*`, `trickster.work` (A); gone `away-back.js` (D); gone `modes.default`, `modes.awayLengths`, `work.profiles.night` (C); changed `story status --night` to `--away` (E)
**Old tests**: `one-away-data.md`, with what you can still do and its tests.
**Lanes**: not tried
**Build items**: 22.
**Not in**: the workflow gaps moved in from #1268.
**In flight**: build order #1492, #1491, #1489, #1494. #1492 also changes `next.js`, `welcome.js`, `preparation.md`, `modes.md`: build on it. #1494 follows: its part D, and it drops the typed `work <profile>` sentence. Shared with it: `switches.js`, `switch-chat.js`, `typed.js`, `asks.js`, `ask-gate.js`, `switch-rules.js`, `fact-guard.js`, `trust-guard.js`, `migrations.js`, `safety.md`.

## Alternatives and non-goals

- Chosen: one state file that only your message writes.
- Rejected: the `nightRun` switch as the state: #1494 removes that store.
- Rejected: git config keys: an agent could write them.

## Design probe

Uncovered: a start in other words ("I'm out till two"): Spec value 2; Claude asks for the phrase.
General form: one unattended state with an end.
Wins: a new unattended rule has one home.
Cost: two builders, one CI run.
Changeability: phrases in `switch-chat.js`, the state in `workflow-mode.js`.
Loop: a start phrase opens; an end phrase closes; the time-up line and the box show an Away still on.

## Rollout

| Stored | The update does |
|---|---|
| `nightRun` before its end | Away with that start and end |
| `nightRun` past its end, `riskyMerge` | removed, `riskyMerge` with a notice |
| `autoMerge` on with `riskyMerge` off | auto merge set off, notice: `type "auto merge on" again: it now covers risky PRs` |
| a running `work --away` | ends, notice `send "away" again`: an agent could have written it |
| `trickster.mode`, `awayUntil`, `awayStarted`, `awayEndedAt`, `awayEndedFrom`, `awayCap`, `work` (git config) | unset |
| config and clone keys `work.profiles.night`, `modes.default`, `modes.awayLengths` | removed, one notice each |
| `modes.usageCap` set in this clone | kept, notice (an old night phrase may have left it): `weekly stop here is <n>%, the project's is <m>%: trickster set modes.usageCap --unset` |
| `modes.morning` | kept |

- One format step, the next free number at its turn. Removed config keys are also dropped at every read.
- The update adds the deny rule for `away.json`.
- Not updated yet, or an older pinned copy: no Away and no night run is read.
- Undo: revert the merge; send the night phrase again.

## Contract

Functions, hook lines, printed lines, refusals and box words: `one-away-data.md`, "Contract" and "Box words".
Kept: `currentMode` (`Away | Normal`), `story status --night`. Removed: `trickster switch nightRun|riskyMerge`, `risky merge on|off`, `work --away`, `work <profile>`.

## Test plan

Journey short (`test/unit/away-phrases.test.js`):
  1. each start phrase → `away.json` with its end; `awayHours` 3 → 3 hours; a second phrase → only the end moves
  2. Refused: an agent's or script's write, `away for 30 hours`, `cap 40` → nothing changed, why said
  3. "what is running?" → Away stays; "back" → file gone, running work goes on, changes since the first start
Journey prepared (`test/lib/unattended-prep.test.js`):
  1. "prepare the night" → the preparation text; a start phrase → no preparation, no question
  2. `away, cap 95` ended by each of the five end phrases → the limit is gone
Journey time up (`test/merge/night-run.test.js`):
  1. past the end, a builder or Codex job of a running story, its next part, a red-main repair → run; its risky PR merges
  2. Refused: a story not started → `Away's time is up`; auto merge off → no merge
  3. a second message past the end → the time-up line only once
Journey leaving (`test/unit/away-phrases.test.js`):
  1. "I'm off" with open points → the line and the one question; with none → the line only
  2. "night run until 07:00", then "good night" → no block, no question
Journey carry (`test/install/one-away-update.test.js`):
  1. running night run → Away with the same end; old keys, `riskyMerge`, night keys gone; a second run does nothing
  2. running `work --away` → off; auto merge on without risky merge → off; each with its notice
Rules (unit tests):
- trickster's own merge start works while away, another agent's is refused (`test/merge/own-start.test.js`)
- run limit: 39 used → 51.5; 80 used, stop 85 → 85; unreadable → weekly stop only; lower reading → counted anew
- two days past the end, a session start → Away still on (`test/lib/one-away-mode.test.js`)
- while away: lane approval, dashboard restart, config change, ship-blocker fix refused
- a text test: no "Night run" left as a mode name in skills, rules, feature pages and box words

Test files: `test/unit/away-phrases.test.js`, `test/lib/unattended-prep.test.js`, `test/merge/night-run.test.js`, `test/install/one-away-update.test.js`, `test/merge/own-start.test.js`, `test/lib/one-away-mode.test.js`

## Critique

- F1 own merge start refused in Away → Spec value 8
- F2 "running work" undefined, "back" → Spec value 5
- F3 update turns risky merges on → Spec value 8 (Rollout: auto merge set off there)
- F4 old cap stays as the usual one → Spec value 13 (Rollout: notice)
- F5 second start phrase overwrites the run → owner: only moves the end (value 2)
- F6 "Go at once" does not go → Spec value 12
- F7 `awayLengths`, fixed "2 h", box after the time → Spec value 3
- F8 callers, "back" writer, marker, order, `--night`, old tests → Spec value 7 (Parts, Touches, Contract)
- Case leaving phrase while away → Spec value 7
- Case cap and the other end phrases → Spec value 4
- Case two days with no "back" → Spec value 7
- Low fifth end phrase → Spec value 7
- Low "auto merge on" passes the hold → owner: it applies at once, the only loosening that does (02-01)
- Low "1 hour", cap without comma → Spec value 2
- Low unreadable `away.json` → declined: no new value, as `switches.json` (Contract)

## Status

- Draft with the answers of 02-01 and the critique; no test run. Next: agreement.
