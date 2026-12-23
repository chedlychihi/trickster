<!-- template: spec v4 -->
# Stale specs get a refine round before work starts (story #894)

Feature: an agreed spec remembers the state of main it was agreed on; when main changed in its area since, the change is compared with the spec before a test-writer or builder starts, and
  the owner is asked only when a line of the spec no longer fits. Agreed values that change get a round too.
Goal: the owner, 11-12 and 12-12: specs written early hold wrong facts by the time they are built. Model run: #891's tests assumed a store the owner had since replaced.
Who: the owner (answers the round); the main conversation (runs it); the test-writer, the builder and Codex (held until then).
Flow:
  1. The owner agrees on a spec → its `Owner:` line also records main's commit.
  2. Other stories merge and change files or folders this spec names.
  3. The story is to start → held: the line names the merged stories and the files.
  4. The main conversation compares the change with the spec. Nothing affected → one line in the spec and in the chat, the story starts.
  5. Something affected → the critic reads it, one short round, the owner's answer, a new `Owner:` line, the story starts.
Who can do what: the round's answers are the owner's; the line is written by `trickster story spec-ready <id> --agreed` (#857), refused to a subagent.
Created / changed: one part in the `Owner:` line; nothing else is stored.
Ends / cleanup: the line lives with the spec.
Settings: `work.profiles.<name>.staleSpecs` (value 7).
Notifications: the round only; a batch's stale specs come in one round.
Reuse: `specReady` of #857 (one more condition, so every door has it), `scripts/story/specs.js` `specSources` and `filesIn` (a spec's files), `scripts/story/cards.js` `covers`, `scripts/story/overlap.js`
  (`planner.sharedFiles` left out), `scripts/story/specs.js` `runGit`.
Not included: judging by itself whether a change matters; specs of stories whose tests are already written; changing a spec without the owner.
Open questions: none.

## Use cases

- The owner wants no build on old facts when other stories merged since the yes → Spec value 2
- The owner wants to see what changed when a story is held → Spec value 3
- The owner wants no question when the change does not matter → Spec value 4
- The owner wants a round when the agreed values themselves changed → Spec value 5
- The owner wants one round and not ten when a batch is planned → Spec value 6
- The owner wants to drop or join a story when another one made it needless → Spec value 4
- The owner wants a night run without old specs when they leave → Spec value 6
- A teammate wants the same answer on their clone when the spec was agreed elsewhere → Spec value 1

## User journeys

First and daily:
- 1. a spec is agreed 2. nothing it names changes 3. the test-writer starts without a question → test: stale-fresh
- 1. a spec is agreed 2. a merge changes its file 3. the start is held 4. the round 5. the start passes → test: stale-held
Failure and recovery:
- 1. the recorded commit is not in this clone 2. it is fetched 3. still unknown: the whole spec is compared again → test: stale-unknown
Another person or machine:
- 1. a teammate pulls the branch 2. the same line gives the same answer → test: stale-fresh
Leaving and off:
- 1. the owner is away 2. an unaffected story goes on, an affected one is skipped and named in the return report → test: stale-away
- 1. `staleSpecs` is `warn` 2. the line is printed and the work goes on → test: stale-warn

## Spec values

1. The pin: `spec-ready --agreed` (and `--unattended`) writes `Owner: agreed <dd-mm>, values <hash8>, main <sha9>`, where `main` is the merge base of the story's branch and the base branch: the state
   that was read. A line without that part (a spec agreed before this) is pinned to the merge base at the commit that wrote the line.
2. Stale: since the pin, a merge on the base branch changed a file that the spec's `**Files and callers**` line names, changed a file in the same folder as one of them, or belongs to a story of the same track.
   Since #1172: without that line the paths are those of `## Touches`, its test rows left out; a path the base holds matches from the root only; the same track counts by itself only for a spec that names no path.
   Not counted: `planner.sharedFiles`, the version files, files under `docs/` except a merged story's own spec, and the story's own branch.
3. The refusal, at every door of `specReady`: `#<id>: the spec is stale: <n> merges since <dd-mm> touch its area: #<story> (<file>), …: compare them (trickster story spec-ready <id> --changes)`, at most 5, then
   `+<n> more`. `--changes` prints those merges, named files first, each with its story and the diff of the files that count; over 400 lines it prints the file list and how to read the rest.
4. The comparison: the main conversation reads the changes against the spec's flow, values and Touches.
   - Nothing affected: `trickster story spec-ready <id> --still-right "<why, in one line>"` adds `Checked: <dd-mm> at main <sha9>, <why>` under the `Owner:` line, commits that file and moves the pin. One line in the chat. No question.
   - Affected: the critic reads the spec and the changes (at most 5 findings), then one round, each question with before and after, and a way out: join the other story, duplicate, won't do, or a new spec. The yes writes a new
     `Owner:` line, which moves the pin.
   When in doubt it is affected. `--still-right` is refused when the `## Spec values` changed, and to a subagent.
5. The second trigger: the `## Spec values` changed after the `Owner:` line. The round of value 4, always with the owner: the critic reads the change, one round with before and after, a new `Owner:` line. Edits made during
   a round belong to it: the hash is taken once, when the line is written. #857's value 14 loses its sentence "No new critic is needed" in this story's branch, with the test that holds it.
6. In planning: `story plan --path` prints `Stale: #a (<title>), …` for the open stories with an agreed spec and no tests yet. Before a batch and before a night they are compared in one go, the next to be built first; what
   needs the owner comes in one round. Unattended, the same comparison runs, also after a merge of the run itself: an unaffected story goes on, an affected one is skipped and named in the return report with its reason.
   Since #1172: `story catch-up --merged <sha>` also prints one line per waiting spec (agreed, no tests or build, on hold too) that this merge counts for, whatever `merge.syncScope` says.
7. `work.profiles.<name>.staleSpecs`: `block` | `warn`; default `block` in every profile (light was `warn` until #1189). `warn` prints the line and goes on.
8. A story with a `tests-written` fact is not asked: its branch takes main in and its tests tell.
9. Cost: git commands only until a merge counts; then one read of a diff in the main conversation. No agent for an unaffected spec.

## Touches

**Files and callers**: `scripts/story/spec-ready.js` (made by #857: the condition, `--changes`, `--still-right`), `scripts/story/tracks.js` (`readPlan`, read only), `scripts/hooks/fact-guard.js`, `scripts/story/planner.js` (`planText`), `scripts/lib/config-work.js` (the knob), `scripts/story/needs-you.js`
  (`awayPlan`), `scripts/story/stale-specs.js` (new: which merges count), `scripts/story/spec-agree.js` (the pin), `scripts/story/cli-more.js` and `scripts/story/orchestrate.js` (they pass the store to the plan; the return report), `rules/feature-spec.md`, `skills/orchestrate/plan.md`, `skills/orchestrate/notice.md`, `agents/spec-reviewer.md`.
**Old tests**: the tests #857 writes for the `Owner:` line and value 14; `test/planner.test.js`, `test/story/spec-ready-agreed.test.js`, `test/unit/work-profiles.test.js`, `test/unit/stale-specs-more.test.js` (new).
**Lanes**: story, unit, docs.
**Build items**: 5.
**In flight**: after #857. #914 (part 2 of #909) changes `gather` in `scripts/story/orchestrate.js` after this one merges. #855 changes the plan's text and the away plan after this one.

## Alternatives and non-goals

A stored pin in the story list: another clone would not have it. A question at every change: declined 12-12, about one merge in three changes a file a given spec names (23 merges since 10-12). Named
files only: declined 12-12, #891 would still slip through. A list of files to ignore: not needed once an unaffected spec costs no question. Refining every old spec on each merge: many rounds for
stories that may never be built.

## Design probe

Uncovered: a change in a folder and track the spec does not touch → Not included
General form: one more condition of `specReady`; the same pin could tell a job card it is old
Wins: a wrong assumption costs one question and not a build and a review.
Cost: one diff read for most stories before they start; a question only for an affected one.
Changeability: what counts as a change is one function.

## Rollout

An optional knob. Specs agreed before are pinned through their own line, so the first plan after the update lists several as stale; each costs one comparison.

## Contract

New: the `main <sha9>` part of the `Owner:` line, the `Checked:` line, `spec-ready --changes`, `spec-ready --still-right`, `staleSpecs`, the plan's `Stale:` line. Changed: value 14 of `docs/specs/spec-ready.md`.

## Test plan

Journey stale-fresh (`test/journeys/stale-specs.test.js`):
  1. Agreed, then a merge of other files → the test-writer starts; a second clone gives the same answer
Journey stale-held (`test/journeys/stale-specs.test.js`):
  1. A merge changes a named file → each door refuses with the file, story and PR
  2. `--changes` prints those merges alone; `--still-right` writes the `Checked:` line and the door opens; a new `--agreed` opens it too
  3. Refused: `--still-right` from a subagent, without a reason, with changed values, with other edits in that file → nothing written
  4. Race: a merge lands between the check and the start → held again
Journey stale-unknown (`test/journeys/stale-specs.test.js`):
  1. The pin is not in the clone → fetched; unknown everywhere → held, the line asks for a comparison of the whole spec
Journey stale-away (`test/journeys/stale-specs.test.js`):
  1. Away → an unaffected story goes on, one without a `Checked:` line is skipped and named
  2. A merge of the run itself makes the next one stale → compared again
Journey stale-warn (`test/unit/stale-specs.test.js`):
  1. `warn` → printed, the start passes; an unknown value is refused by the config check
Rules (unit tests): shared, version and docs files do not count, a merged spec does; same folder; same track; patterns; a branch behind main; an `Owner:` line without `main`; changed values ask for a critic again; a story with tests is not asked.
First real run: #892 and #855, agreed 12-12 before this lands.
Test files: `test/journeys/stale-specs.test.js`, `test/unit/stale-specs.test.js`

## Critique

Critic: spec-reviewer 12-12 at 4ad3ebad, 8 findings
- a busy batch would hold nearly every spec, again and again → owner: a question only when the spec is affected
- "the same area" of 11-12 is missing → owner: the same folder or the same track counts too
- the pin is wrong when the branch is behind main → Spec value 1
- unattended, one merge stops the rest of the night → owner: an unaffected story goes on
- the second trigger would fire on its own round → Spec value 5
- a merged spec is the best sign of an overlap and is left out with `docs/` → Spec value 2
- check only at the start, not at every door → declined: #857 has one function for all doors, so it costs nothing more
- `warn` for every profile until it is measured → declined: an unaffected spec costs no question any more
Owner: agreed 12-12, values 7073c9e8

## Status
agreed 12-12. Tests first: 99c897a6; code 34333174; texts and the fact-guard on feature/a-894-stale-specs.

14-12: a third trigger, the owner's ideas that joined the story without an answer in its `## Critique` (docs/specs/idea-joins-story.md, #946).
