<!-- template: spec v4 -->
# Stale specs get a refine round before work starts (story #894)

Feature: an agreed spec remembers the state of main it was agreed on; when main changed its files since, or its agreed values changed, no test-writer or builder starts until a short
  round with the owner brought it up to date.
Goal: the owner, 11-12 and 12-12: specs written early hold wrong facts by the time they are built. Model run: #891's tests assumed a store the owner had since replaced.
Who: the owner (answers the round); the main conversation (runs it); the test-writer, the builder and Codex (held until then).
Flow:
  1. The owner agrees on a spec → its `Owner:` line also records main's commit.
  2. Other stories merge and change files this spec names.
  3. The story is to start → held: the line names the merged stories and the files.
  4. The main conversation compares the change with the spec, the critic reads what moved, one short round follows.
  5. The owner confirms or changes the spec → a new `Owner:` line, the story starts.
Who can do what: the round's answers are the owner's; the line is written by `trickster story spec-ready <id> --agreed` (#857), refused to a subagent.
Created / changed: one part in the `Owner:` line; nothing else is stored.
Ends / cleanup: the line lives with the spec.
Settings: `work.profiles.<name>.staleSpecs` (value 7).
Notifications: the round only; a batch's stale specs come in one round.
Reuse: `specReady` of #857 (one more condition, so every door has it), `scripts/story/specs.js` `specSources` and `filesIn` (a spec's files), `scripts/story/cards.js` `covers`, `scripts/story/overlap.js`
  (`planner.sharedFiles` left out), `scripts/story/specs.js` `runGit`.
Not included: judging by itself whether a change matters; specs of stories whose tests are already written; changing a spec without the owner.
Open questions: 1. which changed files make a spec stale; 2. what happens unattended.

## Use cases

- The owner wants no build on old facts when other stories merged since the yes → Spec value 2
- The owner wants to see what changed when a story is held → Spec value 3
- The owner wants a quick yes when the change does not matter → Spec value 4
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
- 1. the recorded commit is not in this clone 2. it is fetched 3. still unknown: the start is held and says so → test: stale-unknown
Another person or machine:
- 1. a teammate pulls the branch 2. the same line gives the same answer → test: stale-fresh
Leaving and off:
- 1. the owner is away 2. a held story is left out of the run and named in the return report → test: stale-away
- 1. `staleSpecs` is `warn` 2. the line is printed and the work goes on → test: stale-warn

## Spec values

1. The pin: `spec-ready --agreed` (and `--unattended`) writes `Owner: agreed <dd-mm>, values <hash8>, main <sha9>`, the base branch's commit on the remote at that moment. A line without
   the `main` part (a spec agreed before this) is pinned to the line's own commit.
2. Stale: between the pin and the base branch now, a file changed that the spec's `**Files and callers**` line names. Not counted: `planner.sharedFiles`, the version files, files under
   `docs/`, and the changes of the story's own branch. A named folder or pattern counts as every file it covers.
3. The refusal, at every door of `specReady`: `#<id>: the spec is stale: <n> of its files changed on <base> since <dd-mm>: <file> (#<story>, PR <n>), …`, at most 5, then `+<n> more`.
   `trickster story spec-ready <id> --changes` prints the diff of exactly those files since the pin.
4. The round: the main conversation reads that diff against the spec. Nothing in the spec is touched by it: one question, `Still right: build it`. Else the critic reads the spec and the diff (at most 5
   findings), then one round, each question with before and after. The answers always include a way out: join the other story, duplicate, won't do, or a new spec. The yes
   writes a new `Owner:` line, which moves the pin.
5. The second trigger: the `## Spec values` changed after the `Owner:` line. Same round: the critic reads the change, one question round with before and after, a new `Owner:` line. This replaces the
   sentence "No new critic is needed" in value 14 of `docs/specs/spec-ready.md`.
6. In planning: `story plan --path` prints `Stale: #a (<title>), …` for the open stories with an agreed spec and no tests yet. Before a batch and before a night they are refined in one round, the next to be
   built first. Unattended, no stale spec is refined: the story is skipped and the return report names it.
7. `work.profiles.<name>.staleSpecs`: `block` | `warn`; default `warn` for light, `block` for normal, turbo and night. `warn` prints the line and goes on.
8. A story with a `tests-written` fact is not asked: its branch is rebased and its tests tell.
9. Cost: one `git diff --name-only` per story asked, no model call until a file really changed.

## Touches

**Files and callers**: `scripts/story/spec-ready.js` (made by #857: the condition, `--changes`), `scripts/story/planner.js` (`planText`), `scripts/lib/config-work.js` (the knob), `scripts/story/needs-you.js`
  (`awayPlan`), `rules/feature-spec.md`, `skills/orchestrate/plan.md`, `skills/orchestrate/notice.md`, `agents/spec-reviewer.md`.
**Old tests**: the tests #857 writes for the `Owner:` line and value 14; `test/planner.test.js`.
**Lanes**: story, unit, docs.
**Build items**: 4.
**In flight**: after #857. #855 changes the plan's text and the away plan after this one.

## Alternatives and non-goals

A stored pin in the story list: another clone would not have it. Comparing areas or meanings: a guess, and the diff of named files is a fact. Refining every old spec on each merge: many rounds for
stories that may never be built.

## Design probe

Uncovered: a change in a file the spec forgot to name → Not included
General form: one more condition of `specReady`; the same pin could tell a job card it is old
Wins: a wrong assumption costs one question and not a build and a review.
Cost: one question per stale story; a busy file such as `notice.md` could make most specs stale.
Changeability: what counts as a change is one function.

## Rollout

An optional knob. Specs agreed before are pinned to their own line's commit, so the first plan after the update may list several as stale.

## Contract

New: the `main <sha9>` part of the `Owner:` line, `spec-ready --changes`, `staleSpecs`, the plan's `Stale:` line. Changed: value 14 of `docs/specs/spec-ready.md`.

## Test plan

Journey stale-fresh (`test/journeys/stale-specs.test.js`):
  1. Agreed, then a merge of other files → the test-writer starts; a second clone gives the same answer
Journey stale-held (`test/journeys/stale-specs.test.js`):
  1. A merge changes a named file → each door refuses with the file, story and PR
  2. `--changes` prints that diff alone; a new `--agreed` → the door opens
  3. Race: a merge lands between the yes and the start → held again
Journey stale-unknown (`test/journeys/stale-specs.test.js`):
  1. The pin is not in the clone → fetched; unknown everywhere → held, the line says so
Journey stale-away (`test/journeys/stale-specs.test.js`):
  1. Away → the stale story is not in the plan and is named
Journey stale-warn (`test/unit/stale-specs.test.js`):
  1. `warn` → printed, the start passes; an unknown value is refused by the config check
Rules (unit tests): shared, version and docs files do not count; patterns; an `Owner:` line without `main`; changed values ask for a critic again; a story with tests is not asked.
First real run: #892 and #855, agreed 12-12 before this lands.
Test files: `test/journeys/stale-specs.test.js`, `test/unit/stale-specs.test.js`

## Critique

## Status
draft 12-12 from the Q&A of 11-12 and the owner's second trigger of 12-12. Next: the critic, then one round.
