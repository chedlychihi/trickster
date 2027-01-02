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

## Old tests

**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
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
| test/story/next-start.test.js | update | the planning line | B |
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
