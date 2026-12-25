<!-- template: spec v4 -->
# Saving a decision while agents work (#1299, #1254)

Feature: the main conversation saves a decision while helper agents work
Targets: none (no screen change)
Goal: a decision is saved on the first try, and a helper agent still cannot save one.
Concepts: problem caller identification; design none known; implementation hook call log matching; code `storyText`, `matches`, `verbTier` in `scripts/story/call-log.js`
Who: the main conversation, several times a session.
Use case: main records the owner's words while an agent runs.

Cause: `storyText` logs no `story log` call except `--kind note`, so `callerAgent` finds no line of main's decision call and takes the nearest agent. The filter came with punch-list notes (commit 8664d623, #1008), which needed only notes logged; decisions were never logged.

Flow:
  1. Main runs `trickster story log <id> --kind decision --source "…" "…"` beside a running agent → the entry is saved.
Who can do what: main conversation and the owner's terminal save a decision; an agent is refused.
Created / changed: `hook-calls.jsonl` also holds decision calls.
Ends / cleanup: the log keeps its last lines as today.
Settings: none
Notifications: none
Reuse: `call-log.js:storyText`, `:matches` (log branch), `:verbTier`, `:everyCall`, `call-split.js:splitCalls`; no new module.
Not included: other `story log` kinds; an agent that replays the identical words through a script.
Open questions: none open; see `## Status`.

## Use cases
- Main saves a decision while an agent works → Spec value 1
- An agent tries to save a decision → Spec value 2

## User journeys
First and daily:
- 1. An agent runs. 2. Main saves a decision. 3. It is in the story's log. → test: decision beside agents
Failure and recovery: the agent's own attempt is refused, nothing written. → test: decision beside agents
Another person or machine: agent and main use the same words in one second, both refused; main types it again. → test: decision beside agents
Leaving and off: none: nothing new to switch off.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | who typed a decision call | 1 to 4 |

## Spec values
1. A `story log … --kind decision` call is logged and matched by its whole words (id, flags, `--source`, `--idea`, text), for punch lists and ordinary stories alike.
2. An agent stays refused, also in the same second.
3. A decision call is kept up to 5000 characters in the log (other calls stay at 300), so it is compared whole.
4. `verbTier` never opens a decision: a cut line is no proof of the owner's words.
5. An agent's line is read both ways (`everyCall` and `splitCalls`), so a quoted text over several lines still matches the agent.

## Touches
**Files and callers**: `scripts/story/call-log.js` `storyText` (caller `scripts/hooks/fact-guard.js`), `matches` and `verbTier` (callers: `callerAgent`, asked by `scripts/story/cli-inbox.js`). The file is 252 lines; the limit is 260.
**Gone or changed**: changed `storyText` result (A): it now holds decision calls.
**Old tests**: none need a change (not tried).
**Lanes**: those `call-log.js` selects (not tried).
**Build items**: 4: filter and cap; `matches`; `verbTier`; agent reading.
**In flight**: no open PR (`gh pr list`, 26-12).

## Alternatives and non-goals
- Log every `story log` kind: more lines, and no other kind is refused to agents.
- Let the verb tier open long decisions: a hidden agent call could change the tail. Rejected.

## Design probe
Uncovered: an identical replay by a script within 30 s of main's line: Not included (it only repeats the owner's words; same limit for every logged verb).
General form: the existing call log.
Wins: decisions are saved during night runs and builds.
Cost: under 1 KB a decision line in a log that is trimmed.
Changeability: the kinds are named in `storyText` and `matches`.
Loop: none: a single command with its answer.

## Rollout
The pinned copy's hook logs decisions only after `trickster update`; until then behaviour is today's. No migration; reverting the commit undoes it.

## Contract
Kept: CLI flags, refusal messages, log line shape.

## Test plan
Journey decision beside agents (`test/story/decision-caller.test.js`), real hook and CLI, an agent's call logged just before:
  1. Main saves a decision: short, over 300 characters, multi-line, PowerShell here-string, with `--idea`, id as `#5` → each saved.
  2. Refused, nothing written (replay list):
     - agent alone, typed or inside `bash -c "…"`;
     - agent's script whose call is not logged, main typed nothing;
     - main line older than 30 s;
     - main typed one decision, a hidden call differs in text, `--source`, id or `--idea`;
     - main's long decision, a hidden call with the same first 300 characters and another tail;
     - `TRICKSTER_AGENT` set.
  3. Race: agent and main, same words, within one second, either order, also multi-line → both refused. Agent 5 s after main with the same typed words → refused.
  4. Cleanup: none: nothing new is created.
Rules (unit tests): `storyText` returns null for an echoed or grepped decision call; a note on an ordinary story is still not logged.
Test files: `test/story/decision-caller.test.js`

## Status
Done: spec. Next: critic, then failing tests. Build items: 4.
Recommended options taken (owner asleep): (1) cap 5000 characters for decision calls; (2) no verb tier for decisions; (3) no extra refusal in `fact-guard.js`: the CLI's refusal is the gate (add one if the critic finds a path past it).
