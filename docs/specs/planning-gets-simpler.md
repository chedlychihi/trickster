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

1. Claude reads the code the story touches first. Then deep question rounds (question tool), as many as the story needs; no limit on questions or rounds. They dig into, whenever the story has it:
   - goal and better concept: what the user really wants, the established concept, how comparable tools do it, what can be simpler or go;
   - design choices;
   - daily use and screens: the steps, what the user sees, rough looks, small comforts;
   - edge cases and failures: who may do what, settings, how it starts and ends.

   The design choices show:
   - the smallest version, or dropping the story;
   - the recommended design, with what the user gets, loses and pays;
   - a third only when it is really different;
   - what stays out.
2. Each round digs into the last answers. The rounds end when Claude can name no open decision and the user has nothing to add; the last round asks that. They replace the separate play-back, scope, assess and UX steps. While the user is there Claude decides alone only technical details (file names, code structure, exact wording); all that changes what the user sees, gets or pays is asked.
3. An idea is recorded at once. Its rounds end with "spec now or save"; on "save" the answers stay on the idea.
4. Related stories get their rounds as a group; the answers are recorded on each story. A big or risky story in it also gets rounds of its own.
5. Only a story whose answers would give the user something different gets rounds. Any other gets one line, "one way only: X, say no to discuss", recorded as its first round.
6. The spec is written from the answers. The critic then reads the written spec in full. A finding that changes what the user gets is asked in its own deep round, before the yes, and the spec follows the answers. Then the user gets the file and says yes. Assessing and references are offered in one line of a round only when they pay off, with the reason.
7. Unattended: a round nobody answered still waits. After answered rounds the recommended answers are taken for what is still open: a "Chosen for you" line each in the spec, listed in the return report. "Chosen for you" exists only unattended.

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

Two entries join `MOMENTS` (skill `orchestrate`); printing, phrase rule and `trickster next <moment>` stay as they are.

- `planning`: correct the list; read ideas and stories; ask what can go; one table and one question; write it in the safe order; start the first story.
- `session-start`: bring the clone up to date; doctor; dashboard; correct the list; start a due weekly job; say what is next and go on.
- The phrases and printed lines: `planning-gets-simpler-data.md`.
- No list printed ("continue", other words): the skill has `trickster next session-start` run, once, never on a completion notice.
- The hotfix moment's `report` step loses "ask the assess question".
- `next-start.js` ends its line with `Planning is due: trickster next planning`: on "Line reached", and on a new line `Line nearly reached: <n> can still start.` for three or fewer, zero too while work runs. The count is taken before the spec, overlap and places checks. Unattended text and a clone without a line stay as today.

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
| `scripts/hooks/guided-collab.js`, `scripts/story/spec-ready.js` | printed words; `firstRound` keeps its logic and text | A |
| `scripts/story/workflow-map-steps.js`, `workflow-map-others.js` | hotfix step, two moments, no `regroup` row | A, B |
| `scripts/story/next.js` | its usage names the moments | B |
| `agents/explore-cheap.md` | no points brief | C |
| `scripts/story/next-start.js` (caller `orchestrate.js`: cleanup on "Line reached" only) | the planning line | B |
| skills `orchestrate` (`SKILL`, `list`, `plan`, `batch`, `preparation`), `checkup` | "The sweep", "When" and the start text go; `plan.md` takes regroup's safe order | B |
| `skills/regroup/` | deleted | B |
| `scripts/story/points.js`, `points-apply.js` | deleted; callers `codex/jobs.js`, `hooks/start-list.js`, `cli-cards.js`, `cli-status.js`, `cli.js`, `orchestrate.js`, `status.js`, `lib/config-work.js` | C |
| `scripts/lib/migrations.js`, `config.js`, `usage.js` | format 28, help | C, D |
| `scripts/hooks/agent-verbs.js` | the gone verbs leave its list; every other refusal stays | C, D |
| `scripts/story/memory.js`, `track-todo.js` | deleted; callers `cli-more.js`, `cli.js`, `cli-status.js`, `tracks.js`, `checklist.js`, `steps.js` | D |
| `scripts/story/`: `extras`, `management`, `print`, `stories`, `store`, `restore`, `one-list`, `cli`, `cli-line`; `scripts/dashboard/actions-panel.js`, `rows.js` | milestone, `nextUp`, `release` | D |
| `scripts/story/`: `watcher`, `watcher-merge`, `print`, `restore`, `store` | copied stories only; merge facts and refusals stay | D |
| `docs/features/`: `planning`, `board`, `reviews-and-building`, `night-and-away` | the new way; "Agreed to go" deleted | A to D |

- Old migrations keep reading the old fields.

**Gone or changed**: gone `skills/regroup` (B); gone `story points` (C); gone `pointsDays` (C); gone `story decision` (D); gone `story decisions` (D); gone `story round` (D); gone `--from-track` (D); gone `--to track` (D); gone `--next-up` (D); gone `--release` (D); gone `story release-import` (D); gone `story track todo` (D)

**Old tests**: the table in `planning-gets-simpler-data.md`.
- Stay green: `start-list`, `before-build`, `ready-list`, `spec-ready-journeys` (the first-round gate).

**Lanes**: not tried.
**Build items**: 14.
**In flight**: no open pull request (30-12). "Screens get simpler" (#1493) shares `rules/feature-spec.md` and `skills/feature-build/SKILL.md`, specced again after this one.

## Alternatives and non-goals

| Option | Verdict |
|---|---|
| Round first, critic on the written spec (chosen) | design faults show before writing; the critic reads what will be built |
| One round of at most 4 questions per spec | agreed 30-12, rejected by the user 02-01: the rounds must be deep, a limit cuts the part that changes the result most |
| Critic reads the designs before the user | rejected by the user 30-12: two runs, and most findings are about the written spec |
| Draft, critic, questions, as today | rejected: designs were dropped after drawings and text existed |

## Design probe

Uncovered: a story whose rounds never settle: the user says "enough" or saves it -> Spec value 2.
General form: a planning or session step is one line in the moments list; no code per step.
Wins: fewer rewritten specs, real decisions made by the user; one place per rule; one skill and about 300 lines gone.
Cost: an idea's round comes later than today's play-back, after reading its code.
Changeability: a step's words change in one entry; the round's content in one rule.
Loop: opened by the story's turn, closed by the `Owner:` line; an open round shows under "Needs you".

## Rollout

- Config format 28, run by `trickster update` with its backup. A clone's own `pointsDays` goes too.
- B deletes the start and sweep texts in the same part: moments were already seen appearing in real use.
- Not proven: that it saves tokens or time. The retro compares ten stories with the ten before; worse: the order of round and draft is looked at again, never the depth.

## Contract

- New: `trickster next planning`, `trickster next session-start`.
- Gone (list above): each refuses with the command that replaces it, or "gone"; for `step move --to track` and the ten-line refusal: `story idea`, then `step drop`. Config key `pointsDays`: gone, format 28.
- Kept: `story log --kind decision --first-round`, `spec-ready --agreed`.

## Test plan

Journey deep-rounds (`test/docs/deep-rounds-texts.test.js`, renamed from `one-round-texts`):
  1. The rule holds the rounds in one place: no limit, the four topics, when they end. No text orders a separate scope or assess step, limits the questions of a spec, or says "no other round".
  2. The order reads rounds, draft, critic, yes; a finding that changes what the user gets is a round before the yes.
  3. Refused: a spec-writer start by day without the recorded round, as today.
  4. "Chosen for you" stands only beside unattended, and only for what is still open.
Journey session-start (`test/story/moments.test.js`):
  1. "orchestrate" → the six steps in order; an agent's report with that word → none.
Journey planning (`test/story/moments.test.js`, `test/story/next-start.test.js`):
  1. "replan" and `trickster next planning` → the same six steps.
  2. Four startable stories → no line; three, or none while work runs → the planning line; nothing open → "Line reached" with it.
     Three unstarted without a spec, or with all places taken → the planning line.
  3. Nothing below the line and no idea → no planning line. A held or waiting story is not counted; unattended → today's text.
Journey update-28 (`test/install/format-28.test.js`):
  1. A list with two open "still to do" lines, one of a dropped story, one built line, a retired track, a next up value, a copied story and `pointsDays` in the project and in the clone → ideas and note as in value 12, the rest gone, counts printed.
  2. A second run changes nothing; a failed write puts the backup back.
Rules: each gone command names its replacement; help names the user's two plan commands; `plan.md` holds the safe merge order and "Start check".
Test files: `test/docs/deep-rounds-texts.test.js`, `test/story/moments.test.js`, `test/story/next-start.test.js`, `test/install/format-28.test.js`

## Open questions

None.

## Critique

Critic: spec-reviewer opus at b98f832ae, 8 findings
- 1: typed values would vanish unnamed → Spec value 12
- 2: no planning line at zero while work runs → The moments
- 3: planning due never closed → Spec value 10
- 4: session start without a printed list → The moments
- 5: `step move --to track` not listed as gone → Gone or changed, Contract
- 6: three callers missing → Files and callers
- 7: two old tests missing → data file
- 8: what stays of the other clone's facts → What goes
Owner: agreed 30-12, values 248ba555, main aade011d4

## Status

- 30-12: draft written from the user's answers of 30-12. Critic's findings taken in. Nothing built, no test run.
- 01-01: tests first: 03ed692c2 (parts A to D).
