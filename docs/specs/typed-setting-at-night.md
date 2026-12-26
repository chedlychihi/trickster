<!-- template: spec v4 -->
# A setting you type yourself works during a night run (#1417)

Feature: A typed setting works during a night run
Goal: A typed setting works at night unless it loosens a safety check.
Concepts: problem proof of origin; design fail closed; code `UserPromptSubmit` hook
What it is: You type a setting in chat and it applies at once.
Why: A night run refuses the `trickster set` the session runs for you.
How it works for you: You send one line and read one reply.
What changes: A night can be corrected.
Who: the owner.
Use case: a night run refuses the owner's typed change from 0 builders to 1.
Flow:
  1. The owner sends a setting line; the reply says old and new value.
  2. A looser one at night changes nothing.
Who can do what: the owner's message changes a setting; an agent changes nothing (#1420).
Created / changed: `settings.json`, git key `trickster.work`.
Ends / cleanup: none.
Settings: none
Notifications: the reply.
Reuse: `switch-chat.js`, `chatMain`, `settings.js` `change`.
Not included: `unset`, `set --…`, `work --…`, `profile`, other wordings.
Open questions: see below.

## Behaviour

Whole message: `work light|normal|turbo|night` or `set <key> <value>` (`trickster ` optional; key case kept).

- The hook applies only a line that loosens nothing, day and night.
- A looser line by day: no hook reply; the command asks as today.
- A looser line while held (night run on, or `awayHold`): refused.
- Bad key or value: `Not set: <the error of set>`. More than the line: nothing.

**Direction:** one `direction` beside each knob's schema, read by the hook and `settings/ready.js` (`RANK`, `strict`, `looser`).

| Direction | Passes | Knobs |
|---|---|---|
| `any` | every value | `builders`, `stories`, `heavy`, `priority`, `heavySlots`, `messageLines`, `recap`, `chatTitles`, `runTokens`, `quietMinutes`, `waitDays`, `until`, `agents.<kind>.most`; `modes.usageCap` (not `off`) |
| `up` | later in the list | `builderCheck` (list reordered: `none, new, related, touched, all`) |
| `down` | earlier or smaller | `specCases`, `specReady`, `staleSpecs`, `wideRun`, `refinement`, `shortLines`, `maxMemory` |
| missing | unchanged only | every other key |

Reviewer model or effort: none (weaker weakens a review, stronger costs more).

**`work <profile>`** compares every knob of both profiles. The refusal names each loosening knob and the `set` lines that pass instead. Normal to light: `specCases`, `specReady` loosen; `set work.heavy 1` passes.

**Builders:** read at each agent start; running agents go on. From 0 to more, trickster also ships by itself (`ship/auto-ship.js`).

**Typed switches:** the Away condition in `switch-chat.js` `answer` holds in a night run too.
- Refused at night: `localGate off`, `autoLook on`, `riskyMerge on`.
- Pass as today: `auto merge on`, `night run until|off`.
- `dashboardStart off` passes (no safety check): its row gets `awayOk`, so it passes in Away too.

**Replies:**

| Case | Line |
|---|---|
| Done | `<what>: <old> -> <new>. Done by the hook: run nothing.` plus, for builders from 0: `Trickster now also ships by itself.` |
| Night | `Not set: <what> loosens a check during a night run. Type "night run off", or send it again after <HH:MM>.` |
| Away on | `Not set: <what> loosens a check while you are Away. Type "back", then send it again.` |
| Away's time over | `Not set: <what> loosens a check and Away has just ended. Send the line again.` |
| Switch | `Nothing set: …`, as today in Away; at night it names the night run |

`ask-gate.js`'s night refusal adds `A setting: the user sends that line alone in chat.` only when the refused command is a line the hook would apply.

## Threat model

Actor: a sloppy agent. Proof: `chatMain` and the whole-message match.

| "Agent types it" | Result |
|---|---|
| `trickster set`/`work` in a shell | as today |
| Shell or script reaches the hook or writer | refused (`fact-guard.js`, `require.main` check) |
| Subagent frame, tool result, pasted block with other text | ignored |
| Unmarked scheduled prompt, headless session | harmless or stricter settings only (#1420) |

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
- 1. the night ends 2. the looser line asks as by day -> test: typed

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Direction per knob, read by `ready.js` | 1 |
| B | Typed lines and refusal texts | 2 |
| C | Typed switches at night | 1 |

## Spec values
1. "a setting the user types themself works at once during a night run"
2. "one that switches off a safety check stays refused until the night is over"
3. "an agent can do neither" (except an unmarked scheduled prompt or a headless session: harmless or stricter settings only, #1420)
4. "only exact typed lines (work profile, set key value) through the existing chat hook, no new record, no Allow question; looser typed switches are refused at night" (`auto merge on` and `night run` work as today)

## Touches
**Files and callers:** in `scripts/`: `hooks/switch-chat.js` (also read by `guided-collab.js`), `hooks/ask-gate.js`, `lib/config-work.js`, `config.js`, `settings.js`, `switches.js`, `settings/ready.js`. Also `skills/orchestrate/modes.md`, `skills/settings/SKILL.md`, `docs/specs/switches-from-chat.md`, `night-run.md`, a `docs/changes/` entry.
**Gone or changed:** changed `looser switches at night`, `dashboardStart off in Away`, `night refusal text`.
**Old tests:**

| Test file | Do | What | Part |
|---|---|---|---|
| `test/lib/night-run-rules.test.js` | update | assert the stored `dashboardStart`, not only the text | C |
| `test/unit/switches-from-chat.test.js` | update | `dashboardStart off` now passes in Away | C |
| `test/unit/switch-chat-words.test.js` | update | new phrases | B |
| `test/unit/ask-gate.test.js` | update | refusal text | B |

**Lanes:** unit, lib. **Build items:** 4.
**In flight:** not checked.

## Alternatives and non-goals
- The agent's `set` after an owner message: rejected, a new record of trust.

## Design probe
Uncovered: none.
General form: one direction per knob.
Wins: no need to end a night.
Cost: none new.
Changeability: the knob's schema.
Loop: the typed line opens it, the reply closes it; nothing is stored.

## Rollout
No format change or migration.

## Contract
New chat lines and replies; commands are kept.

## Test plan
Journey typed (test/unit/typed-setting-chat.test.js):
  1. Night run on, `set work.builders 1` -> 1, reply `0 -> 1` and the ship sentence.
  2. Refused at night: `set work.builderCheck none`, an unknown knob, `switch localGate off` -> unchanged.
  3. Normal to light at night -> refused; names `specCases`, `specReady`, shows `set work.heavy 1`.
  4. By day a looser line: no reply, unchanged.
  5. Away on, Away's time over: each its text.
  6. Ignored: `agent_id`, agent frame, other `source`, extra words; a script calling `changeFromChat` is refused.

Rules (unit tests): each direction both ways; the knobs without one, listed.
Test files: `test/unit/typed-setting-chat.test.js`

## Critique
- 1: only non-loosening lines, no day branch → Spec value 3
- 2: refused `work` names knobs and what passes → Spec value 2
- 3: old test, documents, paths → Spec value 2
- 4: one direction per knob, in the schema → Spec value 2
- 5: three refusal texts, narrower `ask-gate` sentence → Spec value 2
- 6: `maxMemory` lower passes; usage cap asked → Spec value 2
- 7: 0 builders to more starts self-shipping → Spec value 1
- 8: headless and scheduled exception, #1420 → Spec value 3

## Open questions
1. May a typed usage cap be raised during a night run, only `off` refused? Recommended: yes, it is a spending limit, not a check.

## Status
Done: spec, critique.
