<!-- template: spec -->
# Three things: the conversion, row by row

Part of `story-three-things.md`.

## Spec values

Every section below, up to the Test plan.

## Conversion

The first row that fits wins.

| Today | After |
|---|---|
| a part or main that is done, never reopened | unchanged; a part gets "was part of #<id>: <title>" in its log |
| a main that was reopened, has open lines of its own, or has a branch (here #965, #967, #20, #34, #84) | stays an open story; its open parts are stories right after it |
| a main whose only merged PR held specs | stays an open story; its open parts as in the next row but one |
| a main with a merged code PR or merged parts | done; its open parts are stories in its place, in their order |
| a main with open parts and nothing merged | a story; an open part without a branch, PR or agent becomes a line and is ended "put into", one with any of them stays a story |
| a main that only groups, with no open part | ended "dropped: was a theme" |
| any other story with a merged code PR and no end (its spec was agreed, it has a branch) | done, at the day of the merge; a reopened one stays open |
| an idea under a main | stays an idea, "was part of" in its log |
| an idea that has parts (here #689) | stays an idea; its open parts are stories in their place |
| a hold in words / of a done story | "ask the user", asked again after `waitDays` / cleared |
| `tag`, `milestone`, `note` | one log line each; `tag: ship-blocker` on an open story stays (the night and Away merges read it) |
| resolutions duplicate and moved / wont-do and parked | "put into" / "dropped", with their reason and time |
| open steps that are reports | log |
| an open line of a story that is done after the conversion | ended "before the update", with a log line; never under "Needs you" |
| track "General" | goes; its stories have no track, and that is no gap any more |

Counts that must match:
- all entries, and ideas by themselves
- open stories before = open after + parts that became lines + mains that ended
- lines before + those parts = lines after + lines ended "before the update"
- ends by kind; running work is the same list; each ended part names its line

What no rule can know goes to the clean start: it reopens the test clean-up (#64), which counts as done by its merged parts, and ends the themes that stayed open.

**Clean start**: it shows the open lines of #20, #34, #64 and #84 in its table; each is kept, moved to the track or dropped, before their next merge.

## The update

- The rules that say which main is done (`mains.js`, `stageWithParts`) are copied into `three-things-migration.js` before part E changes them; step 22 takes its printed numbers from there.
- `upkeep.askFirst` (step 20) and what `migrate-types.js` needs of `mains.js` move there too.
- `migrate-*.js` and `placement-migration.js` keep reading `parent` and `level`: they read old lists.
- Old facts stay readable: `triaged`, `main-*` and the old resolved kinds are replayed by the table above.
- This repository's `trickster.config.json` goes to 23 in its own PR right after the update: GitHub's check runs this branch with the released copy, whose format is 22.

## Done

- `files` is worked out where the fact is saved (`store.record` and the watcher's `recordPrs`), from `git diff --name-only <merge>^1 <merge>`; writers pass nothing.
- A merge commit git cannot read has no `files`, and that counts as work.

## Ends and holds

| Kind | Counts as done above the line | A story that waits for it |
|---|---|---|
| done | yes | is free |
| answered | yes | is free |
| put into | no, Y counts | waits for Y |
| dropped | no | asks the user |

- The round-cap answer "drop" ends as dropped.
- `--ask` replaces `--words`: `hold.ask` stays the date of the next question, after `waitDays`.
- The mark `freed` stays (`overlap.js`, "Free again").
- `story step … parked` goes: `step move --to track`.

## Command forms

- `story tick <id> <n>` without a commit is refused with the new form. `untick` stays.
- The commit must be reachable from the branch's head, so a line that came in from main counts.

## The parts

- A: files of a merged PR kept with the merged fact · Done rows · goes-back rows · git only
- B: the check in `ready()` · tick with a commit, `step move` · lines at a new yes · the line's agent, "Needs you" after a merge past the gate
- C: `put` and the spec's yes · `end`, old commands answer · holds with an end · agent guard and Away rule
- D: still to do · `accept`, `--file` · number of ideas · `--gap` in "Line reached"
- E: stage and in-flight limit · start check and cards · story check · status, needs-you
- F: needs list and plan rows · the page's hold, "Not doing" and milestone · a tick on the page
- G: `triage-*`, `sweep*` (`ownerRefusal` moves to `waits.js`) · `mains`, `upkeep`, `parent-repair`, `related` · `list-notes`, `resolve` · tests
- H: conversion · counts · way back
- I: skills · rules and agents · the clean start's text · change note, old specs marked

Files a later part changes again: B: `sync.js` · C: `cli.js`, `resolve.js` · D: `cli-inbox.js`, `status.js` · E: `check-invariants.js`, `management-facts.js`, `status.js`, `store.js`, `one-list.js`, `spec-parts.js`, `next-start.js`, `planner.js`, `needs-you.js`, `inbox.js`, `sync.js`, `watcher.js` · G: `cli.js`, `cli-inbox.js`, `orchestrate.js`, `store.js`, `watcher.js`, `spec-agree.js` · H: `one-list.js`, `store.js`.

- G: `list-notes.js` stays to read and close old lists. `punchList` (new lists) goes: a slow or flaky file becomes an idea, one per file and kind. The in-flight limit moves to `one-list.js`.

## Old tests

The affected-tests list of each part finds the rest. `test/codex/phase7-codex-safety.test.js` names the Codex sweep and stays.
- B: `test/story/one-pr-per-story.test.js`, `test/story/parts-as-stories.test.js`, `test/story/gaps-23-12-folded.test.js`, `test/merge/merge-ends-repair.test.js`
- C: `test/story/owner-verbs.test.js`, `test/story/checked-waits.test.js`, `test/story/checked-waits-2.test.js`, `test/story/guardrails-threats.test.js`, `test/story/story-list-safety-fixes.test.js`, `test/story/brief-names-story.test.js`, `test/story/story-types.test.js`, `test/story/light-archive.test.js`, `test/story/story-whole-text.test.js`, `test/unit/checked-waits.test.js`, `test/unit/root-cause-first.test.js`, `test/unit/workflow-self-fixes.test.js`, `test/helpers/checked-waits.js`
- D: `test/story/story-intake.test.js`, `test/story/inbox-expiry.test.js`
- E: `test/unit/story-management-mains.test.js`, `test/unit/story-management.test.js`, `test/story/plan-features.test.js`, `test/story/placement-caller.test.js`, `test/story/work-router-journey.test.js`, `test/helpers/new-api-sample.js`
- F: `test/dashboard/what-changed.test.js`, `test/dashboard/new-story-actions.test.js`, `test/dashboard/no-inbox-page.test.js`
- G: `test/unit/planner-journey.test.js` (the path text of the sweep), `test/story/triage-pass.test.js`, `test/story/triage-proofs.test.js`, `test/story/story-sweep.test.js`, `test/story/sweep.test.js`, `test/story/track-criteria.test.js`, `test/story/story-pipeline.test.js`, `test/story/list-notes.test.js`, `test/story/list-notes-guards.test.js`, `test/story/findings.test.js`, `test/unit/triage-caller.test.js`, `test/unit/triage-extra.test.js`, `test/unit/triage-rules.test.js`, `test/unit/track-criteria.test.js`, `test/unit/track-criteria-more.test.js`, `test/unit/list-notes-rules.test.js`, `test/unit/gaps-run-21-12.test.js`, `test/unit/guard-fixes.test.js`
- H: `test/story/story-pipeline-update.test.js`, `test/lib/story-outside-writers.test.js`

More readers of the gone fields, to open in part E: `scripts/story/{archive,cli-cards,history,learn-apply,management,print,refact,rules,status-state,typed-set}.js`, `scripts/dashboard/story-data.js`, `scripts/import/shape.js`, `scripts/ship/away-merge.js`.

## The page

Lines for the new board (#965), which redraws these places: "Group by" goes from the View menu; the field "Bigger story" goes from the Edit form; the "Not doing" question names no old command and can close a story with open lines.

No page file changes; the server answers.

| Control | After |
|---|---|
| View menu, "Group by: Bigger story" | stays and does nothing useful: all cards stand under "No bigger story" |
| Edit form, "Bigger story" | stays, always empty; what is typed there is not saved |
| "On hold" in "Move to…" | saved as "ask the user" |
| "Not doing" | ends the story as dropped, "not doing (owner, at the dashboard)" |
| its red line while a line is open: `story resolve <id>.<n> <kind>` | the old command answers with `story end <id> dropped --why "<text>"`; it keeps answering until #965 changes the words |
| the tick of a step | recorded as "ticked by you", without a commit: it is the user's own word. No branch is needed. Agents and the main conversation name a commit |
| "stories without a home" with `/triage` | not shown any more: no track is no gap, so the server sends none |

## Test plan

Journey three-update in `story-three-things.md`.

## Status

- 23-12: written after the critic; not tried on the real list yet. A real case of "a hold of a done story": #1187, merged with PR 617, still shown On hold.
