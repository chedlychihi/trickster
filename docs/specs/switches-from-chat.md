<!-- template: spec v4 -->
# Owner switches from chat (#998)

Goal: the owner sets every owner switch with one chat message, as Look OK and lane approval work, and the shell verb works in the owner's own terminal tab.

## Root cause
`trickster switch autoMerge on` typed by the owner is refused: `switches.change` asks `callerAgent(dir, now, ["switch"], Infinity)`
(`scripts/story/call-log.js`). No logged call ever matches `["switch"]` (the log keeps only story, traps and work text), so the
check falls to "any agent call in the last 200 logged calls". The owner's session always has agent calls in that log, so it
refuses. The no-CLAUDECODE escape (line 95) holds only where that variable is unset; a terminal tab opened inside Claude Code
inherits it, so the owner is refused there too. The log says "an agent ran something lately", never "an agent runs this call".

## Behaviour
1. A whole owner message (no other words) is read by a UserPromptSubmit hook `scripts/hooks/switch-chat.js`, as `lane-ok-chat.js`.
   `auto merge on|off` is an alias of `switch autoMerge on|off` (one parser, one path); `night run until HH:MM` / `night run off`
   set `nightRun`; `switch <name> <value>` sets any row of `SWITCHES`, value by `parseValue`; `switch <name> clear` is `--clear`.
   HH:MM is 24 h only (no `pm`). Case ignored, one final `.` or `!` ignored. A non-row name such as `heavySlots` answers
   `heavySlots is a config key, not a switch`; a `NOT_SWITCHABLE` gate or unknown name answers one line; nothing changes.
2. The chat path is a separate function `changeFromChat(root, args)` in `scripts/lib/switches.js`, reached only by the hook (it
   checks `require.main` is `switch-chat.js`); `change` gets no `proof` parameter, so an agent script requiring the module has no way in.
3. The answer mirrors `scripts/switch/cli.js` lines 30-31: `auto merge: on`, then `looser: <text>. Restore with trickster switch autoMerge --clear`
   (`stricter:` for a stricter row, as the verb prints). It goes to the model as `additionalContext`, which relays it to the
   owner. A busy lock answers `Switch not set: busy. Say it again.`
4. Proof is as for Look OK: a string prompt, not an agent frame (`notTheUser`), no `agent_id`, the whole message the words. Agent,
   loop, scheduled or hook-fed text with the words changes nothing and prints nothing.
5. Away: the loosening direction is held in Away (message `Nothing set: Away holds ...`, as lane approval); `auto merge off`,
   `night run off`, `clear`, `dashboardStart off` and stricter rows pass. A night run holds the same direction (#1417,
   [typed-setting-at-night.md](typed-setting-at-night.md)), which also adds typed `set <key> <value>` and `work <profile>`. `away-merge.js:23` and the refusal text at `switches.js:136` now name chat and the owner's terminal.
6. The shell verb refuses a subagent as today and works in the owner's own terminal tab. The TTY rule lives once in `callerAgent`:
   `cli.js` passes `isTTY` (stdin and stdout) as an argument, never read from an env var (a test injects it). With `isTTY` and no
   `TRICKSTER_AGENT` mark, no agent is returned, whatever the log holds; a `TRICKSTER_AGENT` mark always wins. `work`, `switch` and
   `profile --ci` callers all gain it. Accepted limits: an agent using Start-Process, winpty, `script` or node-pty gets a terminal.
7. The refusal text says chat is the sure way (`type "auto merge on" in chat`), with the terminal as the second way; mintty and a
   `!` shell command do not give a TTY and stay refused.
8. `fact-guard` refuses shell calls that run or feed `switch-chat`; plain readers pass under
   [exact-guards.md, part D](exact-guards.md#fix). `*trickster* hook switch-chat*` joins the ask rules (a `REPAIRS` step
   adds it to existing installs). `switches.json` stays unwritable by agents (fact-guard, trust-guard, `SWITCH_DENY`). The fact gets `via: chat`.

Threat model: a sloppy or over-eager agent; classes: fed hook input, agent frame, scheduled prompt, a shell call of the hook, an
edited `switches.json`, an agent script calling the library. Note, out of scope: `lanes/approval.js` `record` (lane approval) has
the same hole, a script that requires it; file a follow-up, not here.

## Use cases
- The owner types `auto merge on` in chat before leaving → Spec value 1
- The owner starts a night run with `night run until 12:00`; at noon it lapses → Spec value 1
- The owner sets `switch behindOk off` for one row → Spec value 3
- An agent report or a task notice says "auto merge on" → Spec value 2
- The owner runs `trickster switch autoMerge on` in a terminal tab inside Claude Code → Spec value 2

## User journeys
First and daily:
- chat `auto merge on`; the hook says what changed; `trickster switch` lists it set; the next `merge --auto` obeys. → test: switches-from-chat
Failure and recovery:
- `switch autoMerge maybe` or `switch secretScan off`: one line, nothing changes; the owner types it right. → test: switches-from-chat
Another person or machine:
- the state stays in each clone's trust folder; the hook sets the clone of the session's project. → test: switches-from-chat
Leaving and off:
- `auto merge off`, `night run off` or `switch <name> clear` restores the default; a night run lapses by itself. → test: switches-from-chat

## Spec values
1. One whole chat message of the owner sets one switch.
2. Only the owner's own typed message or own terminal counts; an agent cannot forge either.
3. Every row of `SWITCHES` is reachable by the general phrase, and no gate outside the table.

## Touches
**Files and callers:** a new scripts/hooks/switch-chat.js, hooks/hooks.json, scripts/lib/switches.js (`changeFromChat`, refusal text),
scripts/story/call-log.js (`callerAgent` TTY rule; callers scripts/work/cli.js, scripts/profile/cli.js, scripts/switch/cli.js, rtk.js),
scripts/ship/away-merge.js, scripts/hooks/fact-guard.js, trust-guard.js, scripts/install/plugin-settings.js, scripts/lib/migrations.js
(`REPAIRS`), skills setup and update, docs/changes entry, docs/specs/local-gate-switch.md (Status).
**Old tests:** test/phase1-hooks.test.js:77 (the UserPromptSubmit list), test/lane-approval-chat-guards.test.js:23 (the order assert),
test/local-gate-switch-*.test.js (refusal text), test/setup-install-deny.test.js.
**New tests:** test/journeys/switches-from-chat.test.js, switches-from-chat-guards.test.js, a hooks words test, and a shared helper.
**Lanes:** the lane edit in `trickster.config.json` and the new tests go in the same commit; `trickster lanes --unapproved` is
needed after that edit. **Build items:** 3.
**Reuse:** `look-ok-chat.js`, `lane-ok-chat.js`, `notTheUser`, `parseValue`, `switchLine`, `change`'s locked writer.

## Alternatives and non-goals
Fixing the call-log window (match a logged `switch` call): rejected, the log never held switch text and agents' shells could
still race it. Ask rule only (an Allow tap): rejected, the owner wants chat. Non-goals: heavySlots (a config key), the
gates in `NOT_SWITCHABLE`, agents setting anything.

## Design probe
Uncovered: the typed words are ambiguous in a normal sentence ("auto merge on" inside prose): only a whole message counts.
General form: the owner's own whole message is the proof of any owner decision, whatever the table adds later.
Wins: a new switch row needs no new phrase, no hook change.
Cost: one more hook on each prompt, silent unless the words match; the general phrase must stay in step with `SWITCHES`.
Changeability: the phrases are three patterns; the row list comes from the table.

## Rollout
New installs get the hook and rule; existing ones through a `REPAIRS` step for the new ask rule. No state format change.

## Contract
Chat words `auto merge on|off`, `night run until HH:MM|off`, `switch <name> <value>|clear`; the verb `trickster switch`.

## Test plan
Journey switches-from-chat (`test/journeys/switches-from-chat.test.js`): each phrase sets and answers the verb's lines; alias dedupe; bad value, unknown name, `heavySlots` and a
gate change nothing; Away holds a loosening and passes a stricter one; a busy lock says "say it again". Guards file: agent frame,
`agent_id`, extra words, a shell call of the hook, a script requiring the module, edited `switches.json`. The verb with injected
`isTTY` true sets despite a logged agent call; `TRICKSTER_AGENT` with a TTY, and no TTY plus an agent call, refuse; the refusal names chat.
Accepted limit (owner decision, night 17-12): a scheduled or loop prompt the payload does not mark counts as typed, as in look-ok-in-chat.md value 11.

## Critique
- 1 taken: a separate `changeFromChat`, hook-only; the `record` hole noted as out of scope.
- 2 taken: `isTTY` passed by cli.js, injected in tests, never an env var; a mark wins; pty tools are accepted limits.
- 3 taken: refusal says chat is the sure way; mintty and `!` shell limits named.
- 4 taken: the TTY rule once in `callerAgent`; `work`, `switch`, `profile --ci` listed.
- 5 taken: one answer format as `switch/cli.js`, alias dedupe, config-key answer, 24 h time, `clear`, busy text, `additionalContext`.
- 6 taken: Away holds the loosening direction only; both texts updated.
- 7 taken: test files, lane commit, old tests, docs/changes entry and `lanes --unapproved` named.
- 8 taken: stale #972 line dropped; rollout names new installs and a `REPAIRS` step.
Owner: recommended answers, unattended 17-12, values 865163a9, main f3365794e
## Status
Draft. Open questions with recommended answers in the hand-off. Build items: (1) `changeFromChat` and the `callerAgent` TTY rule, (2) the hook and
its guards, (3) skills text and the old tests.
Tests first: commit "Tests first: owner switches from chat (#998) (failing)" (21 failing).

> Note (#1072, docs/specs/night-run.md): a night is a kind of Away with a longer timer (knob until, 12:00) and a weekly cap; the start asks "auto merge on?"; the typed autoMerge and nightRun words pass in Away; this spec's older text on night, 08:00 and holding every switch in Away is replaced by that spec.
