<!-- template: spec v4 -->
# Saving a decision while agents work (#1299, #1254)

Feature: the main conversation saves a decision while helper agents work
Targets: none (no screen change)
Goal: a decision is saved on the first try, and a helper agent still cannot save one.
Concepts: problem caller identification; design none known; implementation hook call log matching; code `storyText`, `matches`, `verbTier` in `scripts/story/call-log.js`, `refusal` in `scripts/hooks/fact-guard.js`
Who: the main conversation, several times a session.
Use case: main records the owner's words while an agent runs.
Threat model: a sloppy agent, not a hostile one; test: typed, delayed, hidden in a script, same words as main, cut text.

Cause: `storyText` logs no `story log` call except a punch-list `--kind note`, so `callerAgent` finds no line of main's decision call and takes the nearest agent. The filter came with punch-list notes (commit 8664d623, #1008), which needed only those logged; decisions were never logged. The CLI refuses a punch-list note from everyone (`cli-inbox.js`), so the note path decides nothing now.

Flow:
  1. Main runs `trickster story log <id> --kind decision --source "…" "…"` beside a running agent → the entry is saved.
Who can do what: main conversation and the owner's terminal save a decision; an agent is refused.
Created / changed: the hook's call log holds decision calls instead of punch-list note calls.
Ends / cleanup: the log keeps its last lines as today.
Settings: none
Notifications: none
Reuse: `call-log.js:storyText`, `:matches` (log branch), `:verbTier`; `fact-guard.js:refusal`; no new module.
Not included: a decision built with `$(…)` or variables; other `story log` kinds; an agent that replays the identical words through a script.
Open questions: none open; see `## Status`.

## Use cases
- Main saves a decision while an agent works → Spec value 1
- An agent tries to save a decision → Spec value 2

## User journeys
First and daily:
- 1. An agent runs. 2. Main saves a decision. 3. It is in the story's log. → test: decision beside agents
Failure and recovery: the agent's own attempt is refused, nothing written. → test: decision beside agents
Another person or machine: agent and main use the same words; the agent is refused at the hook. → test: decision beside agents
Leaving and off: none: nothing new to switch off.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | who typed a decision call | 4 |

## Spec values
1. The logged `story log` call is the `--kind decision` one (id, flags, `--source`, `--idea`, text), matched by its whole words. It replaces the punch-list note path; `verbTier` no longer covers `log`, so a cut line never opens a decision.
2. A typed `story log … --kind decision` of a subagent is refused at the hook, also after `sleep 40;`. A hidden one (a script) falls to the window rule. Limit: the hook reads line by line, so a line end, `;`, `&` or `|` in the text before `--kind` also falls back to the window rule.
3. Main's decision line is kept up to 5000 characters, so it is compared whole; an agent's lines stay at 300.
4. Main's forms that work: quoted text, multi-line text, a here-string typed directly in the call. A `\r` counts as a space.

## Touches
**Files and callers**: `scripts/story/call-log.js` `storyText` (caller `scripts/hooks/fact-guard.js:155`), `matches` and `TIER_VERBS` (callers: `callerAgent`, asked by `scripts/story/cli-inbox.js`); `scripts/hooks/fact-guard.js` `refusal`, one line beside `:70`. `call-log.js` is 252 lines; the limit is 260.
**Gone or changed**: changed the parameter `punch = () => true` (gone, with the logging of punch-list note calls) (A); changed `TIER_VERBS` (A).
**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/story/story-caller-verbs.test.js` | update | line 9: the `log` call becomes `--kind decision`, the cheapest regression test; line 27 arguments | A |
| `test/story/gaps-run-22-12.test.js` | update | `storyText` arguments | A |
| `test/unit/gaps-run-21-12.test.js` | update | `storyText` arguments | A |
| `test/merge/merge-caller.test.js` | update | `storyText` arguments | A |
| `test/story/story-facts-by-tool.test.js` | update | `storyText` arguments | A |
| `test/story/list-notes-guards.test.js` | update | `storyText` arguments | A |
| `test/story/lows.test.js` | update | `storyText` arguments | A |

**Lanes**: those the files select (not tried).
**Build items**: 4: `storyText` (decision, no `punch`, `\r`, cap); `matches`; `TIER_VERBS`; hook refusal.
**In flight**: no open PR (`gh pr list`, 26-12). Open story #1224 (Inbox, no branch) is about the same call log; this spec lands first.

## Alternatives and non-goals
- Read an agent's line both ways in `storyText`: covers only the window; the hook refusal does not depend on time.
- Log every `story log` kind: more lines, and no other kind is refused to agents.

## Design probe
Uncovered: an identical replay by a script within 30 s of main's line: Not included (it only repeats the owner's words; same limit for every logged verb).
General form: the existing call log and hook refusal.
Wins: decisions are saved during night runs and builds.
Cost: up to 5 KB for one of main's decision lines, in a log trimmed to its last lines.
Changeability: the kind is named in `storyText`, `matches` and `refusal`.
Loop: none: a single command with its answer.

## Rollout
The pinned copy's hook logs decisions and refuses an agent's only after `trickster update`; until then behaviour is today's. No migration; reverting the commit undoes it.

## Contract
Added: one hook refusal line. Kept: CLI flags, CLI refusal messages, log line shape.

## Test plan
Journey decision beside agents (`test/story/decision-caller.test.js`), real hook and CLI, an agent's call logged just before:
  1. Main saves a decision: short, over 300 characters, multi-line, with CRLF, direct PowerShell here-string, with `--idea`, id as `#5` → each saved.
  2. Refused, nothing written:
     - typed by an agent: plain, after `sleep 40;`, inside `bash -c "…"`, same words as main;
     - hidden in a script, main typed nothing;
     - hidden, main line older than 30 s;
     - hidden, differs from main's in text, `--source`, id or `--idea`;
     - hidden, the same first 300 characters as main's long decision and another tail;
     - `TRICKSTER_AGENT` set.
  3. Race: agent's typed call and main's, same words, same second → the agent is refused at the hook.
  4. Cleanup: none: nothing new is created.
Rules (unit tests): `storyText` returns null for an echoed or grepped decision call and for a note; main's line over 5000 characters is marked cut and opens nothing.
Test files: `test/story/decision-caller.test.js`

## Critique
Critic: spec-reviewer 26-12 at 38a86f01, 5 findings
- 1: → Spec value 2: a hook refusal replaces reading the agent's line both ways.
- 2: → Spec value 1: the note path is replaced, not added to.
- 3: → Spec value 1: `story-caller-verbs.test.js` is updated to a decision call.
- 4: → Spec value 4: the working forms are named, `\r` is a space.
- 5: → Spec value 3: the 5000 cap is for main's lines only.
Owner: recommended answers, unattended 26-12, values cf2e54e4, main 9fc70490c

## Status
Done: spec, critic findings taken, tests first: b283147b. Next: build. Build items: 4.
Recommended options taken (owner asleep): 5000 characters for main's decision lines; no verb tier for decisions.
