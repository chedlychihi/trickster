<!-- template: spec v4 -->
# Question round on request (#1213)

Feature: the user asks for the open questions at any time and answers them; an answered one is not asked again.
Targets: none (no screen change).
Threat model: a sloppy agent, never a hostile one. Bug classes: a false "No questions left", a gate answered by a tap, an answer kept only in chat.
Goal: no skipped or buried question; the user can always tell what still waits on them.
Who: the user and the main conversation. Notifications: none new. Settings: none.
Reuse: `QUESTION_ROUND` (`guided-collab.js`), `needsLines`, the waits of `story orchestrate`, today's closing commands.
Not included: a button on the dashboard or above the message box; a new command; a saved list of chat questions; questions from earlier conversations that are on no list.

## Use cases
- Types `/questions`, "question round" or "what do you still need from me" → Spec value 1
- Skipped a question earlier and wants it back → Spec value 2
- Answered once and does not want it again → Spec value 3
- Has nothing open → Spec value 1
- Comes back after a night run or Away → Spec value 4

## User journeys
First and daily:
- 1. The user types `/questions` 2. four questions, most urgent first 3. answers 4. each is recorded, the next four follow. → test: round-text
- 1. A proposal is answered 2. `/questions` later 3. it is not asked. → test: answered-proposal
Failure and recovery:
- 1. A question is left unanswered 2. the next round asks it. → test: round-text
Another person or machine:
- 1. A new conversation 2. `/questions` reads the list, so Needs you questions are there; chat-only ones are not. → test: round-text
Leaving and off:
- 1. A night run ends 2. the first message brings the same round, then what comes next. → test: night-over-questions

## Spec values
1. **One skill, `questions`.** Sources: questions asked in this conversation and not answered; all `needs` of `story status --json`; "Waits to ask" of `story orchestrate`.
   - Asked with the question tool, up to 4 at a time, each standing alone, the recommended answer first.
   - Nothing open: the whole answer is `No questions left`. A source that cannot be read is named instead, never "none".
2. **What counts.** Order: what stops a running agent or a blocker, then merges and looks, holds, other needs lines and notes, proposals.
   - Left out: answered, outdated (merged, done, settled later in chat), the same question twice, and lines only an agent can act on (`low`, `red`).
3. **An answer closes its source** in the same turn:

| Source | Closed by |
|---|---|
| Question step | `story step answer <id>.<n> "<answer>"` |
| Other needs line | decision log entry, then `story set <id> --needs none` once no other line is left |
| Note | `story status need done <n>` |
| Hold | `story hold <id> --still-true` or `story resume <id>` |
| Proposals of a story | each decided, then `story log <id> --kind decision --source answer "<what>"` |
| Merge | yes: the normal merge; not now: `story hold <id> "<answer>" --ask` |
| Open line of a merged story | `story tick` or `story step drop` |
| Look | only the user's typed `Look OK #<id>`: the question says so; a tap records nothing |
| Chat only | the answer itself |

   - Proposals have no closed state today. New: one function counts those logged after the story's last `decision` with source `answer`; Needs you, the dashboard and the session-start count use it.
4. **One way.** `QUESTION_ROUND` and `modes.md` say "run skill `questions`, then what comes next" instead of describing the round. When they fire stays as today.

## Touches
**Files and callers**: new `skills/questions/SKILL.md`; `skills/skills/SKILL.md` (table row), `skills/orchestrate/modes.md`, `scripts/hooks/guided-collab.js`, `scripts/story/{needs-you,orchestrate}.js`, `scripts/dashboard/needs.js`.
**Size**: new name and description at most 70 characters (`Use when asked /questions, a question round or what you need.`); 83 are free (6371 of 6454). If another merge takes them first, shorten the description of `windows-shell`. No ceiling is raised.
**Gone or changed**: the text of `QUESTION_ROUND`; the round's wording in `modes.md`; the proposals count after a `decision` with source `answer`; the list of core skills.
**Old tests** (searched in `test/`):

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/lib/night-over-questions.test.js` | update | match the skill's name in the hook text and `modes.md` | A |
| `test/docs/phase4b-docs.test.js` | update | `SKILLS` gets `questions` | A |
| `test/lib/one-away-mode.test.js`, `test/docs/assess-skill.test.js`, `test/unit/budgets.test.js` | keep | unchanged text, table, ceiling | A |
| `test/dashboard/dashboard-needs.test.js`, `test/story/status-view.test.js` | keep | unanswered proposals count as before | A |

**Lanes**: story, unit, docs, dashboard. **Build items**: 3. **Route**: normal.
**In flight**: #1208 changes `orchestrate` texts and may add description characters.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The skill; night and Away point to it; answered proposals close | 3 |

## Alternatives and non-goals

| Taken | Tune what exists | Another way | Drop it |
|---|---|---|---|
| A small skill | more text in the hook: no `/questions` | a CLI command: cannot see the chat or ask | the user asks freely: what was skipped stays lost |
| Proposals closed by a decision entry | today's entry, one source word | a flag per proposal: new command | asked again every round |
| Night round calls the skill | copy the rules into the hook: two ways | the skill quotes the hook: text in code | two rounds drift apart |

## Design probe
Relies on it: Yes: the night and Away round use it. A missed line stays in Needs you.
Uncovered: A chat question lost by compaction or a new conversation is found only if it is on the list.
General form: Every open wait has a source and a way to close it; a new Needs you kind adds a row to the table.
Wins: Today's round would repeat an answered proposal until its story is done.
Loop: A question asked or a Needs you line opens it; the closing write of value 3 ends it; the user sees it stay in Needs you and in the next round.
Cost: No new agent or setting; about 70 characters in every session.
Changeability: Order and closing commands are in one skill file.

## Rollout
- No format or config step; old proposals stay open until answered once. Undo: revert the PR.

## Contract
- New: skill `questions`; `decision` source `answer` closes a story's earlier proposals.
- Changed: the hook's round text.
- Unchanged: Look OK, merge gates, when the round starts.

## Test plan
Journey answered-proposal (`test/story/questions-round.test.js`):
  1. Two proposals → Needs you counts 2; a decision with source `answer` → no line, also on the dashboard.
  2. A later proposal → counts 1. A decision with another source → still counted.
Journey round-text (same file):
  1. The skill names phrases, sources, 4 at a time, `No questions left`, closing commands, typed Look OK.
Journey night-over-questions (existing): the hook and `modes.md` name skill `questions`.
Test files: `test/story/questions-round.test.js`, `test/lib/night-over-questions.test.js`

## Critique

## Status
- 23-12: draft. Next: critic, Q&A.
