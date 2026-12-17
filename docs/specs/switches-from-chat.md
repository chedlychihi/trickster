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
1. A whole owner message (no other words) is read by a UserPromptSubmit hook `scripts/hooks/switch-chat.js`, as `lane-ok-chat.js`:
   - `auto merge on|off` sets `autoMerge`;
   - `night run until HH:MM` sets `nightRun` to that time; `night run off` sets it off;
   - `switch <name> <value>` sets any row of `SWITCHES` (`scripts/lib/switches.js`), value parsed by `parseValue`;
     `switch <name> clear` sets the default. Case ignored, one final `.` or `!` ignored.
2. The hook calls `change` with an owner proof (`proof: "chat"`) instead of the call-log check, then prints one line:
   `Switch autoMerge: off -> on (the session merges a green, approved PR by itself ...)` (the row's `looser` text when it
   loosens, as `trickster switch` prints). A bad name or value says what is accepted (`parseValue` text); nothing changes.
3. Proof is as for Look OK: a string prompt, not an agent frame (`notTheUser`), no `agent_id`, the whole message the words. An
   agent report, loop, scheduled or hook-fed text with the words changes nothing and prints nothing.
4. The shell verb `trickster switch <name> <value>` keeps refusing a subagent (`TRICKSTER_AGENT`, an agent-marked call) and works
   in the owner's own terminal tab. The caller is checked at the call, not by the log: a shell with an interactive terminal
   (stdin and stdout are a TTY) is the owner's; an agent's shell call has no terminal. No TTY and a logged agent call refuses as today.
5. The refusal text names both ways: `type the words in chat (e.g. "auto merge on") or run it in your own terminal`.
6. `fact-guard` refuses any shell call naming `switch-chat` (main session included); `*trickster* hook switch-chat*` joins the
   ask rules. `switches.json` stays unwritable by agents (fact-guard, trust-guard, `SWITCH_DENY`), unchanged.
7. The switch-set fact is written as today (`by: owner`); the hook adds `via: chat`. Not-switchable gates (`NOT_SWITCHABLE`) are never
   accepted by `switch <name>`: unknown name, one line. Away holds nothing: a switch is the owner's call in any mode.

Threat model: a sloppy or over-eager agent; classes: fed hook input, agent frame, scheduled prompt, a shell call of the hook, an
edited `switches.json`, a pseudo-terminal made by an agent (accepted limit, below).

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
**Files and callers:** a new scripts/hooks/switch-chat.js, hooks/hooks.json, scripts/lib/switches.js (`change` takes the proof,
the TTY check, the refusal text), scripts/switch/cli.js (or where the verb lives), scripts/hooks/fact-guard.js, trust-guard.js,
scripts/install/plugin-settings.js, skills setup and update (one line on the words), docs/specs/local-gate-switch.md (Status).
**Old tests:** test/local-gate-switch-*.test.js (the refusal text), test/phase1-hooks.test.js (the UserPromptSubmit list),
test/setup-install-deny.test.js.
**Lanes:** the new test joins lane `unit`; old ones select `unit` and `install`. **Build items:** 3.
**In flight:** #972 shares hooks.json and the guards.
**Reuse:** `look-ok-chat.js`, `lane-ok-chat.js`, `notTheUser`, `parseValue`, `change`, `switchLine`.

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
Next trickster version; no config or state format change (`switches.json` as today, `via` only in the fact).

## Contract
Chat words `auto merge on|off`, `night run until HH:MM|off`, `switch <name> <value>|clear`; the verb `trickster switch`.

## Test plan
Journey switches-from-chat (`test/journeys/switches-from-chat.test.js`): each phrase sets and answers one line; a bad value, an
unknown name and a not-switchable gate change nothing; agent frame, `agent_id`, extra words and a shell call of the hook change
nothing; the verb with a logged agent call and a TTY sets, with `TRICKSTER_AGENT` or no TTY plus an agent call refuses; the
refusal text names chat. Accepted limit (owner decision, night 17-12): a scheduled or loop prompt the payload does not mark
counts as typed, as in look-ok-in-chat.md value 11; an agent that builds a pseudo-terminal passes the TTY check (sloppy-agent model).

## Critique
(the orchestrator's critic fills this)

## Status
Draft. Open questions with recommended answers in the hand-off. Build items: (1) `change` proof and TTY check, (2) the hook and
its guards, (3) skills text and the old tests.
