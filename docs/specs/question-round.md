<!-- template: spec v4 -->
# Question round on request (#1213)

Feature: the user asks for the open questions at any time and answers them; an answered one is not asked again.
Targets: none (no screen change).
Threat model: a sloppy agent, never a hostile one. Bug classes: a false "No questions left", a gate answered by a tap, an answer kept only in chat.
Goal: no skipped or buried question; the user can always tell what still waits on them.
Who: the user and the main conversation. Notifications: none new. Settings: none.
Reuse: `QUESTION_ROUND` (`guided-collab.js`), `needsLines`, `waits.due`, today's closing commands.
Not included: a button on the dashboard or above the message box; a new command; a saved list of chat questions; questions from earlier conversations that are on no list.

## Use cases
- Types `/questions`, "question round" or "what do you still need from me" → Spec value 1
- Skipped a question earlier and wants it back → Spec value 2
- Answered once and does not want it again → Spec value 3
- Has nothing open → Spec value 1
- Comes back after a night run or Away → Spec value 4
- Wants to say what a night is for before it starts → Spec value 5
- Wants finished work merged through the night, not piled up at the end → Spec value 5

## User journeys
First and daily:
- 1. The user types `/questions` 2. four questions, most urgent first 3. answers 4. each is recorded, the next four follow. → test: round-text
- 1. A proposal is answered 2. `/questions` later 3. it is not asked. → test: answered-proposal
- 1. The user says a night is coming 2. one round: focus, how much, until when, what if it is done early 3. specs are prepared, open points in one round 4. the night only builds. → test: night-start
Failure and recovery:
- 1. The user types the night phrase with nothing prepared and leaves 2. the night takes the recommended answers, starts with what is ready, names what is not. → test: night-start
- 1. A question is left unanswered 2. the next round asks it. → test: round-text
Another person or machine:
- 1. A new conversation 2. `/questions` reads the list, so Needs you questions are there; chat-only ones are not. → test: round-text
Leaving and off:
- 1. A night run ends 2. the first message brings the same round, then what comes next. → test: night-over-questions

## Spec values
1. **One skill, `questions`.** Sources: questions asked in this conversation and not answered; `needs` and the new `waits` of `story status --json`.
   - `waits`: the due holds from the pure `waits.due`, also in Away. `story orchestrate` is never called for it: it takes a lock, fetches and may clean up.
   - The list only names the stories (a count, or a line cut at 100 characters): the full text is read with `story show <id> --full` and `story log <id>` before asking.
   - Asked with the question tool, up to 4 at a time, each standing alone, the recommended answer first.
   - Nothing open: the whole answer is `No questions left`. A source that cannot be read is named instead, never "none".
2. **What counts.** Order: what stops a running agent or a blocker, then merges and looks, holds, other needs lines and notes, proposals.
   - Left out: answered, the same question twice, and lines only an agent can act on (`low`, `red`).
   - Outdated (merged, done, settled later in chat): not asked, but closed by its row of value 3 with the reason, so no later round finds it. Never a round-cap question or a look: those are always asked. Closing records what happened or what the user said, never the agent's own pick.
3. **An answer closes its source** in the same turn:

| Source | Closed by |
|---|---|
| Question step | `story answer <id>.<n> "<answer>"` |
| Round-cap question | the same, with only `more`, `accept`, `split` or `drop: <reason>`; each option says what it does (`accept` and `split` approve the build) |
| Other needs line | decision log entry, then `story set <id> --needs "<the lines left>"`, or `none` when none is left |
| Note | `story status need done <n>` |
| Hold | `story hold <id> --still-true` or `story resume <id>` |
| Proposals of a story | each decided, then `story log <id> --kind decision --source "answer <n>" "<what>"`: closes the first n open ones |
| Merge | yes: the normal merge; not now: `story hold <id> "<answer>" --ask` |
| Open line of a merged story | `story tick <id>.<n> <commit>` or `story step drop <id>.<n> --why "<text>"`; a folded wish: `story reopen` |
| Look | pictures shown, `story look-shown <id>`, then their typed `Look OK #<id>`, never a tap; something off: their words as a decision, a fix round, the look stays open |
| Chat only | the answer itself |

   - Proposals have no closed state today. New: one function leaves out as many of the first proposals, in log order, as the `answer <n>` entries add up to; Needs you, the dashboard, the session start and "New questions:" after Away use it. A proposal logged between the reading and the answer stays open.
4. **One way.** `QUESTION_ROUND` and `modes.md` say "run skill `questions`, then what comes next" instead of describing the round; steps (a) and (b) of the block before Away (`skills/orchestrate/SKILL.md`) call it too. When they fire stays as today; after a night with nothing open they go straight to what comes next.

5. **A night has three stages before the morning's recap** (`modes.md`, "Night run"):

| Stage | When | What |
|---|---|---|
| Round | the user says a night is coming, or accepts the offer | one round of at most 4: focus (tracks or the line), how many stories, until when, what next if it is done early; recommended answers from the line and from what the last night merged |
| Prep | until the night phrase | each story of the night gets its spec, critic and answers, most urgent first; open points in one round; a table says ready or not |
| Build | from the typed night phrase | only stories that are ready; the others are specced beside it and named |

   - **Order (flow), for specs and builds as well as shipping:** first the story that speeds up the next ones (**enabler first**: others wait for it, or it takes time out of every later story), then what can ship soonest (**shortest job first**: ready before not ready, small before big by build items), inside the chosen focus. A big story starts beside the small ones and never holds a finished one back. After each merge the rest is ordered again. The table of Prep shows this order, each story with its size. `modes.md` says it for the night, `plan.md` for the day.
   - The answers go on the line (`story line after <id> --goal --until`), so a new conversation knows them.
   - The phrase typed with no round before: the round comes at once; no answer in 10 minutes: the recommended ones, said in the recap.
   - The morning recap starts with the goal: "6 planned, 5 merged", and why the rest is not.

## Touches
**Files and callers**: new `skills/questions/SKILL.md`; `skills/skills/SKILL.md` (table row), `skills/orchestrate/{SKILL,modes,plan}.md`, `scripts/hooks/guided-collab.js`, `scripts/story/{needs-you,orchestrate,status,cli-status}.js`, `scripts/dashboard/needs.js`.
**Size**: new name and description at most 70 characters (`Use when asked /questions, a question round or what you need.`); 83 are free (6371 of 6454). If another merge takes them first, shorten the description of `windows-shell`. No ceiling is raised.
**Gone or changed**: the text of `QUESTION_ROUND`; the round's wording in `modes.md`; the proposals count after a `decision` with source `answer <n>`; steps (a) and (b) of the block before Away; the first lines of "Night run" in `modes.md`; the list of core skills.
**Old tests** (searched by hand):

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/lib/night-over-questions.test.js` | update | match the skill's name in the hook text and `modes.md` | A |
| `test/docs/phase4b-docs.test.js` | update | `SKILLS` gets `questions` | A |
| `test/lib/attended-away-rules.test.js` | update | steps (a) and (b) name the skill | A |
| `test/lib/one-away-mode.test.js`, `test/docs/assess-skill.test.js`, `test/unit/budgets.test.js` | keep | unchanged text, table, ceiling | A |
| `test/dashboard/dashboard-needs.test.js`, `test/story/status-view.test.js` | keep | unanswered proposals count as before | A |

**Lanes**: story, unit, docs, dashboard. **Build items**: 6. **Route**: normal.
**In flight**: #1208 changes `orchestrate` texts and may add description characters.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The skill; night and Away point to it; answered proposals close; due holds in the status | 4 |
| B | A night starts with a round, then prep | 2 |

## Alternatives and non-goals

| Taken | Tune what exists | Another way | Drop it |
|---|---|---|---|
| A small skill | more text in the hook: no `/questions` | a CLI command: cannot see the chat or ask | the user asks freely: what was skipped stays lost |
| Proposals closed by a decision entry | today's entry, one source word | a flag per proposal: new command | asked again every round |
| Round, prep, build | offer a plan at the end of the day: made alone, the user corrects it late | a form on the dashboard: no answers in words | the night builds what nobody asked for |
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
- New: skill `questions`; `waits` in `story status --json`; `decision` source `answer <n>` closes a story's first n proposals.
- Changed: the hook's round text.
- Unchanged: Look OK, merge gates, when the round starts.

## Test plan
Journey answered-proposal (`test/story/questions-round.test.js`):
  1. Two proposals → Needs you counts 2; a decision with source `answer 2` → no line, also on the dashboard.
  2. A proposal logged after the reading → stays open; `answer 4` of 5 → 1 left; another source → still counted.
  3. A due hold → in `waits`, also in Away; the call writes nothing and takes no lock.
Journey round-text (same file):
  1. The skill names phrases, sources, 4 at a time, `No questions left`, closing commands, typed Look OK.
Journey night-start (`test/lib/night-start.test.js`):
  1. `modes.md` names the three stages in order, the four questions, the 10 minutes, the order (enabler first, then ready and small, ordered again after each merge; `plan.md` too) and the goal line of the recap; `SKILL.md` offers the round, not a finished plan.
Journey night-over-questions (existing): the hook and `modes.md` name skill `questions`.
Test files: `test/story/questions-round.test.js`, `test/lib/night-start.test.js`, `test/lib/night-over-questions.test.js`

## Critique
Critic: spec-reviewer 23-12 at f7840f4c, 6 findings, all taken
- 1: the closing commands corrected, a row for the round-cap question
- 2: `story orchestrate` is not called; `waits` in the status instead
- 3: the answer says how many proposals it closes
- 4: the full text is read before asking; answered lines leave a longer list; outdated ones are closed
- 5: the look is shown and marked first; what happens when something is off
- 6: the block before Away uses the skill too; the night round with nothing open goes on
Owner: agreed 23-12, values 66da5b93, main ae7293d90

## Status
- 23-12: the order added on the user's words ("the nights plan should be what can we ship now fast , so work doesnt plie up", "its part of trickster product", "not only ship also build/spec what story speeds up the next one").
- 23-12: part B added on the user's words ("it starts by question rounds about what to do, what to expect from the night … then prep … then it can start").
- 23-12: critic and Q&A done. Next: tests, after #1192 is merged.
- 23-12: tests first: the commit "Tests first: question round (failing)"; next: build part A, then B.
