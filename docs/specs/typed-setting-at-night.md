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
Reuse: `switch-chat.js`, `chatMain` (`lib/chat-hook.js`), `Settings.valueOf` and `resolve`; new: `scripts/settings/typed.js`.
Not included: `unset`, `set --…`, `work --…`, `profile`, other wordings.
Open questions: see below.

## Behaviour

Whole message: `work light|normal|turbo|night` or `set <key> <value>` (`trickster ` optional).

- `set` keeps the case of key and value; the value is one word.
- `set` is silent unless the key is `heavySlots` or starts with `work.` or `modes.`.
- The hook applies only a line that loosens nothing, day and night.
- A looser line by day: no hook reply; the command asks as today.
- A looser line while held (night run on, or `awayHold`): refused.
- Night run and Away both on: the Away text comes first.
- Bad key or value: `Not set: <the error of set>`. More than the line: nothing.

**One judge:** new `scripts/settings/typed.js`, `judge(root, words)` returns `pass`, `looser` or `bad`.

- Used by the hook and `hooks/ask-gate.js`.
- The night check lives there; `awayHold` is unchanged.

**Writers:** `Settings.changeFromChat` and `WM.setProfileFromChat`.

- Both pass one shared helper in `lib/chat-hook.js`: the `require.main` check `switches.js` has today, which `switches.changeFromChat` then uses too.
- Neither reads the agent call log; the check is who runs.

**Direction:** one `direction` beside each knob's schema, read by `typed.js` and `settings/ready.js` (`RANK`, `strict`, `looser`).

| Direction | Passes | Knobs |
|---|---|---|
| `any` | every value | `builders`, `stories`, `heavy`, `priority`, `heavySlots`, `messageLines`, `recap`, `chatTitles`, `runTokens`, `quietMinutes`, `waitDays`, `until`, `agents.<kind>.most`; `modes.usageCap` (not `off`) |
| moves | only the listed moves | `builderCheck` |
| `down` | earlier or smaller | `specCases`, `specReady`, `staleSpecs`, `wideRun`, `refinement`, `shortLines`, `maxMemory` |
| missing | unchanged only | every other key |

| `builderCheck` from | Passes to (and unchanged) |
|---|---|
| `none` | `new`, `touched`, `all` |
| `new` | `touched`, `all` |
| `related` | `touched`, `all` |
| `touched` | `all` |
| `all` | nothing |

Reviewer model or effort: none (weaker weakens a review, stronger costs more).

**Comparing:** leaf keys only, each read through `Settings.valueOf`.

- `set` compares with the current value of the resolved full key.
- `work <profile>` compares every leaf of both profiles; the refusal names each loosening knob and the `set` lines that pass instead.
- Normal to light: `specCases`, `specReady` loosen; `set work.heavy 1` passes.
- `codexNever` has no direction. Where two profiles differ in it, `work turbo` from Normal is refused at night, though turbo's list may be stricter (this repo's case).

**Builders:** read at each agent start; running agents go on. From 0 to more, trickster also ships by itself (`ship/auto-ship.js`).

**Typed switches:** the Away condition in `switch-chat.js` `answer` holds in a night run too, through `typed.js`.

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
| Shell or script reaches the hook or a writer | refused (`fact-guard.js`, `require.main` check) |
| Subagent frame, tool result, pasted block with other text | ignored |
| Unmarked scheduled prompt, an app's message, headless session | counts as the user (#1420): harmless or stricter settings, and may also raise builders, stories and the usage cap |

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
| A | Direction per knob and the one judge | 1, 2 |
| B | Typed lines, writers and refusal texts | 3, 4, 6, 7 |
| C | Typed switches at night | 5 |

## Spec values
1. "a setting the user types themself works at once during a night run"
2. "one that switches off a safety check stays refused until the night is over"
3. "an agent can do neither" (except an unmarked scheduled prompt, an app's message or a headless session, which count as the user, #1420: harmless or stricter settings, and they may also raise builders, stories and the usage cap)
4. "only exact typed lines (work profile, set key value) through the existing chat hook, no new record, no Allow question; looser typed switches are refused at night" (`auto merge on` and `night run` work as today)

## Touches
**Files and callers:** in `scripts/`: `settings/typed.js` (new), `hooks/switch-chat.js` (also read by `guided-collab.js`), `hooks/ask-gate.js`, `lib/chat-hook.js`, `lib/config-work.js`, `lib/config.js`, `lib/settings.js`, `lib/switches.js`, `lib/workflow-mode.js`, `settings/ready.js`. Also `skills/orchestrate/modes.md`, `skills/settings/SKILL.md`, `docs/specs/switches-from-chat.md`, `night-run.md`, a `docs/changes/` entry.
**Gone or changed:** changed `looser switches at night`, `dashboardStart off in Away`, `night refusal text`.
**Old tests:**

| Test file | Do | What | Part |
|---|---|---|---|
| `test/lib/night-run-rules.test.js` | update | assert the stored `dashboardStart`, not only the text | C |
| `test/unit/switches-from-chat.test.js` | update | `dashboardStart off` now passes in Away | C |
| `test/unit/switch-chat-words.test.js` | update | new phrases | B |
| `test/unit/ask-gate.test.js` | update | refusal text | B |

**Lanes:** unit, lib. **Build items:** 7, after the failing tests (first commit), in this order:

1. Directions in the schema.
2. `typed.js`.
3. The two chat writers.
4. Hook words and replies.
5. Switches at night and `dashboardStart` `awayOk`.
6. The `ask-gate` sentence.
7. Docs and change entry.

**In flight:** not checked.

## Alternatives and non-goals
- The agent's `set` after an owner message: rejected, a new record of trust.

## Design probe
Uncovered: none.
General form: one direction per knob, one judge.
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
  1. Night run on, an agent call logged first, `set work.builders 1` -> 1, reply `0 -> 1` and the ship sentence.
  2. Refused at night: `set work.builderCheck none`, `builderCheck` `new -> related`, an unknown knob, `switch localGate off` -> unchanged.
  3. Normal to light at night -> refused; names `specCases`, `specReady`, shows `set work.heavy 1`.
  4. By day a looser line: no reply, unchanged.
  5. Away on (also with a night run on), Away's time over: each its text.
  6. Ignored: `agent_id`, agent frame, other `source`, extra words; a script calling `changeFromChat` or `setProfileFromChat` is refused.

Rules (unit tests): each direction both ways; every `builderCheck` move; the knobs without a direction, listed; `work turbo` with differing `codexNever`.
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
- 9: builder's read: `builderCheck` has allowed moves, not an order → Spec value 2
- 10: builder's read: two named chat writers behind one `require.main` helper → Spec value 3
- 11: builder's read: the exception also raises builders, stories, usage cap → Spec value 3
- 12: builder's read: leaf keys through `Settings.valueOf`; `codexNever` can refuse `work turbo` → Spec value 2
- 13: builder's read: key case, silent keys, Away text first → Spec value 4
- 14: builder's read: one judge in `settings/typed.js`, night check there → Spec value 2

## Open questions
1. May a typed usage cap be raised during a night run, only `off` refused? A scheduled prompt or an app counts as you today (#1420), so it could raise it too. Recommended: yes, it is a spending limit, not a check.

## Status
Done: spec, critique, builder's read. Next: your answer, then failing tests.
