<!-- template: spec v4 -->
# Planned work starts at the first try (#1273)

Feature: a refusal says everything at once; allowed work starts without tricks; an answered question is closed and heard.
Targets: none (no screen change; the needs row gets one question's text).
Goal: planned work starts at the first try.
Who: the main conversation. Notifications, settings: none new.
Source: feedback issue 648, points 8 to 10, 12 to 16; ideas #1263, #1267; "Late refusals" of #1268; two stuck questions; a part blocked by later ones.
Reuse: `listText`, `gateReasons`, `startGates`, `entryState`, `answerStep`, `noTick`, `pick`, `closeHook`, the hooks' line queue. New: one function "which stories own a spec"; none exists.
Not included:
- The other points of issue 648; the rest of #1268 (ship and merge refusals, the night count, the route at spec time).

**Root causes**:
- Several readers for one question (8, 13, 14).
- A check stops at its first reason or runs too late (9, 16), or misses a case (10, 12, 16).
- An answer clears a text, not its step, and tells nobody (13).
- A command drops unknown words (15).

## Use cases
- Starts three stories of one spec → Spec value 1
- Wants every reason a card is refused → Spec value 2
- Wants them without saving → Spec value 3
- Fixes an unmerged branch in its own story → Spec value 4
- Ships one of several stories of a spec → Spec value 5
- Quotes other stories in a brief → Spec value 6
- Wants a verdict on an unpushed fix → Spec value 7
- Ends a story that shows old steps → Spec value 8
- Names a track by its name → Spec value 9
- Mistypes a command → Spec value 10
- Answers on the dashboard → Spec value 11
- Waits for an answer in a session → Spec value 12
- Starts a part while a later part's file is held → Spec value 13

## User journeys
First and daily:
- 1. A heading lists #12, #13 and #14 2. one yes 3. each gets its card. → test: shared-spec
- 1. `--check` names four gaps 2. all are settled 3. the card is saved. → test: card-list
- 1. #13 starts on #12's branch 2. it is built 3. its ship waits for #12. → test: on-top
- 1. An answer on the dashboard 2. the step closes 3. the session goes on. → test: answer-heard
Failure and recovery:
- 1. A review of an unpushed fix 2. "push first" 3. pushed, it starts. → test: push-first
- 1. `story end` names the open step's command 2. it works 3. the story ends. → test: one-open-step
Another person or machine:
- 1. Two starts on one file 2. one is saved, one is told the clash. → test: card-list
Leaving and off:
- 1. The session is closed at the answer 2. the next session start shows it. → test: answer-heard

## Spec values
1. **One reader says who owns a spec**: every story its first heading lists **side by side**.
   - `(#12, #13 and #14)`: all three. Between numbers only spaces, commas, `and`, `&`, `+`, `/`, `story`, `stories`.
   - `(#355, a part of #342)`: only #355; #342 can't start on its yes.
   - One critique and one yes count for all. While another listed story is open, the yes adds no `Part` steps.
   - Only a mention: `docs/specs/cart.md only mentions #13: list it in the heading, "(#12, #13)"`.
   - Read on the story's own branch, else on another listed story's, else on the base. Only the first copy found counts, with its yes.
   - **Still stops**: no critique, open findings, no yes, changed values; with two specs, both must be ready.
2. **`card save` says everything at once.**
   - One list: route, every probe problem, every unready spec, tests, Codex, card rows, clashing files. Head: `4 things are missing for a job card on #12:`.
   - The clash check stays under one lock with the saving. A failing check is a reason, never a pass.
   - `card brief` does the same, before it makes a branch. Wrong calls still answer alone.
3. **`card save <id> <card.md> --check`** prints that list and writes nothing. Exit 1 with reasons, 0 with `the card can be saved`.
4. **A story on top of another may start; its ship waits.** Both must be true:
   - the mark `trickster story set 13 --after 12`, and git's proof: the branches share a commit the base does not have.
   - Then these two never clash. The clash refusal names this way out.
   - The start saves that shared commit with the mark. Every ship then waits for the recorded merge of #12, nothing else: `#13 waits for #12: it is built on it`.
   - Waiting is no failure: no red ship row, no counted start. After the merge the automatic ship comes.
   - `--after none` is refused while the branch holds that commit and #12 is not merged, also when #12 was dropped.
   - **Still stops**: mark or commit alone; any third story; `planner.overlap: warn` does not lift the wait.
5. **A listed story ships its own part**: `--part <letter>` also takes a letter of the shared spec's `## Parts` table.
   - **Still stops**: an unknown letter; old calls of that part.
6. **`can-start` answers for every role that needs a story**, in the hook's words, a project's own reviewers too. Codex has its own.
   - **The first line decides**: without a `card on story #` line, a first line naming exactly one story settles it.
   - **Still stops**: two stories in the first line, two different card lines, a number after `PR`, `pull request` or `issue` (it never names the story), no story, Done, a branch that is not the built one.
7. **"Push first" is said at the start**, also when only docs changed and the pull request is open.
   - `trickster verdict` there: `push first: <sha> is not on PR #5 yet`; nothing recorded.
   - **Still stops**: everything of today; a verdict counts only on the pushed head.
8. **One meaning of "open step"**: not ticked and not ended (moved, dropped, parked, duplicate). `story end`, the limit of 10 and `step drop` ask one function.
   - `step drop` and `step move` take every open step but a question, of any type.
   - `story end` names each open step's own command.
   - **Still stops**: an open line, question or wish never ends silently.
9. **A track is its id, number or name** (any case) in every command: one reader, `pick`.
10. **No command drops your words and says it worked.**

    | Typed | Today | Then |
    |---|---|---|
    | `story log 5 "text"` | prints the log | saved as a note |
    | `story log 5 --idea "text"` or `--foo` | prints the log | refused, names the right call |
    | `story fact 5 <kind> --branch x` | "recorded", without it | refused: `--data '{"branch":"x"}'` |
    | `story idea list` | an idea "list" | refused: `trickster story list` |

    - An idea is refused when it is one word in `a` to `z` and `-`.
11. **An answer closes its question.** The dashboard gets one open question: the round cap, else the oldest.
    - The answer closes the step shown, as `story answer` does; changed meanwhile: refused (409). A text without a step is cleared as today.
    - **Every dashboard answer needs the proof of Look OK**: from the page itself, else 403 and nothing is written.
    - **"No verdict" is no question any more**: a note in the story's log and one line to the main conversation. Open ones close once, at the next session start.
    - **Still stops**: the merge wants the review; every other question closes only as today.
12. **An answer is heard once**: `You answered #12 step 6 on the dashboard: "yes"`.
    - The question saves the session that asked; without one, the session of the story's last agent. The session that answers is not told.
    - Working: after its next tool call. Idle: its `trickster agents --watch` ends with the line; an open question is worth a watch.
    - Another session takes it at its start only when no watch and no agent of that session runs. The taker prints the whole queue file.
    - The line can't be written: the step still closes, the dashboard's log says why.
13. **A part starts on its own files.** With a `## Parts` table the start check compares only the card's files.
    - **Still stops**: at ship, a changed file outside the card that another story declares, also one of a later part.

## Touches
**Files and callers**:
- D: `scripts/story/overlap.js`, `scripts/dashboard/actions.js`, `scripts/dashboard/server.js`, `scripts/dashboard/data.js`, `scripts/story/steps.js`, `scripts/story/round-cap.js`, `scripts/story/watch-results.js`, `scripts/story/agents-cli.js`, `scripts/hooks/agents-status.js`, `scripts/hooks/watch-ask.js`, `scripts/hooks/agents-status-recover.js`, `scripts/hooks/welcome.js`
- A: scripts/story/ (specs.js, spec-ready.js, steps-plan.js, shared-branch.js, spec-agree.js, design-probe.js, cli-cards.js, overlap.js), scripts/hooks/start-list.js
- B: scripts/story/ (overlap.js, waits.js, links.js), scripts/ship/ (ship.js with one call, auto-ship.js), scripts/checks/ (old-parts.js, old-tests.js)
- C: scripts/hooks/ (start-list.js, agent-gates.js, review-gate.js), scripts/story/ (steps.js, management.js, checklist.js, tracks.js, filing.js, cli.js, cli-inbox.js)
- A, B, C get their code marks when value 13 is live.

**Texts**: skills/orchestrate/job-card.md, skills/orchestrate/notice.md, rules/feature-spec.md, new `docs/changes/1273-first-try.md`
**Gone or changed**: changed `first heading names` (A); changed `can-start` (C); changed `has no open line` (C); changed `No active track` (C)
**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/unit/design-probe-parts.test.js` | update | new words of "no spec found" | A |
| `test/story/start-list.test.js` | update | only two roles are asked | C |
| `test/docs/phase4b-docs.test.js` | keep | a list of command names | C |
| `test/dashboard/new-actions.test.js` | keep | a text without a step | D |
| `test/story/hook-questions.test.js` | update | "No verdict" is a note | D |
| `test/ship/dropped-verdicts.test.js` | update | the same | D |

**Lanes**: story, unit, ship, hooks, dashboard, docs. **Build items**: 15. **Route**: risky (hooks and ship).
**In flight**:
- Pictures apart (#1252), being built: cli-cards.js, cli.js, spec-ready.js, ship.js. It merges before A and B.
- Risk follows the change (#1265), being built: agent-gates.js, review-gate.js. It merges before C.
- Done section (#1194), in review: server.js. It merges before D.
- A moving project (#1274), spec: cli-cards.js. The second one merges main first.
- After this one: #689, #1190.

## Parts
Order: D, A, B, C, on one branch with one pull request.

| Part | One concern | Build items |
|---|---|---|
| A | A card is saved at the first try (values 1, 2, 3) | 4 |
| B | Work on top and parts of a spec ship at the right time (values 4, 5) | 3 |
| C | Starts and commands say what is true (values 6 to 10) | 4 |
| D | An answer is heard, a part starts on its own files (values 11 to 13) | 4 |

- **A**: a card check opens it, the saved card closes it; if not, the next steps say so.
- **B**: the mark opens it, the lower merge closes it; if not, the list says "waits for".
- **C**: a command opens it, its result closes it; if not, a refusal says so.
- **D**: a question opens it, the told answer closes it; if not, the next session start shows it.

## Alternatives and non-goals

| Cause | Tune | Another way | Drop it | Taken |
|---|---|---|---|---|
| Owner (8) | any number: starts on another's yes | all in one story: not when they ship apart | no gate | side by side |
| One at a time (9) | join two or three | a longer guide: forgotten | fewer checks: less safe | one list, early |
| On top (10) | git alone: which is below? | `story put`: stays the first offer | lost edits | mark and proof at the start |
| Unpushed (12) | judge the local commit: nobody sees it | push by itself: nobody asked | a lost review | say it at the start |
| Words, brief (14 to 16) | one refusal per case | a flag table: large | lost notes | save or refuse; first line |
| Steps, questions (13) | `end` drops all: lost lines | an inbox of answers: a second list | nobody hears it | one function, the hooks' queue |

## Design probe
Relies on it: Yes: every card, start and ship.
Uncovered: Ship and merge still name some reasons late → Not included, they stay in #1268.
General form: One reader a question, one list a moment, one step an answer; a new gate adds a row.
Wins: Six refusals become one. An answer given at night is used at night.
Cost: No new agent; an open question keeps one background watch on local files.
Changeability: Owner, list order and "open" each stand in one place.
Loop: The four lines under Parts name what opens, closes and notices.

## Rollout
- No new setting. Two optional fields (a question's session, a mark's commit); old data works without them.
- A question answered on the dashboard before this: `story answer` closes it once.

## Contract
| Changed | Shape |
|---|---|
| `trickster story card save <id> <card.md> --check` | new; exit 0 or 1; writes nothing |
| `trickster story can-start <id> --as <role>` | every role that needs a story |
| `POST /api/stories/<id>/answer` | same call, also closes the step; 403 outside the page |

## Test plan
Journey shared-spec (new `test/story/shared-spec.test.js`):
1. `(#1, #2 and #3)`, one yes → each card saved, no part steps
2. Refused: `(#1, a part of #2)` → #2 is told file and heading; values changed → all wait; the only copy on #1's branch → its yes counts for #2
Journey card-list (new `test/story/card-list.test.js`):
3. no spec, no tests, bad rows, a clash → one list, nothing saved; `--check` → the same, state unchanged
4. Race: two saves on one file → one saved, one clash; a check that throws → a reason
Journey on-top (new `test/ship/on-top.test.js`):
5. mark and commit → both start, a third story clashes; Refused: only one of them
6. Refused: ship by hand and automatic, three asks → waits, no push, no red row; #1 merged or squashed → ships; #1 dropped, `--after none` → refused
7. `--part B` → only B's old calls count; `--part Z` refused
Journey push-first (new `test/story/push-first.test.js`):
8. docs branch, pull request, local commit → start and verdict refused; pushed → starts
Journey one-open-step (new `test/story/one-open-step.test.js`):
9. a parked step does not stop the end; an old type is dropped; each open step gets its command
Journey answer-heard (new `test/dashboard/answer-heard.test.js`):
10. two questions, one answer → the shown step closed, then the second; twice → one 409; Refused: a call without the page's proof → 403
11. told once: after a tool call, by the watch, at another session's start; its watch or agent runs → not taken; two lines → both
12. two silent stops → a note and a line; an old question → closed
Journey part-files (new `test/story/part-files.test.js`):
13. another story holds part B's file → card A is saved; Refused: card B, and a ship of A that changed that file
Commands (new `test/story/first-try-commands.test.js`): the rows of value 10; a track three ways; a brief's first line, with "PR 5" in it; `can-start` per role.
Rules (`test/unit/specs.test.js`): the heading reader.

## Critique
Critic: spec-reviewer 24-12 at 7365106b, 8 findings
- 1 taken: later parts' files blocked the first card → Spec value 13; built first, no code marks until then, #1274 in flight.
- 2 taken: git's proof at ship fails after a merge of main → Spec value 4: the recorded merge alone ends the wait.
- 3 taken: a wait read as a red ship → Spec value 4: no row, no counted start.
- 4 taken: the line could reach the wrong session → Spec value 12: the asking session is saved.
- 5 taken: "PR 5" could name a story → Spec value 6.
- 6 taken: copies of a shared spec can differ → Spec value 1: one reading order.
- 7 taken: "No verdict" is nothing the user can answer → Spec value 11: a note and a line.
- 8 taken: an answer had a weaker proof than Look OK → Spec value 11.
- Cuts taken: `--check` without a file, `step drop` for "No verdict", git's proof at ship.

## Status
- 24-12: drafted at main 4e910a96. The critic's 8 findings are in. Next: a last read of the changed values, then the user's yes.
