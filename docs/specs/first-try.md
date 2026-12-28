<!-- template: spec v4 -->
# Planned work starts at the first try (#1273)

Feature: refusals say everything at once; allowed work starts; an answered question is closed and heard.
Targets: none (no screen change; the needs row gets one question's text).
Goal: planned work starts at the first try.
Who: the main conversation. Notifications, settings: none new.
Source: feedback issue 648, points 8 to 10, 12 to 16; ideas #1263, #1267; "Late refusals" of #1268; two stuck questions.
Reuse: `listText`, `gateReasons`, `startGates`, `entryState`, `answerStep`, `noTick`, `pick`, `closeHook`, the hooks' line queue. New: one function "which stories own a spec"; none exists.
Not included:
- The other points of issue 648; the rest of #1268 (ship and merge refusals, night count, route at spec time).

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
- Starts a part of a spec → Spec value 13

## User journeys
First and daily:
- 1. A heading lists #12, #13 and #14 2. one yes 3. each gets its card. → test: shared-spec
- 1. `--check` names four gaps 2. all are settled 3. the card is saved. → test: card-list
- 1. #13 starts on #12's branch 2. it is built 3. its ship waits for #12. → test: on-top
- 1. An answer on the dashboard 2. the step closes 3. the session goes on. → test: answer-heard
Failure and recovery:
- 1. A review of an unpushed fix 2. "push first" 3. pushed, it starts. → test: push-first
- 1. `story end` names the step's command 2. it works 3. the story ends. → test: one-open-step
Another person or machine:
- 1. Two starts on one file 2. one is saved, one clashes. → test: card-list
Leaving and off:
- 1. The session is closed at the answer 2. the next session start shows it. → test: answer-heard

## Spec values
1. **One reader says who owns a spec**: every story its first heading lists **side by side**.
   - `(#12, #13 and #14)`: all three. Between numbers only spaces, commas, `and`, `&`, `+`, `/`, `story`, `stories`.
   - `(#355, a part of #342)`: only #355; #342 can't start on its yes.
   - The list is in the last `(#…)`: `the #846 review (#872)` is #872's.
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
   - Then these two never clash; the clash refusal names this way out.
   - The start saves that shared commit with the mark. Every ship then waits: `#13 waits for #12: it is built on it`.
   - The wait ends when #12 is Done and has a recorded merge of its work after the mark. A merge of specs only, of one part, or from before the mark does not count.
   - Waiting is no failure: no red ship row, no counted start.
   - `--after none` is refused while the branch holds that commit and #12 is not merged, also when #12 was dropped.
   - A `hold` dropping the mark is refused too.
   - **Still stops**: mark or commit alone; any third story; `planner.overlap: warn` does not lift the wait.
5. **A listed story ships its own part**: `--part <letter>` also takes a letter of the shared spec's `## Parts` table.
   - **Still stops**: an unknown letter; old calls of that part.
6. **`can-start` answers for every role that needs a story**, in the hook's words, a project's own reviewers too. Codex has its own.
   - **The first line decides**: without a `card on story #` line, a first line naming exactly one story settles it.
   - **Still stops**: two stories in the first line, two different card lines, a number after `PR`, `pull request` or `issue` (it never names the story), no story, Done, a branch that is not the built one.
7. **"Push first" is said at the start**, also when only docs changed and the pull request is open.
   - `trickster verdict` there: `push first: <sha> is not on PR #5 yet`; nothing recorded.
   - **Still stops**: a verdict counts only on the pushed head.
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
    - The question saves the session that asked: `CLAUDE_CODE_SESSION_ID` at the command, the hook's own session for a hook's question; else the session of the story's last agent. The one that answers is not told.
    - Working: after its next tool call. Idle: its `trickster agents --watch`, kept while a question is open, ends with the line.
    - Another session takes it at its start only when no watch and no agent of that session runs. The taker prints the whole queue file.
    - The line can't be written: the step still closes, the dashboard's log says why.
13. **A part starts on its own files.** With a `## Parts` table the start check compares only the card's files.
    - The files of every card saved on the story count at ship: a new save keeps the earlier cards' file list, and that list is also the story's claim when another story starts. With no card, or a card without files, the whole spec counts as today.
    - **Still stops**: at ship and at the builder's end check, a changed file outside the saved cards that another story declares. For a spec with Parts the refusal says: add it to the card and save it again.
    - For a file that the story's own spec lists, another story's real change counts too (also undeclared), and a clean trial merge does not turn it into a warning, except for `docs/features/*.md` under [Ship false stops](../features/ship-and-merge.md) (#1408). `planner.overlap: warn` warns as today.

## Touches
**Files and callers**:
- D: `scripts/story/overlap.js`, `scripts/dashboard/actions.js`, `scripts/dashboard/data.js`, `scripts/story/steps.js`, `scripts/story/round-cap.js`, `scripts/story/watch-results.js`, `scripts/story/agents-cli.js`, `scripts/hooks/agents-status.js`, `scripts/hooks/watch-ask.js`, `scripts/hooks/agents-status-recover.js`, `scripts/hooks/welcome.js`; shared, so without marks: scripts/story/specs.js, scripts/story/cards.js, scripts/story/cli.js, scripts/hooks/agent-gates.js
- A: scripts/story/ (specs.js, spec-ready.js, steps-plan.js, shared-branch.js, spec-agree.js, design-probe.js, cli-cards.js, overlap.js), scripts/hooks/start-list.js
- B: scripts/story/ (overlap.js, waits.js, links.js), scripts/ship/ (ship.js with one call, auto-ship.js), scripts/checks/ (old-parts.js, old-tests.js)
- C: scripts/hooks/ (start-list.js, agent-gates.js, review-gate.js), scripts/story/ (steps.js, management.js, checklist.js, tracks.js, filing.js, cli.js, cli-inbox.js)
- Changed by A, B, C and shared with a story in progress: `scripts/story/cli-inbox.js` (C), `rules/feature-spec.md` (A), `scripts/ship/ship.js` (B, one call)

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
- Pictures apart (#1252), being built: cards.js, cli-cards.js, cli.js, spec-ready.js, ship.js. It merges before A and B.
- Risk follows the change (#1265), being built: agent-gates.js, review-gate.js. It merges before C.
- D starts first and merges main before its end check; its card names the shared files.
- A moving project (#1274): cli-cards.js; the second merges main.
- After this one: #689, #1190.

## Parts
Order: D, A, B, C, on one branch with one pull request.

| Part | One concern | Build items |
|---|---|---|
| A | A card is saved at the first try (values 1, 2, 3) | 4 |
| B | Work on top and parts of a spec ship at the right time (values 4, 5) | 3 |
| C | Starts and commands say what is true (values 6 to 10) | 4 |
| D | An answer is heard, a part starts on its own files (values 11 to 13) | 4 |

Opened by; closed by; noticed by:
- **A**: a card check; the saved card; the next steps.
- **B**: the mark; the lower merge; "waits for" in the list.
- **C**: a command; its result; the refusal.
- **D**: a question; the told answer; the next session start.

## Alternatives and non-goals

| Cause | Tune | Another way | Drop it | Taken |
|---|---|---|---|---|
| Owner (8) | any number: starts on another's yes | all in one story: not when they ship apart | no gate | side by side |
| One at a time (9) | join two or three | a longer guide: forgotten | fewer checks: less safe | one list, early |
| On top (10) | git alone: which is below? | `story put`: still offered | lost edits | mark and proof |
| Unpushed (12) | judge the local commit: unseen | push by itself: unasked | a lost review | say it at the start |
| Steps, questions (13) | `end` drops all: lost lines | an inbox of answers: a second list | nobody hears it | one function, the hooks' queue |

## Design probe
Relies on it: Yes: every card, start and ship.
Uncovered: Ship and merge name some reasons late → Not included (#1268).
General form: One reader a question, one list a moment; a new gate adds a row.
Wins: Six refusals become one. A night answer is used at night.
Cost: An open question keeps one background watch on local files.
Changeability: Owner, list order and "open" stand in one place each.
Loop: The four lines under Parts name it.

## Rollout
- No new setting. Three optional fields (a question's session, a mark's commit, the earlier cards' files); old data works without them.

## Contract
- New flag `--check` (value 3); `can-start --as` takes more roles (value 6).
- `POST /api/stories/<id>/answer`: same call; 403 outside the page.

## Test plan
Journey shared-spec (new `test/story/shared-spec.test.js`):
1. `(#1, #2 and #3)`, one yes → each card saved, no part steps
2. Refused: `(#1, a part of #2)` → #2 is told file and heading; values changed → all wait; the only copy on #1's branch → its yes counts for #2
Journey card-list (new `test/story/card-list.test.js`):
3. no spec, no tests, bad rows, a clash → one list, nothing saved; `--check` → the same, state unchanged
4. Race: two saves on one file → one saved, one clash; a check that throws → a reason
Journey on-top (new `test/ship/on-top.test.js`):
5. mark and commit → both start, a third story clashes; Refused: only one of them
6. Refused: ship by hand and automatic, three asks → waits, no push, no red row; #1 merged or squashed → ships; only its spec merged → waits; #1 dropped, `--after none` → refused
7. `--part B` → only B's old calls count; `--part Z` refused
Journey push-first (new `test/story/push-first.test.js`):
8. docs branch, pull request, local commit → start and verdict refused; pushed → starts
Journey one-open-step (new `test/story/one-open-step.test.js`):
9. a parked step does not stop the end; an old type is dropped; each step's command
Journey answer-heard (new `test/dashboard/answer-heard.test.js`):
10. two questions, one answer → the shown step closed, then the second; twice → one 409; Refused: a call without the page's proof → 403
11. told once: after a tool call, by the watch, at another session's start; its watch or agent runs → not taken; two lines → both
12. two silent stops → a note, a line; an old question → closed
Journey part-files (new `test/story/part-files.test.js`):
13. another story holds part B's file → card A is saved; Refused: card B, and a ship or end check of A that changed that file; also when it is only changed there, or a trial merge is clean; exception: `docs/features/*.md` warns on a clean trial merge when the other branch has commits (#1408)
14. card A, then card B → a ship with A's files passes; no card → the whole spec counts; another story's start on A's file → refused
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

Last read: builder pass 24-12 at f2db3462, 4 points
- 1 taken: later parts' files were guarded less than today → Spec value 13, real changes count, no warning instead of a stop.
- 2 taken: only the last card is kept → Spec value 13, every saved card's files count.
- 3 taken: a merge of the spec alone would end the wait → Spec value 4.
- 4 taken: missing callers → Touches; the session's source → Spec value 12; no `server.js`, no wait for #1194.
- 5 taken: an earlier card's file could be claimed by another story → Spec value 13.
Owner: recommended answers, unattended 24-12, values d0f731bb, main 8e715c802

## Status
- 24-12: drafted at 4e910a96, all findings in, yes given.
- 24-12: PR #656 review fixes. Values 1, 4 changed: ask the yes again.
- 24-12: tests first 6498efd2.
