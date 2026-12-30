<!-- template: spec v4 -->
# Planning gets simpler (#1492)

Feature: Planning gets simpler (#1492)
Goal: You decide a story's design once, before its spec is written, and plan the list in one step.
Concepts: problem single source of truth; design front-loading (shift left), design it twice; implementation data-driven workflow; code workflow map moments
What it is: You get one question round per spec, one planning step for the list, and a session that goes on by itself.
Why: Many question rounds, three ways to plan and unused list parts cost questions, tokens and reading.
How it works for you: You answer one round about the design, then say yes once to the written spec; you say "replan" and say yes to one table.
What changes: The question rounds become one; sweep, replan and regroup become one; the unused list parts are gone.
Who: whoever plans and specs stories with trickster.

Flow:
  1. A story's turn comes → Claude reads the code and looks for what can go.
  2. One round: the smallest version, the recommended design, what stays out → your answers are recorded.
  3. Claude writes the spec, the critic reads all of it, findings are taken in → you get the file and say yes once.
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
- 1. A story's turn comes. 2. One round. 3. The spec file and one yes. → test: one-round
- 1. "replan". 2. One table. 3. One yes, and the list is changed. → test: planning
Failure and recovery:
- 1. An update stops halfway. 2. The backup is put back, as for every format step. → test: update-28
Another person or machine: a clone not updated yet refuses the newer format, as today. → test: update-28
Leaving and off:
- 1. The user is away. 2. The planning table waits as a proposal; nothing moves. → test: planning

## Parts

| Part | One concern | Build items |
|---|---|---|
| A | one round per spec: texts and printed lines | 3 |
| B | planning and session start as moments | 4 |
| C | the re-check of old points goes, with its setting | 3 |
| D | the unused list parts go | 4 |

- Order A to D. C makes the one format step 28, D extends it before the merge.

## Spec values

**How a spec is made**

1. Claude reads the code the story touches first. Then ONE round (one question-tool call, at most 4 questions) shows:
   - the smallest version, or dropping the story;
   - the recommended design, with what the user gets, loses and pays;
   - a third only when it is really different;
   - what stays out.
2. It replaces the play-back, scope round, assess question, UX questions and every round after the draft. What did not fit takes the recommended answer, a "Chosen for you" line in the spec, shown with the yes.
3. An idea is recorded at once. Its round ends with "spec now or save"; on "save" the answers stay on the idea.
4. Related stories get one round for the group; the answers are recorded on each story.
5. Only a story whose answers would give the user something different gets a round. Any other gets one line, "one way only: X, say no to discuss", recorded as its first round.
6. The spec is written from the answers. The critic then reads the written spec in full. The user gets the file and says yes once; a question joins that yes only for something new. Assessing and references are offered in one line of the round only when they pay off, with the reason.
7. Unattended: a round nobody answered still waits. After an answered round the recommended answers are taken and listed in the return report.

**How the stories are ordered**

8. One planning step replaces sweep, replan and regroup. One table (take in, merge, drop, next order, each with its reason), one yes. It is due:
   - when the user asks ("replan", "sweep", "regroup" or "plan the line");
   - when at most three stories above the line can still start: not started, not held, waiting for nothing;
   - before a night run.
9. A blocker or a wanted idea moves one story with `story move`; it starts no planning. Agreed stories join the line at once.
10. At session start Claude says in a few lines what is next and carries on. It asks only when something under "Needs you" waits or planning is due.
11. The steps of both stand in the one step list, as moments.

**What goes**

12. Every line under "Agreed to go" in `docs/features/planning.md` is out of the product. The update turns a track's open "still to do" lines into ideas of that track, removes copied stories of another clone and `pointsDays`, and prints one line per kind with its count.
13. The user's plan commands in help and docs are `trickster story status` and `trickster next`; the others stay for Claude.

## The moments

Two entries join `MOMENTS` (skill `orchestrate`); printing, phrase rule and `trickster next <moment>` stay as they are.

| `planning` | Opens on "replan", "sweep", "regroup", "regroup the stories", "plan the line", "plan the next stories" |
|---|---|
| `facts` | `trickster story orchestrate --fix`; open GitHub issues become ideas (`batch.md`) |
| `read` | read the ideas and open stories, in full with the log where you want to merge or drop; move nothing yet |
| `cut` | for each, ask first what can go: drop, merge or make it smaller |
| `table` | one table: take in, merge, drop, next order, each with its reason; one question. Unattended: a proposal |
| `write` | after the yes, in the safe order of `plan.md`; say how many were taken in, merged and dropped |
| `go` | start the first story of the new order |

| `session-start` | Opens on "orchestrate", "/orchestrate", "/trickster:orchestrate" |
|---|---|
| `sync` | bring this clone up to date, silently (skill sync) |
| `health` | `trickster doctor`: fix what it names; say the mode only when it is not Normal |
| `dashboard` | `trickster dashboard --ensure`: say its address |
| `list` | `trickster story orchestrate --fix` |
| `due` | start the weekly job a `Due:` line names |
| `go` | say in a few lines what is next and go on; ask only what is under "Needs you", or when planning is due |

- The hotfix moment's `report` step loses "ask the assess question".
- `next-start.js` ends its line with `Planning is due: trickster next planning`: on "Line reached", and on a new line `Line nearly reached: <n> can still start.` for one to three. Unattended text stays.

## What goes, and what stays possible

| Goes | What the user can still do | Test that keeps it |
|---|---|---|
| Play-back, scope, assess, UX and later rounds | decide the design or drop the story before anything is written; every spec keeps its critic | one-round |
| Sweep, replan, skill `regroup` | take in ideas, merge without losing words, drop | planning |
| The session start question | start, see what is next, move the line by saying so | session-start |
| `story decision`, `decisions`, `round` | record a decision on its story (`story log --kind decision`) | `test/story/start-list.test.js` |
| `story points`, `pointsDays`, `Points due on` | have a story checked before its build ("Start check") | Rules |
| Milestone, "next up", release priority, the release gap import | order by the list; mark a ship blocker (`--tag ship-blocker`) | `test/story/story-pipeline.test.js` |
| A track's "still to do", `add --from-track`, `step move --to track` | keep a later wish as an idea on a track | update-28 |
| Copied stories of the other clone | tell clones apart by letter; its facts stay refused here | `test/unit/two-clones.test.js` |

## Not included

- How screens are drawn and picked: stays until "Screens get simpler" (#1493).
- The night run's own flow (#1491) and the eight small faults (#1534).
- New gates, records or settings.

## Touches

**Files and callers**

| File | Change | Part |
|---|---|---|
| `rules/feature-spec.md` | holds the round once (values 1 to 7) | A |
| skills `feature-build`, `orchestrate` (`idea`, `list`, `notice`, `modes`, `preparation`, `SKILL`) | their copies go, a pointer stays | A |
| agents `spec-reviewer`, `spec-writer`; skills `assess`, `references`, `questions`; rules `playbook-loop`, `story-writing`, `design-probe`, `visual-templates`, `chat-messages`, `ux-references`; `CLAUDE.md`, `docs/rules/team-playbook.md` | the old rounds' words | A |
| `scripts/hooks/guided-collab.js`, `scripts/story/spec-ready.js` | printed words; `firstRound` keeps its logic and text | A |
| `scripts/story/workflow-map-steps.js`, `workflow-map-others.js` | hotfix step, two moments, no `regroup` row | A, B |
| `scripts/story/next-start.js` (caller `orchestrate.js`: cleanup on "Line reached" only) | the planning line | B |
| skills `orchestrate` (`SKILL`, `list`, `plan`, `batch`, `preparation`), `checkup` | "The sweep", "When" and the start text go; `plan.md` takes regroup's safe order | B |
| `skills/regroup/` | deleted | B |
| `scripts/story/points.js`, `points-apply.js` | deleted; callers `codex/jobs.js`, `hooks/start-list.js`, `cli-cards.js`, `cli-status.js`, `cli.js`, `orchestrate.js`, `status.js`, `lib/config-work.js` | C |
| `scripts/lib/migrations.js`, `config.js`, `usage.js` | format 28, help | C, D |
| `scripts/hooks/agent-verbs.js` | the gone verbs leave its list; every other refusal stays | C, D |
| `scripts/story/memory.js`, `track-todo.js` | deleted; callers `cli-more.js`, `cli.js`, `cli-status.js`, `tracks.js`, `checklist.js`, `steps.js` | D |
| `scripts/story/`: `extras`, `management`, `print`, `stories`, `store`, `restore`, `one-list`, `cli`, `cli-line`; `scripts/dashboard/actions-panel.js`, `rows.js` | milestone, `nextUp`, `release` | D |
| `scripts/story/`: `watcher`, `watcher-merge`, `print`, `restore`, `store` | copied stories; the refusal of another clone's facts stays | D |
| `docs/features/`: `planning`, `board`, `reviews-and-building`, `night-and-away` | the new way; "Agreed to go" deleted | A to D |

- Old migrations keep reading the old fields.

**Gone or changed**: gone `skills/regroup` (B); gone `story points` (C); gone `pointsDays` (C); gone `story decision` (D); gone `story decisions` (D); gone `story round` (D); gone `--from-track` (D); gone `--next-up` (D); gone `--release` (D); gone `story release-import` (D); gone `story track todo` (D)

**Old tests**: the table in `planning-gets-simpler-data.md`.
- Stay green: `start-list`, `before-build`, `ready-list`, `spec-ready-journeys` (the first-round gate).

**Lanes**: not tried.
**Build items**: 14.
**In flight**: no open pull request (30-12). "Screens get simpler" (#1493) shares `rules/feature-spec.md` and `skills/feature-build/SKILL.md`, specced again after this one.

## Alternatives and non-goals

| Option | Verdict |
|---|---|
| Round first, critic on the written spec (chosen) | design faults show before writing; the critic reads what will be built |
| Critic reads the designs before the user | rejected by the user 30-12: two runs, and most findings are about the written spec |
| Draft, critic, questions, as today | rejected: designs were dropped after drawings and text existed |

## Design probe

Uncovered: a big story that needs more than 4 questions -> Spec value 2.
General form: a planning or session step is one line in the moments list; no code per step.
Wins: fewer questions and rewritten specs; one place per rule; one skill and about 300 lines gone.
Cost: an idea's round comes later than today's play-back, after reading its code.
Changeability: a step's words change in one entry; the round's content in one rule.
Loop: opened by the story's turn, closed by the `Owner:` line; an open round shows under "Needs you".

## Rollout

- Config format 28, run by `trickster update` with its backup. A clone's own `pointsDays` goes too.
- B deletes the start and sweep texts in the same part: moments were already seen appearing in real use.
- Not proven: that it saves tokens or time. The retro compares ten stories with the ten before; worse: the dropped round comes back.

## Contract

- New: `trickster next planning`, `trickster next session-start`.
- Gone (list above): each refuses with the command that replaces it, or "gone". Config key `pointsDays`: gone, format 28.
- Kept: `story log --kind decision --first-round`, `spec-ready --agreed`.

## Test plan

Journey one-round (`test/docs/one-round-texts.test.js`):
  1. The rule holds the round once; no other rule, skill, agent or hook text orders a scope, assess or later round.
  2. The order reads round, draft, critic, yes.
  3. Refused: a spec-writer start by day without the recorded round, as today.
Journey session-start (`test/story/moments.test.js`):
  1. "orchestrate" → the six steps in order; an agent's report with that word → none.
Journey planning (`test/story/moments.test.js`, `test/story/next-start.test.js`):
  1. "replan" and `trickster next planning` → the same six steps.
  2. Four startable stories → no line; three → the planning line; none → "Line reached" with it.
  3. A held or waiting story is not counted; unattended → today's text.
Journey update-28 (`test/install/format-28.test.js`):
  1. A list with two open "still to do" lines, one built line, a copied story and `pointsDays` → two ideas on their track, the rest gone, counts printed.
  2. A second run changes nothing; a failed write puts the backup back.
Rules: each gone command names its replacement; help names the user's two plan commands; `plan.md` holds the safe merge order and "Start check".
Test files: `test/docs/one-round-texts.test.js`, `test/story/moments.test.js`, `test/story/next-start.test.js`, `test/install/format-28.test.js`

## Open questions

None.

## Critique

Not read yet.

## Status

- 30-12: draft written from the user's answers of 30-12. Nothing built, no test run.
