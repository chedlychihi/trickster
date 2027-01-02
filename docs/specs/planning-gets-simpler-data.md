<!-- template: spec -->
# Planning gets simpler: printed lines and old tests

Belongs to `planning-gets-simpler.md`.

## The moments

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

## What goes, and what stays possible

| Goes | What the user can still do | Test that keeps it |
|---|---|---|
| Play-back, scope, assess and UX as separate steps | decide the design or drop the story before anything is written; every spec keeps its critic | deep-rounds |
| Sweep, replan, skill `regroup` | take in ideas, merge without losing words, drop | planning |
| The session start question | start, see what is next, move the line by saying so | session-start |
| `story decision`, `decisions`, `round` | record a decision on its story (`story log --kind decision`) | `test/story/start-list.test.js` |
| `story points`, `pointsDays`, `Points due on` | have a story checked before its build ("Start check") | Rules |
| Milestone, "next up", release priority, the release gap import | order by the list; mark a ship blocker (`--tag ship-blocker`) | `test/story/story-pipeline.test.js` |
| A track's "still to do", `add --from-track`, `step move --to track` | keep a later wish as an idea on a track | update-28 |
| Copied stories of the other clone | tell clones apart by letter; the watcher still records its merges, any other fact of it is refused | `test/unit/two-clones.test.js` |

## Moments: steps, lines, counting

Two entries join `MOMENTS` (skill `orchestrate`); printing, phrase rule and `trickster next <moment>` stay as they are.

- `planning`: correct the list; read ideas and stories; ask what can go; one table and one question; write it in the safe order; start the first story.
- `session-start`: bring the clone up to date; doctor; dashboard; correct the list; start a due weekly job; say what is next and go on.
- No list printed ("continue", other words): the skill has `trickster next session-start` run, once, never on a completion notice.
- The hotfix moment's `report` step loses "ask the assess question".
- `next-start.js` ends its line with `Planning is due: trickster next planning`: on "Line reached", and on a new line `Line nearly reached: <n> can still start.` for three or fewer, zero too while work runs. The count is taken before the spec, overlap and places checks. A clone without a line stays as today.

## Counting settled findings

Value 6. One rule in `critiqueOf` and its callers (`spec-ready.js`, `steps-plan.js`).

| Case | Result |
|---|---|
| a second read is recorded, its head not written yet (either commit may be the short form) | 0 settled |
| a second read at the same commit with another number of findings, its head not written yet | 0 settled |
| no recorded read (another clone) | the newest head's number, not the sum of all heads |
| another "- " line under the newest head | counts as a settled finding, so notes are written without "- "; numbered lines are not required |
| the spec is agreed and its `Owner:` hash still matches | the commit match is not asked |

## Files of B to D

| File | Change | Part |
|---|---|---|
| `scripts/lib/migrations.js` (old steps) | keep reading the old fields | C, D |
| `scripts/story/next.js` | its usage names the moments | B |
| `agents/explore-cheap.md` | no points brief | C |
| `scripts/story/next-start.js` (caller `orchestrate.js`: cleanup on "Line reached" only) | the planning line | B |
| skills `orchestrate` (`SKILL`, `list`, `plan`, `batch`, `preparation`), `checkup` | "The sweep", "When" and the start text go; `plan.md` takes regroup's safe order | B |
| `skills/regroup/` | deleted | B |
| `scripts/story/points.js`, `points-apply.js` | deleted; callers `codex/jobs.js`, `hooks/start-list.js`, `cli-cards.js`, `cli-status.js`, `cli.js`, `orchestrate.js`, `status.js`, `lib/config-work.js` | C |
| `scripts/lib/migrations.js`, `config.js`, `usage.js` | format 28, help | C, D |
| `scripts/hooks/agent-verbs.js` | the gone verbs leave its list; every other refusal stays | C, D |
| `scripts/story/memory.js`, `track-todo.js` | deleted; callers `cli-more.js`, `cli.js`, `cli-status.js`, `tracks.js`, `checklist.js`, `steps.js` | D |
| `scripts/story/`: `extras`, `management`, `print`, `stories`, `store`, `restore`, `one-list`, `cli`, `cli-line` (the dashboard's field lists stay) | milestone, `nextUp`, `release` | D |
| `scripts/story/`: `watcher`, `watcher-merge`, `print`, `restore`, `store` | copied stories only; merge facts and refusals stay | D |

## Test plan of A

Journey deep-rounds:
  1. The rule holds the rounds in one place: no limit, the four topics, when they end. No text orders a separate scope or assess step, limits the questions of a spec, or says "no other round".
  2. The order reads rounds, draft, critic, yes; a finding that changes what the user gets is a round before the yes.
  3. Refused: a spec-writer start by day without the recorded round, as today.
  4. "Chosen for you" stands only beside unattended, and only for what the critic opens after finished rounds.
  5. No text writes a spec before the story's turn or the night's preparation, or goes on with the next ready stories; unattended "Line reached" names no specs to write.
  6. The rule says who decides what, what "enough" does, and that a big or risky story of a group gets rounds of its own; the prompt hook and the welcome line say rounds.
  7. By day, a held story, a waiting one, then one without a spec → `next:` names the third, "its question rounds", also while another builds; no place free → no such line.
  8. `preparation.md` step 4: after the preparation a `needs` line of a critic's round (the finished rounds are recorded) takes the recommended answer and is cleared, named in the recap; one from before the draft stays and the story waits.

Journey open-findings:
  1. Three findings, two with a line → `--agreed` is refused, the story does not wait for the yes. The third line → it does.
  2. Eight settled findings, then a second read with three → not settled until three lines stand under the new head; also not while the new read's head is not written. A note without "- " is no line.
  3. Round 1 kept as a note, rounds not finished → no spec-writer by day, no spec at night.
  4. No recorded read: two heads of 8, eight lines under the second → settled. An agreed spec with its hash unchanged stays agreed.

## Test plan of B to D

Rules: each gone command names its replacement; help names the user's two plan commands; `plan.md` holds the safe merge order and "Start check".

Not proven (rollout): that it saves tokens or time. The retro compares ten stories with the ten before; worse: the order of round and draft is looked at again, never the depth.

Journey session-start (`test/story/moments.test.js`):
  1. "orchestrate" → the six steps in order; an agent's report with that word → none.
Journey planning (`test/story/moments.test.js`, `test/story/next-start.test.js`):
  1. "replan" and `trickster next planning` → the same six steps.
  2. Four startable stories → no line; three, or none while work runs → the planning line; nothing open → "Line reached" with it.
     Three unstarted without a spec, or with all places taken → the planning line.
  3. Nothing below the line and no idea → no planning line. A held or waiting story is not counted; unattended → "Line reached: no new build." with its gaps.
Journey update-28 (`test/install/format-28.test.js`):
  1. A list with two open "still to do" lines, one of a dropped story, one built line, a retired track, a next up value, a copied story and `pointsDays` in the project and in the clone → ideas and note as in value 12, the rest gone, counts printed.
  2. A second run changes nothing; a failed write puts the backup back.

## Gone commands

- Each refuses with the command that replaces it, or "gone"; for `step move --to track` and the ten-line refusal: `story idea`, then `step drop`. Config key `pointsDays`: gone, format 28.

## Alternatives

| Option | Verdict |
|---|---|
| Round first, critic on the written spec (chosen) | design faults show before writing; the critic reads what will be built |
| One round of at most 4 questions per spec | agreed 30-12, rejected by the user 02-01: the rounds must be deep, a limit cuts the part that changes the result most |
| Critic reads the designs before the user | rejected by the user 30-12: two runs |
| Draft, critic, questions, as today | rejected: designs were dropped after drawings and text existed |

## Old tests

The first-round gate stays: `start-list` and `before-build` change only its words.

**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| test/docs/one-round-texts.test.js | rename | `deep-rounds-texts.test.js`, new words | A |
| test/story/start-list.test.js, test/story/before-build.test.js, test/lib/unattended-prep.test.js, test/lib/night-start.test.js, test/unit/planner-skills.test.js, test/story/phase4-orchestration.test.js | update | words of the rounds only | A |
| test/unit/workflow-map-events.test.js | update | settled findings under the newest head | A |
| test/docs/spec-ready-docs.test.js | update | new order; `--first-round` stays | A |
| test/docs/assess-skill.test.js | update | offered when it pays off | A |
| test/docs/short-messages-texts.test.js | update | `idea.md` | A |
| test/unit/references.test.js | update | offer inside the round | A |
| test/story/phase4-orchestration.test.js | update | two hook contexts | A |
| test/docs/phase4b-docs-targets.test.js | update | Reuse "before the round" | A |
| test/unit/workflow-wired-in-regressions.test.js | update | same words | A |
| test/story/moments.test.js | update | hotfix step; two moments | A, B |
| test/docs/regroup-texts.test.js | update | safe order in `plan.md` | B |
| test/docs/orchestrate-skill.test.js | update | no start question | B |
| test/lib/attended-away-rules.test.js | update | "planning", not "sweep" | B |
| test/unit/workflow-map.test.js | update | no `regroup` | B |
| test/story/next-start.test.js | update | A: `Write the specs of` goes, "question rounds" comes; B: the planning line | A, B |
| test/story/points-alarm.test.js | drop | part gone | C |
| test/story/points-marks.test.js | drop | part gone | C |
| test/story/points-net.test.js | drop | part gone | C |
| test/unit/points-rules.test.js | drop | with its helper | C |
| test/unit/typed-setting-chat.test.js | update | no points | C |
| test/unit/work-profiles.test.js | update | no points | C |
| test/unit/ready-sets-rules.test.js | update | no points | C |
| test/unit/git-address-guard.test.js | update | no points | C |
| test/docs/phase4b-docs.test.js | update | skill list, points | B, C |
| test/story/story-caller-verbs.test.js | update | gone commands | C, D |
| test/install/format-28.test.js | keep | new: names the old kinds on purpose, to prove the update converts or refuses them | C, D |
| test/story/track-todo.test.js | drop | ideas half into update-28 | D |
| test/story/story-pipeline.test.js | update | no release, next up | D |
| test/unit/two-clones.test.js | update | no copies | D |
| test/helpers/legacy-phase3-3.js | update | the decision and round steps go; the rest stays | D |
| test/story/phase3-stories.test.js | update | loads that helper | D |
| test/story/story-agent-guard.test.js | update | no points, release import or track todo verbs | C, D |
| test/story/story-set-parent.test.js | update | its flag hint names another flag | D |
| test/install/hook-timeouts-attacks.test.js | keep | the word is a log kind | D |
| test/lib/story-migration.test.js | keep | the word is a log kind | D |
| test/story/story-types.test.js | keep | the word is a log kind | D |
| test/unit/story-management-mains.test.js | keep | the word is a log kind | D |
| test/unit/story-readers.test.js | keep | the word is a log kind | D |
| test/helpers/legacy-phase3-1.js | update | no next up | D |
| test/dashboard/new-story-actions.test.js | update | no milestone in edit and undo | D |

## Spec values

In `planning-gets-simpler.md`.

## Test plan

In `planning-gets-simpler.md`; part A and B to D above.

## Status

In `planning-gets-simpler.md`.
