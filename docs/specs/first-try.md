<!-- template: spec v4 -->
# Planned work starts at the first try (#1273)

Feature: a refusal says everything at once and early; allowed work starts without tricks; an answered question is closed and heard.
Targets: none (texts only; a needs row shows one question, not two run together).
Goal: planned work starts at the first try.
Who: the main conversation of any project. Notifications and settings: none new.
Source: feedback issue 648, points 8, 9, 10, 12 to 16; ideas #1263, #1267; "Late refusals" of #1268; two stuck questions.
Reuse: `ask`, `listText`, `gateReasons`, `startGates`, `entryState`, `answerStep`, `noTick`, `pick`, `closeHook`, the hooks' line queue (`queueOf`, `deliver`), `story set --after`. New: one function "which stories own a spec" in `scripts/story/specs.js`; none exists.
Not included:
- The other points of issue 648; the rest of #1268 (ship and merge refusals, the night count, the route at spec time).
- A verdict on an unpushed commit: the gate is right (value 7).

**Root causes**

| Cause | Points |
|---|---|
| Several readers for one question: who owns a spec, what is an open step, what names a track | 8, 13, 14 |
| A check stops at its first reason, or runs too late | 9, 16 |
| A check misses one case: "on top of", "the first line names it", "only docs" | 10, 12, 16 |
| The dashboard clears the "needs you" text, not the step it came from, and tells nobody | 13 |
| A command drops words it does not know and says it worked | 15 |

## Use cases
- Starts three stories that share one spec → Spec value 1
- Wants every reason a card is refused → Spec value 2
- Wants them before writing the card → Spec value 3
- Fixes gaps of an unmerged branch in a story of its own → Spec value 4
- Ships one of several stories of a spec → Spec value 5
- Quotes other stories in a brief, or asks if a reviewer can start → Spec value 6
- Wants a verdict on a fix that is not pushed → Spec value 7
- Ends a story that shows old steps → Spec value 8
- Names a track by its name → Spec value 9
- Mistypes a command → Spec value 10
- Settles a hook's "No verdict" → Spec value 11
- Answers on the dashboard → Spec value 12

## User journeys
First and daily:
- 1. A heading lists #12, #13 and #14 2. one yes 3. each gets its card. → test: shared-spec
- 1. `--check` names four gaps 2. all are settled 3. the card is saved. → test: card-list
- 1. #13 starts on #12's branch 2. it is built 3. its ship waits for #12. → test: on-top
- 1. The user answers on the dashboard 2. the step closes 3. the waiting session goes on. → test: answer-heard
Failure and recovery:
- 1. A review of an unpushed fix 2. "push first" 3. pushed, it starts. → test: push-first
- 1. `story end` names the open step's command 2. it works 3. the story ends. → test: one-open-step
Another person or machine:
- 1. Two starts on one file 2. one is saved, one is told the clash. → test: card-list
Leaving and off:
- 1. The session is closed when the answer comes 2. the next session start shows it. → test: answer-heard

## Spec values
1. **One reader says who owns a spec**: every story its first heading lists **side by side**.
   - `(#12, #13 and #14)`: all three. Between numbers only spaces, commas, `and`, `&`, `+`, `/`, `story`, `stories`.
   - `(#355, a part of #342)`: only #355. A mention never owns, so #342 can't start on #355's yes.
   - One critique and one yes count for all. While another listed story is open, the yes adds no `Part` steps: the stories are the parts.
   - Only a mention: `docs/specs/cart.md only mentions #13: list it in the heading, "(#12, #13)"`.
   - **Still stops**: no critique, open findings, no yes, changed values; with two specs, both must be ready.
2. **`card save` says everything at once.**
   - One list: route, every probe problem, every unready spec, tests, Codex, card rows, clashing files. Head: `4 things are missing for a job card on #12:`. One reason alone prints as today.
   - The clash check stays under one lock with the saving. A check that fails is a reason, never a pass.
   - `card brief` lists its reasons the same way, before it makes a branch. Wrong calls still answer alone.
3. **`card save <id> [<card.md>] --check`** prints that list and writes nothing. Exit 1 with reasons, 0 with `the card can be saved`.
   - Without a file it checks what is known before writing and adds `(not checked: the card's rows, its route)`.
4. **A story on top of another may start; its ship waits.** Both must be true:
   - the mark `trickster story set 13 --after 12`, and git's proof: the branches share a commit the base does not have.
   - Then these two never clash, in either direction. The clash refusal names this way out.
   - Ship, by hand or automatic: `#13 waits for #12: its branch holds commits of #12 that are not merged`. It ships at the next ask after #12's merge, also a squash.
   - #12 ends without a merge: the refusal stays and says so, until the commits are out or the mark is taken away.
   - **Still stops**: mark or commit alone; any third story; `planner.overlap: warn` does not lift the wait.
5. **A listed story ships its own part**: `--part <letter>` also takes a letter of the shared spec's `## Parts` table.
   - **Still stops**: an unknown letter; old calls of that part.
6. **`can-start` answers for every role that needs a story**, in the hook's words, a project's own reviewers too. Codex has its own command.
   - **The first line decides**: without a `card on story #` line, a first line that names exactly one story settles it. The rest may name others.
   - **Still stops**: two stories in the first line, two different card lines, no story, Done, a branch that is not the built one.
7. **"Push first" is said at the start**, also when only docs changed and the pull request is open. Today the verdict is refused at the end.
   - `trickster verdict` there: `push first: <sha> is not on PR #5 yet`; nothing recorded.
   - **Still stops**: everything of today; a verdict counts only on the pushed head.
8. **One meaning of "open step"**: not ticked and not ended (moved, dropped, parked, duplicate). `story end`, the limit of 10 and `step drop` ask one function.
   - `step drop` and `step move` take every open step that is no question, of any old type.
   - `story end` names each open step with its own command.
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
11. **An answer closes its question**, wherever it is given.
    - The dashboard shows a story's first open question and closes that step as `story answer` does. The next one then takes the row. A "needs you" text without a step is cleared as today.
    - **"No verdict" is settled by the main conversation**: `trickster story step drop <id>.<n> --why "<text>"`, by day or unattended. Recorded under its own name, never as the user's answer. The next silent stop asks again.
    - Round cap, design questions and questions asked for the user stay the user's, also when a hook wrote them.
    - **Still stops**: a subagent; no reason; a dropped "No verdict" is no approval, the merge still wants the review.
12. **An answer is heard once**: `You answered #12 step 6 on the dashboard: "yes"`.
    - It goes to the session that last started an agent on the story, not to the one that gave the answer itself.
    - Working: after its next tool call. Idle: its `trickster agents --watch` ends with the line; an open question is worth a watch.
    - Not taken within 10 minutes, or no such session: the next session start shows it.
    - The line can't be written: the step is still closed, the dashboard's log names the error.

## Touches
**Files and callers**:
- A: `scripts/story/specs.js`, `scripts/story/spec-ready.js`, `scripts/story/steps-plan.js`, `scripts/story/shared-branch.js`, `scripts/story/spec-agree.js`, `scripts/story/design-probe.js`, `scripts/story/cli-cards.js`, `scripts/story/overlap.js`, `scripts/hooks/start-list.js`
- B: `scripts/story/overlap.js`, `scripts/ship/ship.js` (256 lines: one call), `scripts/ship/auto-ship.js`, `scripts/checks/old-parts.js`, `scripts/checks/old-tests.js`
- C: `scripts/hooks/start-list.js`, `scripts/hooks/agent-gates.js`, `scripts/hooks/review-gate.js`, `scripts/story/steps.js`, `scripts/story/management.js`, `scripts/story/checklist.js`, `scripts/story/tracks.js`, `scripts/story/filing.js`, `scripts/story/cli.js`, `scripts/story/cli-inbox.js`
- D: `scripts/dashboard/actions.js`, `scripts/story/round-cap.js`, `scripts/story/checklist.js`, `scripts/story/watch-results.js`, `scripts/story/agents-cli.js`, `scripts/hooks/watch-ask.js`, `scripts/hooks/agents-status-recover.js`, `scripts/hooks/welcome.js`, `dashboard-src/board/needs/say.js`, `scripts/dashboard/assets/app.js`

**Texts**: `skills/orchestrate/job-card.md`, `skills/orchestrate/notice.md`, `rules/feature-spec.md`, new `docs/changes/1273-first-try.md`
**Gone or changed**: changed `first heading names` (A); changed `can-start` (C); changed `has no open line` (C); changed `No active track` (C)
**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/unit/design-probe-parts.test.js` | update | new words of "no spec found" | A |
| `test/story/start-list.test.js` | update | only two roles are asked | C |
| `test/dashboard/new-actions.test.js` | keep | a text without a step | D |
| `test/story/hook-questions.test.js` | keep | a verdict closes "No verdict" | D |

**Lanes**: story, unit, ship, hooks, dashboard, docs. **Build items**: 14. **Route**: risky (hooks and ship).
**In flight**:
- Pictures apart (#1252), being built: `cli-cards.js`, `cli.js`, `spec-ready.js`, `ship.js`. It merges before A.
- Risk follows the change (#1265), being built: `agent-gates.js`, `review-gate.js`. It merges before C.
- Done section (#1194), in review: `scripts/dashboard/assets/app.js`. It merges before D.
- On hold, after this one: Stay true (#689) and Every role gets used (#1190).

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | A card is saved at the first try (values 1, 2, 3) | 4 |
| B | Work on top and parts of a spec ship at the right time (values 4, 5) | 3 |
| C | Starts and commands say what is true (values 6 to 10) | 4 |
| D | An answer closes its question and is heard (values 11, 12) | 3 |

- **A**: a card check opens it, the saved card closes it; if not, the next steps say so.
- **B**: the mark opens it, the lower merge closes it; if not, the list says "waits for".
- **C**: a command opens it, its result closes it; if not, a refusal names the command.
- **D**: a question opens it, the told answer closes it; if not, "needs you" or the next session start shows it.

## Alternatives and non-goals

| Cause | Tune | Another way | Drop it | Taken |
|---|---|---|---|---|
| Owner (8) | any number: starts on another's yes | all in one story: not when they ship apart | no gate | side by side |
| One at a time (9) | join two or three | a longer guide: forgotten | fewer checks: less safe | one list, early |
| On top (10) | git alone: which is below? | `story put`: stays the first offer | lost edits | mark and proof |
| Unpushed (12) | judge the local commit: nobody sees it | push by itself: nobody asked | a lost review | say it at the start |
| Steps (13) | `end` drops all: lost lines | clean once: they return | end with open steps | one function |
| Words, brief (14 to 16) | one refusal per case | a flag table: large | lost notes | save or refuse; first line |
| Questions (13) | `answer --unattended`: only at night | an inbox of answers: a second list | a lost review stays unseen | close the step, use the hooks' queue |

## Design probe
Relies on it: Yes: every card, start, ship and closing.
Uncovered: Ship and merge still name some reasons late → Not included, they stay in #1268.
General form: One reader a question, one list a moment, one step an answer; a new gate adds a row.
Wins: Six refusals become one, before the card is written. An answer given at night is used at night.
Cost: No new agent; a session with an open question keeps one background watch that reads local files.
Changeability: Who owns, the list's order and "open" each stand in one place.
Loop: The four lines under Parts name what opens, closes and notices.

## Rollout
- No new setting, no new saved format.
- A question answered on the dashboard before this: `story answer` closes it once.

## Contract
| Changed | Shape |
|---|---|
| `trickster story card save <id> [<card.md>] --check` | new; exit 0 or 1; writes nothing |
| `trickster story can-start <id> --as <role>` | every role that needs a story |
| `POST /api/stories/<id>/answer` | same call; also closes the step |

## Test plan
Journey shared-spec (new `test/story/shared-spec.test.js`):
1. `(#1, #2 and #3)`, one yes → each card saved, no part steps
2. Refused: `(#1, a part of #2)` → #2 is told file and heading; values changed → all wait
Journey card-list (new `test/story/card-list.test.js`):
3. no spec, no tests, bad rows, a clash → one list, nothing saved; `--check` → the same, state unchanged; no card → "not checked"
4. Race: two saves on one file → one saved, one clash; a check that throws → a reason
Journey on-top (new `test/ship/on-top.test.js`):
5. mark and commit → both start, a third story clashes; Refused: only one of them
6. Refused: ship by hand and automatic → waits, no push; #1 merged or squashed → ships; #1 dropped → says so
7. `--part B` → only B's old calls count; `--part Z` refused
Journey push-first (new `test/story/push-first.test.js`):
8. docs branch, pull request, local commit → start and verdict refused; pushed → starts
Journey one-open-step (new `test/story/one-open-step.test.js`):
9. a parked step does not stop the end; an old type is dropped; each open step gets its command
Journey answer-heard (new `test/dashboard/answer-heard.test.js`):
10. two questions, one answer → the first step closed, the second in the row; twice → one 409
11. told once: after a tool call, by the watch, at the next start; never to the session that answered
12. "No verdict" dropped, by day and in Away → no "needs you", no verdict, asked again
13. Refused: round cap, design question, the user's question, a subagent, no reason → open
Commands (new `test/story/first-try-commands.test.js`): the rows of value 10; a track three ways; a brief's first line; `can-start` per role.
Rules (`test/unit/specs.test.js`): the heading reader.

## Critique
None yet.

## Status
- 24-12: drafted at main 4e910a96. Next: the critic, then the user's questions.
