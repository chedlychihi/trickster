<!-- template: spec v4 -->
# A setting you type yourself works during a night run (#1417)

Feature: A typed setting works during a night run
Goal: A typed setting works at night unless it loosens a safety check, and there is one usage limit.
Concepts: problem proof of origin; design fail closed, single source of truth; code `UserPromptSubmit` hook
What it is: You type a setting in chat and it applies at once.
Why: A night run refuses the `trickster set` the session runs for you.
How it works for you: You send one line and read one reply.
What changes: A night can be corrected, and the usage limit is one number you change when you like.
Who: the owner.
Use case: a night run refuses the owner's typed change from 0 builders to 1.
Flow:
  1. The owner sends a setting line; the reply says old and new value.
  2. A looser safety setting at night changes nothing.
Who can do what: the owner's message changes a setting; an agent changes nothing (#1420).
Created / changed: `settings.json`, git key `trickster.work`.
Ends / cleanup: none.
Settings: none new; `modes.usageCap` (default 85, this clone) is the only usage limit after part B.
Notifications: the reply.
Reuse: `switch-chat.js`, `chatMain` (`lib/chat-hook.js`), `Settings.valueOf` and `resolve`; new: `scripts/settings/typed.js`.
Not included: `unset`, `set --…`, `work --…`, `profile`, other wording.
Open questions: none.

Two PRs: A ships alone; B builds on A.

## Behaviour (part A)

Whole message: `work light|normal|turbo|night` or `set <key> <value>` (`trickster ` optional).

- `set` keeps the case of key and value; the value is one word.
- `set` is silent unless the key is `heavySlots` or starts with `work.` or `modes.`.
- The hook applies only a line that loosens no safety setting, day and night.
- A looser line by day: no hook reply; the command asks as today.
- A looser line while held (night run on, or `awayHold`): refused.
- Night run and Away both on: the Away text comes first.
- Bad key or value: `Not set: <the error of set>`. More than the line: nothing.
- `set modes.usageCap <50-100|off>` passes at any time: a usage limit is no safety check.

**One judge:** new `scripts/settings/typed.js`, `judge(root, words)` returns `pass`, `looser` or `bad`.

- Used by the hook and `hooks/ask-gate.js`.
- The night check lives there; `awayHold` is unchanged.
- The write reaches the whole clone: looser against the worktree's config or the base's is `looser`; an unreadable base too.

**Writers:** `Settings.changeFromChat` and `WM.setProfileFromChat`.

- Both, and `switches.changeFromChat`, pass one helper in `lib/chat-hook.js`: today's `require.main` check.
- Neither reads the agent call log.
- Both wait at most 3 s for the lock: `cloneSettings.update` (`lib/main-checkout.js`) takes the wait, as `switches.changeFromChat` does.
- Lock busy: `Not set: busy. Say it again.`

**Direction:** one `direction` beside each knob's schema, read by `typed.js` and `settings/ready.js` (`RANK`, `strict`, `looser`).

| Direction | Passes | Knobs |
|---|---|---|
| `any` | every value | `builders`, `stories`, `heavy`, `priority`, `heavySlots`, `messageLines`, `recap`, `chatTitles`, `runTokens`, `quietMinutes`, `waitDays`, `until`, `agents.<kind>.most`, `modes.usageCap` |
| moves | only the listed moves | `builderCheck` |
| `down` | earlier or smaller | `specCases`, `specReady`, `staleSpecs`, `wideRun`, `refinement`, `shortLines`, `maxMemory` |
| missing | unchanged only | every other key |

`builderCheck` moves: `none` to `new`, `touched`, `all`; `new` or `related` to `touched`, `all`; `touched` to `all`; `all` to nothing.

Reviewer model or effort: none (weaker weakens a review, stronger costs more).
The `doctor --setup` note on a looser `modes.usageCap` stays as it is.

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

## Part B: one usage limit

Today a phrase such as `night run until 12:00, cap 60` stores a second limit, `cap`, on the `nightRun` entry in `switches.json`.
(`usage-cap-profile-knob.md`). Only the skills `orchestrate/modes.md` and `notice.md` stop at it.

- `modes.usageCap` is the only limit, for every profile, day and night. The day estimate stays.
- The phrase with a cap sets `modes.usageCap` for this clone, through `Settings.changeFromChat`.
- It takes the setting's values: 50-100 or `off`; the comma and `%` stay allowed.
- The value **stays after the night run ends**, until the user changes it.
- Reply, first line: `weekly stop: 85% -> 60% (modes.usageCap). It stays after the night run.` Then the night run line.
- A wrong value sets nothing, no night run either: `Switch not set: modes.usageCap: a whole number from 50 to 100, or off`.
- The limit is written first. If the night run then cannot be written (a busy lock too), the reply says the limit is set and the night run is not.
- The `switch-set` fact no longer carries `cap`. A typed setting writes no fact: its `settings.json` entry has `at` and `by`.
- A phrase without a cap leaves `modes.usageCap` alone.

**An older clone's stored night cap:** ignored after the update, with no migration.
A night value is never copied into the lasting setting.
A night running across the update stops only at `modes.usageCap`; the change entry says so.

## Threat model

Actor: a sloppy agent. Proof: `chatMain` and the whole-message match.

| "Agent types it" | Result |
|---|---|
| `trickster set`/`work` in a shell | as today |
| A shell line naming the hook, or a script calling a writer directly | refused (`fact-guard.js`, `require.main` check) |
| A script starts the hook itself with a made-up message | not stopped, see Known limits |
| Subagent frame, tool result, pasted block with other text | ignored |
| Unmarked scheduled prompt, an app's message, headless session | counts as the user (#1420), see Known limits |

## Known limits

Today an unmarked scheduled prompt, an app's message and a headless session count as the user (#1420).
They can send any line that passes: stricter or harmless settings, more builders and stories, and **a raised usage limit or `off`**.
Nor is a script that starts the hook with a made-up message; no new guard.

## Use cases
- The owner types `set work.builders 1` at night on Light -> Spec value 1
- The owner types `set work.builderCheck none` at night -> Spec value 2
- An agent wants a higher limit -> Spec value 3
- The owner changes the usage limit, also in the night run phrase -> Spec value 5

## User journeys
First and daily:
- 1. night run on 2. `set work.builders 1` 3. a builder starts -> test: typed
- 1. "night run until 12:00 cap 60" 2. the reply says old and new limit -> test: usage-limits
Failure and recovery:
- 1. a looser line is refused 2. "night run off" 3. sent again -> test: typed
- 1. the lock is held 2. `Not set: busy` 3. sent again -> test: typed
- 1. "cap 30" is refused, nothing set 2. sent again with 60 -> test: usage-limits
Another person or machine: none: settings belong to one clone
Leaving and off:
- 1. the night ends 2. the looser line asks as by day -> test: typed
- 1. the night ends 2. the limit stays 3. `set modes.usageCap 85` -> test: usage-limits

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Typed settings and switches at night | 7 |
| B | One usage limit | 3 |

## Spec values
1. "a setting the user types themself works at once during a night run"
2. "one that switches off a safety check stays refused until the night is over"
3. "an agent can do neither" (except an unmarked scheduled prompt, an app's message or a headless session, which count as the user, #1420: see Known limits)
4. "only exact typed lines (work profile, set key value) through the existing chat hook, no new record, no Allow question; looser typed switches are refused at night" (`auto merge on` and `night run` work as today)
5. "make it easier, one general usage cap as setting for any profile, it's like each day the user can change it"

## Touches
**Files and callers:** in `scripts/`.
- A: `settings/typed.js` (new), `hooks/switch-chat.js` (also read by `guided-collab.js`), `hooks/ask-gate.js`, `lib/chat-hook.js`, `lib/config-work.js`, `lib/config.js`, `lib/settings.js`, `lib/switches.js`, `lib/workflow-mode.js`, `settings/ready.js`. Also `skills/orchestrate/modes.md`, `skills/settings/SKILL.md`, `docs/specs/switches-from-chat.md`, `night-run.md`, a `docs/changes/` entry.
- B: `lib/switches.js` (`isNightCap`, `write`, the `nightRun` line, read by `story/orchestrate.js`, `work/cli.js`, `ship/auto-merge.js`), `hooks/switch-chat.js`, `hooks/guided-collab.js` `nightStart`, `story/workflow-map-kinds.js` (night line). Also `skills/orchestrate/modes.md`, `notice.md`, notes in `usage-cap-profile-knob.md`, `night-run.md`, `night-run-stays-normal-not-away.md`, a `docs/changes/` entry.

**Gone or changed:**
- A: looser switches at night, `dashboardStart off` in Away, night refusal text
- B gone: stored night cap, its line half, `never applies` reply, `paused: night cap N% reached`

**Old tests:**

| Test file | Do | What | Part |
|---|---|---|---|
| `test/lib/night-run-rules.test.js` | update | assert the stored `dashboardStart`, not only the text | A |
| `test/unit/switches-from-chat.test.js` | update | `dashboardStart off` now passes in Away | A |
| `test/unit/switch-chat-words.test.js` | update | new phrases | A |
| `test/unit/ask-gate.test.js` | update | refusal text | A |
| `test/unit/usage-limits.test.js` | update | night cap tests become the B journey; the fact test (lines 58-62) is dropped; the setting test stays | B |
| `test/lib/attended-away-rules.test.js` | update | skill texts: no night cap, one `paused:` line | B |
| `test/lib/unattended-prep.test.js` | keep | `cap 150` is still refused | B |

**Lanes:** unit, lib.
**Build items** (failing tests first in each part):

1. Schema directions. 2. `typed.js`. 3. Chat writers. 4. Hook words, replies. 5. Night switches, `awayOk`. 6. `ask-gate`. 7. Docs (A).
8. Phrase sets the limit (`nightStart` same check). 9. Stored night cap removed. 10. Texts, map line, docs (B).

**In flight:** not checked.

## Alternatives and non-goals
- Rejected: the agent's `set` after an owner message (new record of trust); refusing `off` at night; a night limit beside the setting.

## Design probe
Uncovered: none.
General form: one direction per knob, one judge, one limit.
Wins: no need to end a night.
Cost: none new.
Changeability: the knob's schema.
Loop: the typed line opens it, the reply closes it.

## Rollout
No format change or migration; an old pinned copy changes at its update. Undo: revert the PR; the clone setting stays.

## Contract
New chat lines and replies (A); the phrase's `cap` sets `modes.usageCap` (B). Commands and `paused: weekly stop N% reached` are kept.

## Test plan
Journey typed (test/unit/typed-setting-chat.test.js):
  1. Night run on, an agent call logged first, `set work.builders 1` -> 1, reply `0 -> 1` and the ship sentence.
  2. Night run on, `set modes.usageCap 95`, then `off` -> each applied.
  3. Refused at night: `set work.builderCheck none`, `builderCheck` `new -> related`, an unknown knob, `switch localGate off` -> unchanged.
  4. Normal to light at night -> refused; names `specCases`, `specReady`, shows `set work.heavy 1`.
  5. By day a looser line: no reply, unchanged.
  6. Away on (also with a night run on), Away's time over: each its text.
  7. Ignored: `agent_id`, agent frame, other `source`, extra words; a script calling a chat writer is refused.
  8. Lock held: `set work.builders 1` -> `Not set: busy. Say it again.`, unchanged.

Journey usage-limits (test/unit/usage-limits.test.js):
  1. "night run until 12:00, cap 75%" -> `modes.usageCap` 75, reply `85% -> 75%`, the entry has no `cap`; `--limits` prints two lines.
  2. `cap off` -> `weekly stop: off`; a phrase without a cap leaves the limit.
  3. Refused: `cap 30`, `101`, `abc` -> the setting's words, neither written.
  4. A seeded old entry with `cap: 75` -> the night run line has no cap.
  5. "night run off" -> the limit stays.
  6. Lock held: busy line, nothing written; only the night run write busy -> limit set, night run not.

Rules (unit tests): each direction both ways; every `builderCheck` move; the knobs without a direction, listed; `work turbo` with differing `codexNever`; the skills name one limit and the day estimate.
Test files: the two journey files and `test/lib/attended-away-rules.test.js`

## Critique
- 1: only non-loosening lines, no day branch → Spec value 3
- 2: refused `work` names knobs and what passes → Spec value 2
- 3: old test, documents, paths → Spec value 2
- 4: one direction per knob, in the schema → Spec value 2
- 5: three refusal texts, narrower `ask-gate` text → Spec value 2
- 6: `maxMemory` lower passes; usage cap asked → Spec value 5
- 7: 0 builders to more starts self-shipping → Spec value 1
- 8: headless and scheduled exception, #1420 → Spec value 3
- 9: `builderCheck` has allowed moves, not an order → Spec value 2
- 10: two chat writers, one `require.main` helper → Spec value 3
- 11: the exception raises builders, stories, cap too → Spec value 3
- 12: leaf keys compared; `codexNever` can refuse `work turbo` → Spec value 2
- 13: key case, silent keys, Away text first → Spec value 4
- 14: one judge, night check there → Spec value 2
- 15: writers wait 3 s, then busy → Spec value 1
- 16: a script starting the hook is not stopped; no new guard → Spec value 3
- 17: no `cap` in the fact; no fact for a typed setting → Spec value 5
- 18: path of `unattended-prep.test.js` → Spec value 5
- 19: range stays (owner told, no objection); smaller cap, no night run → Spec value 5
Owner: agreed 26-12, values 28b45784, main f47d7d2de

## Open questions
None.

## Status

| State | Work |
|---|---|
| Done | Spec, critique, builder's reads and the owner's usage cap answer; part A is built. Part B's implementation, usage journey and unattended preparation checks pass locally. |
| Open | The combined skill-text check still finds the old usage line in `skills/orchestrate/notice.md`; that line follows after #1467 merges and is outside this job. |
