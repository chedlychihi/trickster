<!-- template: spec v4 -->
# Agent mark: owner commands know who calls (#756 part 1)

Goal: an owner-only command run by the main conversation is never refused because a subagent ran nearby.

## Problem
A trickster command cannot tell who started it, so `callerAgent` (scripts/story/call-log.js) looks for the call's own
text in the hook's call log and else refuses when any agent call sits in the window. `switch` and `profile` use an
endless window (any agent in the last 200 calls), `switch` text is never logged, and a shell variable in a command
breaks the text match. During a batch the owner retypes chat phrases and pastes commands by hand (19-12: night run,
sweep apply).

## Threat model
A sloppy agent, not an attacker (trust model 05-12). The owner's proof stays the Allow tap (`ask` rules) and the
owner's chat phrases. The mark proves who called, not consent. A subagent that removes its own mark
(`unset`, `Remove-Item Env:`, `TRICKSTER_AGENT=` in its command) is refused by fact-guard before it runs. Bug classes
tested: an agent call without the hook's mark, an agent clearing it, a main-conversation call with agents running,
a nested shell, a command with a variable.

## Behaviour
1. The PreToolUse hook (fact-guard) rewrites every Bash and PowerShell call that carries `agent_id` so the command runs
   with `TRICKSTER_AGENT=<agent name>` (`updatedInput`; bash `export TRICKSTER_AGENT=…;` before the command, PowerShell
   `$env:TRICKSTER_AGENT='…';`). A main-conversation call is never rewritten.
2. Every owner-only check reads one place: `callerOf()` = `TRICKSTER_AGENT` or null. The callers of `callerAgent`
   (switches.js, profile/cli.js, work/cli.js, story/cli.js, traps.js, lanes-cli.js, rtk.js, away-merge.js) use it;
   the window and text matching are removed; the call log stays for verdicts and the story-write record.
3. A subagent command that names `TRICKSTER_AGENT` (set, unset, clear) is refused by fact-guard:
   `an agent cannot change its own mark`.
4. If the hook cannot rewrite (an old Claude Code without `updatedInput`): fact-guard refuses the subagent's
   owner-only verbs by text as today and says so once at session start; nothing silently passes.
5. Refusal texts name the cause: `refused for an agent (<name>): the owner runs this` — never "an agent call is in
   the log".

## Use cases
- The owner's main conversation runs `trickster story sweep apply <file>` while three agents work: it applies → Spec value 1
- A builder runs `trickster switch autoMerge on`: refused, naming it → Spec value 2
- A reviewer runs `unset TRICKSTER_AGENT; trickster profile quick`: refused → Spec value 3
- A command with `$s/file` from the main conversation: runs (no text match needed) → Spec value 1

## User journeys
First and daily:
- main conversation runs owner commands during a batch; each needs only the Allow tap. → test: agent-mark
Failure and recovery:
- an agent's owner-only call is refused with its name; the main conversation runs it. → test: agent-mark
Another person or machine:
- the mark lives in one call's environment; nothing shared between clones. → test: agent-mark
Leaving and off:
- no switch: the mark is how trickster tells callers apart; an old Claude Code falls back per value 4. → test: agent-mark

## Spec values
1. The main conversation is never refused for agents running nearby. 2. A marked agent is always refused for owner-only
commands. 3. An agent cannot clear its mark. 4. No rewrite support: refuse by text, said once. 5. Refusals name the agent.

## Touches
**Files and callers:** `scripts/hooks/fact-guard.js` (rewrite and mark guard), `scripts/story/call-log.js`
(`callerOf`, window code removed), the callers in value 2, `scripts/story/orchestrate.js` (fallback line).
**Old tests:** test/journeys/story-facts-by-tool.test.js, switch, profile, work, traps, lanes tests (window cases
become mark cases). **Lanes:** a guard: risky route. **Reuse:** the existing `TRICKSTER_AGENT` reads ("a mark wins").

## Alternatives and non-goals
Log every owner verb's text: rejected by the owner (19-12), keeps the window and the variable problem. Chat phrases per
command: rejected, the owner retypes. Non-goals: the wider #756 audit (later parts), verdict callers (they keep the log).

## Design probe
Uncovered: a subagent's child process started outside a shell call (none today).
General form: one caller mark set by the hook, read in one function.
Wins: no retyped phrases, no pasted commands, no window.
Cost: a hook rewrite and one function; the log matching code goes.
Changeability: a new owner-only verb calls `callerOf()`.

## Rollout
Next trickster version; hooks update with the plugin. No state change.

## Contract
Env value `TRICKSTER_AGENT`; refusal text `refused for an agent (<name>): the owner runs this`.

## Test plan
Journey agent-mark (`test/journeys/agent-mark.test.js`), fake hook payloads with and without `agent_id`, temp state
folders with spaces and non-ASCII letters: the hook's updatedInput carries the mark for bash and PowerShell; a
subagent payload naming TRICKSTER_AGENT is refused; switch, profile, work, sweep apply and traps flush run for the
main conversation with agent calls in the log and refuse with the mark; a variable in the command changes nothing;
no-rewrite fallback refuses by text.

## Status
19-12: owner Q&A: the hook marks subagent calls; variables need no match; part 1 of #756. Next: critic, tests first.
