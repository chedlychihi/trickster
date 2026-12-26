<!-- template: spec v4 -->
# A setting you type yourself works during a night run (#1417)

Feature: A typed setting works during a night run
Goal: A setting the user types in chat takes effect at night, unless it loosens a safety check.
Concepts: problem proof of origin; design fail closed; implementation direction rule; code `UserPromptSubmit` hook
What it is: You send the setting line in chat and trickster changes it at once, also in a night run.
Why: Today the session runs `trickster set` for you, and a night run refuses it (`hooks/ask-gate.js` `held`).
How it works for you: You send `set work.builders 1` as the whole message and read one line back.
What changes: Harmless and stricter settings work at night; a looser one waits.
Who: the owner.
Use case: Light has 0 builders, the owner types the setting for 1 builder during a night run, and it is refused.
Flow:
  1. The owner sends a setting line; the reply says old and new value.
  2. At night a looser one changes nothing; the reply says what to do.
Who can do what: the owner's message changes a setting; an agent changes nothing.
Created / changed: this clone's `settings.json`, git key `trickster.work`, `switches.json`.
Ends / cleanup: none.
Settings: none
Notifications: the reply line.
Reuse: `switch-chat.js`, `chatMain`, `settings.js` `change`, `setProfile`.
Not included: `set --unset|--reset|--ready`, `unset`, `work --away|--checks`, `profile`, other wordings, queuing refused lines.
Open questions: see below.

## Behaviour

Whole message; `trickster ` in front is optional; one final `.` or `!` is ignored.

| Line | Does |
|---|---|
| `work light\|normal\|turbo\|night` | sets the work profile |
| `set <key> <value>` | one clone setting; key has a dot or is `heavySlots`; value has no space; case kept |

**Held** = a night run is on (`nightOn`) or Away holds (`awayHold`). Not held: both directions apply.

| Key (last part for `work.profiles.<name>.*`) | Passes while held |
|---|---|
| `builders`, `stories`, `heavy`, `priority`, `heavySlots`, `messageLines`, `recap`, `chatTitles`, `runTokens`, `quietMinutes`, `waitDays`, `until`, `agents.<kind>.most` | any value |
| `builderCheck` | up: `none < new < related < touched < all` |
| `refinement` | up: `never < ask < always` |
| `specCases`, `specReady`, `staleSpecs`, `wideRun` | to `block` or `refuse` |
| `shortLines`, `modes.usageCap` | lower; cap `off` is highest |
| any other or unknown key | only unchanged |

- An unchanged value passes. Compared with the value in effect.
- `work <profile>` compares every knob of both profiles; one looser knob refuses. So light to normal passes; anything to night is refused.
- Typed switches: the Away condition in `switch-chat.js` `answer` now holds in a night run too.
  - Refused: `localGate off`, `autoLook on`, `riskyMerge on`, `dashboardStart off`.
  - Passes: `auto merge on`, `night run until|off`, `approvalCarry off`, `behindOk off`, any `clear`.

**The new number in a night run:** builders are read at each agent start (`hooks/agent-slots.js`), places (`heavy`, `heavySlots`) at each slot request (`lib/machine.js`). Running agents go on.

**Replies** (hook context):

| Case | Line |
|---|---|
| Done | `<what>: <old> -> <new>. Done by the hook: run nothing.` |
| Night | `Not set: <what> loosens a check during a night run. Type "night run off", or send it again after <HH:MM>.` |
| Away | `Not set: <what> loosens a check while you are Away. Type "back", then send it again.` |
| Bad key or value | `Not set: <the error of set>` |

More than the line: the hook says nothing. The night refusal of `set`, `work`, `switch` in `ask-gate.js` adds: `A setting: the user sends that line alone in chat.`

## Threat model

Actor: a sloppy or over-eager agent. Proof: `chatMain` (`notTheOwner`, no `agent_id`) and the whole-message match.

| "Agent types it" | Result |
|---|---|
| `trickster set`/`work` in a shell | as today: subagent refused; main conversation refused while held, else Allow question |
| Shell runs or feeds the hook | refused by `fact-guard.js` |
| Script requires `lib/settings.js` | `changeFromChat` checks `require.main` is the hook |
| Subagent prompt, hand-back, task notice, `SendMessage` | `agent_id` or agent frame: ignored |
| Tool result or file | no `UserPromptSubmit` fires |
| Pasted block with other text | not the whole message: ignored |
| Scheduled or loop prompt | ignored if `source` marks it; unmarked counts as typed (accepted limit, `switches-from-chat.md`); while held only passing changes |
| Agent starts a headless or SDK session with the line | may count as typed (`sdk` is an owner source), as for switches; not tried |

## Use cases
- The owner types `set work.builders 1` at night on Light -> Spec value 1
- The owner types `set work.builderCheck none` at night -> Spec value 2
- An agent wants another builder at night -> Spec value 3

## User journeys
First and daily:
- 1. night run on 2. `set work.builders 1` 3. a builder starts -> test: typed
Failure and recovery:
- 1. a looser line is refused 2. "night run off" 3. sent again -> test: typed
Another person or machine: none: settings belong to one clone
Leaving and off:
- 1. the night ends 2. the looser line works -> test: typed

## Spec values
1. "a setting the user types themself works at once during a night run"
2. "one that switches off a safety check stays refused until the night is over"
3. "an agent can do neither"
4. "only exact typed lines (work profile, set key value) through the existing chat hook, no new record, no Allow question; looser typed switches are refused at night"

## Touches
**Files and callers:** `hooks/switch-chat.js` (`wordsOf`, also called by `guided-collab.js` `nightStart`; `answer`); `lib/settings.js` (`looser`, `changeFromChat`); `lib/switches.js` (share its `require.main` check); `hooks/ask-gate.js` `held`; `skills/orchestrate/modes.md`, `skills/settings/SKILL.md`.
**Gone or changed:** changed `looser typed switches at night` (refused); changed `night refusal text`.
**Old tests:**

| Test file | Do | What | Part |
|---|---|---|---|
| `test/unit/switch-chat-words.test.js` | update | new phrases | 1 |
| `test/unit/ask-gate.test.js` | update | refusal text | 1 |

**Lanes:** unit. **Build items:** 3; one pull request.
**In flight:** not checked.

## Alternatives and non-goals
- Let the agent's `set` through after an owner message: rejected, a new record of trust.

## Design probe
Uncovered: typed `unset`: Not included.
General form: the owner's whole message is the proof; one direction rule per setting.
Wins: no need to end a night.
Cost: no new hook. A new knob is refused at night until the table names it.
Changeability: the table in `lib/settings.js`.
Loop: the typed line opens it, the reply in that turn closes it; a refused line is not stored, so the owner sends it again.

## Rollout
No format change, no migration. An older pinned copy ignores the new lines.

## Contract
The lines and replies above are new; commands are kept.

## Test plan
Journey typed (test/unit/typed-setting-chat.test.js):
  1. Night run on, the owner sends `set work.builders 1` -> 1, reply `0 -> 1`.
  2. Refused: `set work.builderCheck none`, an unknown knob, `work night`, `switch localGate off` -> night line, unchanged.
  3. Passes: lower `modes.usageCap`, `auto merge on`, `night run off`; after it the looser line applies.
  4. Away: a looser line gets the Away line.
  5. Ignored: `agent_id`, agent frame, other `source`, extra words; a script calling `changeFromChat` is refused.

Rules (unit tests): `looser` per table row both ways, unknown key, object value.
Test files: `test/unit/typed-setting-chat.test.js`, `test/unit/switch-chat-words.test.js`

## Open questions
1. By day, should a looser typed setting apply with no Allow question, though an unmarked scheduled prompt could send it? Recommended: yes, as typed switches do.
2. `switch dashboardStart off` is no safety check, but the one switch rule refuses it at night. Recommended: keep one rule.
3. A reviewer's model or effort (`agents.<kind>.*`) at night? Recommended: refused both ways, no order is defined.

## Status
Done: spec drafted. Next: critic, owner's answers.
