<!-- template: spec v4 -->
# Planning gets simpler (#1492)

Feature: Planning gets simpler (#1492)
Goal: You decide a story's design in deep question rounds before its spec is written, and plan the list in one step.
Concepts: problem single source of truth; design front-loading (shift left), design it twice; implementation data-driven workflow; code workflow map moments
What it is: You get deep question rounds before each spec, one planning step for the list, and a session that goes on by itself.
Why: Shallow questions in many separate steps, three ways to plan and unused list parts cost questions, tokens and reading.
How it works for you: You answer rounds about the design until nothing is open, then say yes to the written spec; you say "replan" and say yes to one table.
What changes: The separate question steps become one series of deep rounds; sweep, replan and regroup become one; the unused list parts are gone.
Who: whoever plans and specs stories with trickster.

Flow:
  1. A story's turn comes → Claude reads the code and looks for what can go.
  2. Deep rounds: each digs into your last answers, until no decision is open → your answers are recorded.
  3. Claude writes the spec, the critic reads all of it → a finding that changes what you get is asked in its own round → you get the file and say yes.
  4. Few stories left to start, or you say "replan" → one table of the list → one yes.

Who can do what: agents never ask, plan, move the order or accept an idea; only the user's yes agrees a spec or a plan.
Created / changed: a `--first-round` decision per story, as today; no new record.
Ends / cleanup: the round ends with the `Owner:` line, the plan with its yes. A round without an answer waits, as today.
Settings: none new; `pointsDays` goes.
Notifications: one `Planning is due` line; nothing else.

## Use cases

- The user wants to choose the design before anything is written -> Spec value 1
- The user has an idea in the middle of other work -> Spec value 3
- A story has only one sensible way -> Spec value 5
- The user is away -> Spec value 7
- The user wants the list put in order -> Spec value 8
- The user starts a session -> Spec value 10
- A project holds data of a part that goes -> Spec value 12

## User journeys

First and daily:
- 1. "orchestrate". 2. A few lines say what is next. 3. The work goes on without a question. → test: session-start
- 1. A story's turn comes. 2. Deep rounds until nothing is open. 3. The spec file and one yes. → test: deep-rounds
- 1. "replan". 2. One table. 3. One yes, and the list is changed. → test: planning
Failure and recovery:
- 1. An update stops halfway. 2. The backup is put back, as for every format step. → test: update-28
Another person or machine: a clone not updated yet refuses the newer format, as today. → test: update-28
Leaving and off:
- 1. The user is away. 2. The planning table waits as a proposal; nothing moves. → test: planning

## Parts

| Part | One concern | Build items |
|---|---|---|
| A | deep rounds before the spec: texts and printed lines | 3 |
| B | planning and session start as moments | 4 |
| C | the re-check of old points goes, with its setting | 3 |
| D | the unused list parts go | 4 |

- Order A to D. C makes the one format step 28, D extends it before the merge.

## Spec values

**How a spec is made**

1. Rounds, spec and yes come when the story's turn on the line comes, live with the user; for a night run in its preparation. No spec is written ahead of that, so none goes stale. What a round would change or drop of something agreed earlier is shown as old and new, and asked. Claude reads the code the story touches first. Then deep question rounds (question tool), as many as the story needs; no limit on questions or rounds (one round may take several question-tool calls). They dig into, whenever the story has it:
   - goal and better concept: what the user really wants, the established concept, how comparable tools do it, what can be simpler or go;
   - design choices;
   - daily use and screens: the steps, what the user sees, rough looks, small comforts;
   - edge cases and failures: who may do what, settings, how it starts and ends.

   The design choices show:
   - the smallest version, or dropping the story;
   - the recommended design, with what the user gets, loses and pays;
   - a third only when it is really different;
   - what stays out.
2. Each round digs into the last answers. The rounds end when Claude can name no open decision and the user has nothing to add; the last round asks that, with no summary of its own: the spec file shows the decisions. When the user says "enough", the open decisions are shown once with their recommended answers: one yes makes them the user's answers, or the story is saved. An open round, before the draft or after the critic, is the story's `--needs` line, cleared with its answer. They replace the separate play-back, scope, assess and UX steps. While the user is there Claude decides alone only technical details (file names, code structure, exact wording); all that changes what the user sees, gets or pays is asked.
3. An idea is recorded at once. Its rounds end with "spec now or save"; on "save" the answers stay on the idea.
4. Related stories get their rounds as a group; the answers are recorded on each story. A big or risky story in it also gets rounds of its own.
5. Only a story whose answers would give the user something different gets rounds. Any other gets one line, "one way only: X, say no to discuss", recorded as its first round.
6. The spec is written from the answers. The critic then reads the written spec in full. A finding that changes what the user gets is asked in its own deep round, before the yes, and the spec follows the answers. A finding gets its `## Critique` line only when it is settled; only the lines under the newest `Critic:` head count for the newest read. On a risky story whose answers added or reversed a value the critic reads once more; what it finds that changes what the user gets is one more round, with no third read. Then the user gets the file, in chat and on the dashboard, and says yes. Assessing and references are offered in one line of a round only when they pay off, with the reason.
7. Unattended: a story whose rounds are not finished waits, with no spec and no build, also when its first round is answered. After finished rounds the recommended answers are taken for what the critic opens: a "Chosen for you" line each in the spec, listed in the return report. "Chosen for you" exists only unattended.

**How the stories are ordered**

8. One planning step replaces sweep, replan and regroup. One table (take in, merge, drop, next order, each with its reason), one yes. It is due:
   - when the user asks ("replan", "sweep", "regroup" or "plan the line");
   - when at most three stories above the line can still start: not started, not held, waiting for nothing;
   - before a night run.
9. A blocker or a wanted idea moves one story with `story move`; it starts no planning. Agreed stories join the line at once.
10. At session start Claude says in a few lines what is next and carries on. It asks only when something under "Needs you" waits or planning is due. Planning is due only while an idea or a story below the line exists, and is asked at most once a session.
11. The steps of both stand in the one step list, as moments.

**What goes**

12. Every line under "Agreed to go" in `docs/features/planning.md` is out of the product. The update prints one line per kind with its count, and loses nothing typed:
   - open "still to do" lines, also of a dropped story, become ideas of their track (a retired track: ideas without one);
   - `nextUp`, `release` and `milestone` values become a note on their story;
   - `decisions.json` and `rounds.json` stay where they are, their path is printed;
   - copied stories of another clone and `pointsDays` (project and clone settings) go.
13. The user's plan commands in help and docs are `trickster story status` and `trickster next`; the others stay for Claude.

## The moments

Steps, lines and counting: `planning-gets-simpler-data.md`, "The moments" and "Moments: steps, lines, counting".

## What goes, and what stays possible

The table, with the test that keeps each: `planning-gets-simpler-data.md`, "What goes, and what stays possible".

## Not included

- How screens are drawn and picked: stays until "Screens get simpler" (#1493).
- The night run's own flow (#1491) and the eight small faults (#1534).
- New gates, records or settings.

## Touches

**Files and callers**

| File | Change | Part |
|---|---|---|
| `rules/feature-spec.md` | holds the rounds, in one place (values 1 to 7) | A |
| skills `feature-build`, `orchestrate` (`idea`, `list`, `notice`, `modes`, `preparation`, `SKILL`) | their copies go, a pointer stays | A |
| agents `spec-reviewer`, `spec-writer`; skills `assess`, `references`, `questions`; rules `playbook-loop`, `story-writing`, `design-probe`, `visual-templates`, `chat-messages`, `ux-references`, `collaborating`; `CLAUDE.md`, `docs/rules/team-playbook.md` | the old rounds' words | A |
| `scripts/hooks/guided-collab.js`, `scripts/story/spec-ready.js` | printed words; `firstRound` keeps its logic, its text loses the number of questions; the count of settled findings (value 6) | A |
| `scripts/story/steps-plan.js`, `ready-list.js`, `scripts/hooks/welcome.js`; skills `where`, `orchestrate` (`plan`, `batch`) | printed steps and words of the rounds (after #1513, which changes `steps-plan.js`) | A |
| `scripts/story/workflow-map-steps.js`, `workflow-map-others.js` | hotfix step, two moments, no `regroup` row | A, B |
| `scripts/story/next-start.js`; `docs/features/planning.md`; skill `orchestrate` (`modes`, `batch`) | no specs ahead: the unattended line says only "Line reached: no new build." with its gaps; "others are specced beside" and the draft of the next stretch at 70% go | A |
| `docs/features/`: `planning`, `board`, `reviews-and-building`, `night-and-away` | the new way; "Agreed to go" deleted | A to D |

Parts B to D: `planning-gets-simpler-data.md`, "Files of B to D".

- Old migrations keep reading the old fields.

**Gone or changed**: gone `skills/regroup` (B); gone `story points` (C); gone `pointsDays` (C); gone `story decision` (D); gone `story decisions` (D); gone `story round` (D); gone `--from-track` (D); gone `--to track` (D); gone `--next-up` (D); gone `--release` (D); gone `story release-import` (D); gone `story track todo` (D)

**Old tests**: the table in `planning-gets-simpler-data.md`.
- The first-round gate stays: `start-list` and `before-build` change only its words.

**Lanes**: not tried.
**Build items**: 14.
**In flight**: no open pull request (30-12). "Screens get simpler" (#1493) shares `rules/feature-spec.md` and `skills/feature-build/SKILL.md`, specced again after this one.

## Alternatives and non-goals

| Option | Verdict |
|---|---|
| Round first, critic on the written spec (chosen) | design faults show before writing; the critic reads what will be built |
| One round of at most 4 questions per spec | agreed 30-12, rejected by the user 02-01: the rounds must be deep, a limit cuts the part that changes the result most |
| Critic reads the designs before the user | rejected by the user 30-12: two runs |
| Draft, critic, questions, as today | rejected: designs were dropped after drawings and text existed |

## Design probe

Uncovered: a story whose rounds never settle: the user says "enough" or saves it -> Spec value 2.
General form: a planning or session step is one line in the moments list; no code per step.
Wins: fewer rewritten specs, real decisions made by the user.
Cost: an idea's round comes later than today's play-back, after reading its code.
Changeability: a step's words change in one entry; the round's content in one rule.
Loop: opened by the story's turn, closed by the `Owner:` line; an open round shows under "Needs you".

## Rollout

- Config format 28, run by `trickster update` with its backup. A clone's own `pointsDays` goes too.
- B deletes the start and sweep texts in the same part: moments were already seen appearing in real use.
- Threat model: a careless main conversation, not an attacker. Bug classes: a gate opened by a partial answer, an open finding read as settled, typed values lost in format 28.
- Not proven: that it saves tokens or time. The retro compares ten stories with the ten before; worse: the order of round and draft is looked at again, never the depth.

## Contract

- New: `trickster next planning`, `trickster next session-start`.
- Gone (list above): each refuses with the command that replaces it, or "gone"; for `step move --to track` and the ten-line refusal: `story idea`, then `step drop`. Config key `pointsDays`: gone, format 28.
- Kept: `spec-ready --agreed`; `story log --kind decision --first-round`, written once, when the rounds are finished, with all answers. Until then a round's answers are `--kind note`. Answers to a critic's round also carry `--first-round`, so they never stand for the yes.

## Test plan

Journey deep-rounds (`test/docs/deep-rounds-texts.test.js`, renamed from `one-round-texts`):
  1. The rule holds the rounds in one place: no limit, the four topics, when they end. No text orders a separate scope or assess step, limits the questions of a spec, or says "no other round".
  2. The order reads rounds, draft, critic, yes; a finding that changes what the user gets is a round before the yes.
  3. Refused: a spec-writer start by day without the recorded round, as today.
  4. "Chosen for you" stands only beside unattended, and only for what the critic opens after finished rounds.
  5. No text writes a spec before the story's turn or the night's preparation; unattended "Line reached" names no specs to write.
  6. The rule says who decides what, what "enough" does, and that a big or risky story of a group gets rounds of its own; the prompt hook and the welcome line say rounds.
Journey open-findings (`test/story/spec-ready-facts.test.js`, `test/story/spec-ready-journeys.test.js`):
  1. Three findings, two with a line → `--agreed` is refused, the story does not wait for the yes. The third line → it does.
  2. Eight settled findings, then a second read with three → not settled until three lines stand under the new head.
  3. Round 1 kept as a note, rounds not finished → no spec-writer by day, no spec at night.
Journey session-start (`test/story/moments.test.js`):
  1. Steps: data file, "Test plan of B to D".
Journey planning (`test/story/moments.test.js`, `test/story/next-start.test.js`):
  1. Steps: data file, "Test plan of B to D".
Journey update-28 (`test/install/format-28.test.js`):
  1. Steps: data file, "Test plan of B to D".
Rules: each gone command names its replacement; help names the user's two plan commands; `plan.md` holds the safe merge order and "Start check".
Test files: `test/docs/deep-rounds-texts.test.js`, `test/story/moments.test.js`, `test/story/next-start.test.js`, `test/install/format-28.test.js`, `test/story/spec-ready-facts.test.js`, `test/story/spec-ready-journeys.test.js`

## Open questions

None.

## Critique

Critic: spec-reviewer opus at b98f832ae, 8 findings
- 1 to 8: all taken in on 30-12 → Spec values 10 and 12, Files and callers, data file

Critic: spec-reviewer opus at a167ba575, 8 findings
- 1: a spec could start after round 1 → Contract, "Kept"
- 2: open findings counted as settled → Spec value 6
- 3: half-finished rounds at night → Spec value 7 (user 02-01: waits)
- 4: an open round was not visible → Spec value 2
- 5: a printed text still said 1-3 questions → Files and callers
- 6: "enough" had no outcome → Spec value 2 (user 02-01: shown once, one yes)
- 7: a changed risky spec was not read again → Spec value 6 (user 02-01: once more, risky only)
- 8: missing files, tests and status → Files and callers, data file, Status
- User 02-01, after this read: specs only at the story's turn or in the night's preparation → Spec value 1
Owner: agreed 30-12, values 248ba555, main aade011d4

## Status

- 30-12: draft written from the user's answers of 30-12. Critic's findings taken in. Nothing built, no test run.
- 01-01: tests first: 03ed692c2 (parts A to D).
- 02-01: A, B and C built. The user rejected the limit on questions: values 1 to 7 changed, part A's texts are done again, failing tests first.
