<!-- template: spec v4 -->
# A red main and its repair (#1288)

Feature: While main is red, only its repair merges, and the repair ships by itself
Targets: none, no screen changes
Goal: A broken main gets repaired without hand steps and gets no new work on top.
Concepts: problem broken trunk; design stop the line with a fix-only exception; implementation status-gated merge with a saved verdict; code the run read of `lastFinished` in `scripts/ship/ci-result.js`, `baseLines` in `scripts/story/steps-merge.js`
What it is: You get a merge that waits while main's own check is red and lets only the repair through.
Why: Approved work merged onto a red main, and the repair needed hand steps before it could ship.
How it works for you: Other approved work waits with one line and goes on by itself; the repair needs a review but no new failing test.
What changes: A red main stops growing, and its repair ships the normal way.
Who: every project with `prGate.ci: github` and the trickster workflow on its main; each merge.
Use case: a session wants to ship the repair of a red main while other approved work is waiting.
Flow:
  1. Main's run is red → `main is red at <sha> (<job>, test "<test>"): start its repair: trickster story add "Main is green again: <test>" --kind fix --repair`.
  2. The repair is built, shipped and reviewed; its required check is green → it merges by the usual switches.
  3. Another approved story asks to merge → `main is red at <sha> (<job>): only its repair merges; this merge starts again when main is green` (a plain merge: `…; run it again when main is green`).
  4. Main's next run is green → the held `--auto` merges start, once.
Who can do what: the main conversation or an agent adds a repair, refused while main is not red; the owner overrides with GitHub's own merge button.
Created / changed: `merge-state.json` keeps main's verdict (run id, attempt, commit, red or green, failed jobs, `redSince`) and `held: risky | red` on a `starts` row; a repair story keeps red commit, run and failing test, and a note naming the merged story.
Ends / cleanup: the hold ends with a finished green run; the mark stays until its story merges or is dropped, also when main turns green meanwhile; `held` goes when the merge is started again.
Settings: none
Notifications: the hold line once per story and head; the repair call once per red commit and session; a needs-you line as in Call and resume.
Reuse: `scripts/ship/merge.js:ready` (the one place merge, train and auto share); `scripts/story/steps-merge.js:refusalOf`, `baseLines` and `openBase`; #1289's mark and restart; `scripts/story/one-list.js` `move` above the line; `Check RED:` of `scripts/lanes/check.js`; new: `scripts/ship/main-red.js`, `scripts/ship/merge-lock.js`.
Not included: making a repair story by itself; a red nightly or hand-started run; CI that is not the trickster workflow; a merge done on GitHub.
Open questions: none

Threat model: a hurried agent, not an attacker.

## Use cases

- A session wants its repair of a red main to ship without a new failing test → Spec value 2
- Anyone with approved work wants it not to land on a broken main → Spec value 1
- The owner wants no other work passed off as a repair → Spec value 3
- The owner is away and main is held → Spec value 4
- The owner wants to merge anyway → Not included

## User journeys

First and daily:
- 1. Main turns red 2. approved work waits 3. the repair is added, shipped, reviewed, merged 4. main turns green, the waiting work merges → test: repair
Failure and recovery:
- 1. Main is red from an outage 2. the failed jobs are run again, main stays held meanwhile 3. green, the waiting work merges → test: rerun
Another person or machine: none: same as First and daily above
Leaving and off: none: there is nothing to turn off

## Parts

| Part | One concern | Build items |
|---|---|---|
| Hold | red is saved and read, others wait | 1 |
| Mark | what a repair is and what it is spared | 2 |
| Call and resume | nobody waits unseen | 1 |

1. Hold, `main-red.js`:
   - It reads the `push` runs of `trickster-ci` on the base branch, running ones included. `lastFinished` is not used and stays as it is, `behind-ok.js` with it: it reads one job, dates by `updatedAt` and skips `timed_out`.
   - Every name in the base's `prGate.requiredChecks` is read. Red = one ended `failure` or `timed_out`; green = all `success`; else no verdict.
   - Saved: run id, attempt, commit, red or green, failed jobs, `redSince`. Newer = higher run id, then higher attempt; a lower run id is ignored.
   - A rerun in progress, a cancelled run, a failed read or no run keeps it; a failed read is told apart from no run (stderr line).
   - `redSince` = the end of the first red attempt this clone saw since the last green; a rerun or a later red run never moves it.
   - Nothing ever saved = not red.
   - `ready` reads it, and so does the last step before `mergePr`, in the train too (`stillMay`). While red only a marked repair passes.
   - A held merge stops with `held: red` in its `starts` row, #1289's mark: this one field replaces its `risky: true` (value `risky`). A held `--auto` typed by hand writes the row, with pid 0 (it proves nothing).
   - A red hold is a waiting row (`approved`, waits: the hold line), not `merge refused`: `refusalOf` adds no command.
   - `startMerge` starts it again when the saved verdict is green and, for a risky story, `riskyTimes` allows it: a risky and red hold needs both. While red, the watch and each `autoShip` read the verdict. #1289's `again` limits `risky` only; `red` restarts once per green.
   - A plain merge, or `autoMerge` off, gets `run it again when main is green`.
2. `story add … --kind fix --repair`:
   - Always a new story. Refused while main is not red, or while a repair (marked, not done or dropped) is open for this red; the line names it.
   - While a line is set, plain `story add` is refused; with `--repair` it is taken and put above the line (`one-list.js` `move`, `above`, reason "main is red at <sha>").
   - The mark stores red commit, run and failing test. It stands in for the tests-written fact, the `Tests first:` commit and the spec round: the red run is its spec.
   - A story whose `built` or `pr` fact is older than `redSince` is no repair: `ready` does not count its mark.
3. Proof of a repair: its required check is green, and a reviewer approved it.
   - The reviewer's brief (`steps-review.js:startLines`) names the failing test and asks that it passes at the head. The merge does not check that text: an `APPROVED` keeps none.
   - Any approval that counts at the head today counts, carried ones included. Only `review: none` is overruled.
   - Main's next run is the last word.
4. Call and resume:
   - `<job>` = the failed lanes behind the red required check, else that check.
   - `<test>` = the files in the log line `Check RED: …` of those jobs (`gh run view --job <id> --log-failed`, as `scripts/dashboard/prs.js` reads it); no such line: the job's name. Annotations only say `Process completed with exit code 1.`
   - In the printed command only characters no shell reads stay, as in `review-refusal.js`.
   - The saved verdict replaces `base` for the required red (`baseLines`, the `base-red` row); `base` and `answered` stay for the not-required call only.
   - Called once per red commit and session, to any session of the clone, whoever merged; again only when the repair was dropped or its agent ended without a PR.
   - Red for 60 minutes with no open repair: a needs-you line.
   - No call and no 60-minute line while a newer push run or a rerun is under way.
   - Outage, no failed job failed in its check step ("Check one lane", "Check every lane serially", "Plan every lane nightly"): no repair is asked, `gh run rerun <run> --failed` is given, and main stays held until that run ends.
   - A repair that changes `trickster.config.json` or a workflow is never merged by `--auto`: a needs-you line says main is held for it.
   - `agents/ci-fixer.md` takes the repair without an open PR (today it stops); skill `ci-failure` allows the outage rerun (today it reads as forbidden).

## Spec values

1. While main's own check is red, only its repair merges; other approved work waits, with one line that says why, and goes on by itself when main is green.
2. For a repair, the failing test on main counts as the first failing test. The independent review stays, always.
3. A repair is its own new work: nothing built before the red passes as one.
4. While main is held, somebody is called; it is never held unseen.
5. A risky repair merges by itself (owner, 26-12). Story #1289 must merge first: today `mayMerge` in `scripts/ship/auto-merge.js` refuses it.
6. Whether a story is the repair has one answer, read by all who ask: the mark's own red, the story's state and kind, and every commit at the PR's head (author and committer date) after that red. What cannot be judged is held. A waiting red hold has one answer too.

## Touches

**Files and callers**:
- `scripts/ship/main-red.js` (new): `ready` and the call before `mergePr` in `merge.js`; `stillMay` in `train.js` (260 lines: one existing line changes).
- `merge.js` (259 lines): `mergeLock` moves to `scripts/ship/merge-lock.js` and is re-exported. `ship.js` (260 lines): not changed.
- `scripts/story/cli.js` (`add`), `cards.js` (`gateReasons`), `scripts/checks/feature-tests.js` (`inspectFeatureTests`).
- `scripts/ship/review-refusal.js` (`reviews`: a repair is read under `review: none`), `auto-next.js` (`startMerge`).
- `scripts/story/steps-review.js` (`startLines`: the brief names the failing test), `workflow-map-events.js` (`approved` waits, `base-red`).
- `scripts/story/steps-merge.js` (`refusalOf`, `baseLines`, `openBase`, `fixStarted`), `steps-plan.js`, `watch-results.js`.
- `agents/ci-fixer.md`, `skills/ci-failure/SKILL.md`, `docs/checks.md`, `docs/specs/trickster.md`, a note in `docs/changes/`.

**Gone or changed**: changed `an approved PR merges onto a red main`; changed `the red call asks for a ci-fixer on the merged story`
**Old tests**: `test/merge/next-step-merge.test.js` covers the red call (not run).
**Lanes**: ship, merge, story, unit.
**Build items**: 4.
**In flight**: #1289 goes first (its mark becomes `held`); #84 and #1386 name `merge.js`; PR #704 and #716 are open (704 changes `ship.js`, which this leaves alone).

## Alternatives and non-goals

| Option | Verdict |
|---|---|
| A new story with a mark, proof by check and review | taken |
| A PR label and a run of every lane, nothing excused | refused: two CI-plan changes and every lane twice; two separate reds would block each other; the review judges the fix |
| Matching the red lanes to passing jobs | refused: split lane names; the required check already covers them |
| The repair exempt from the limit of 3 behind merges | refused: `upToDate` returns first when the head contains main, and a held main does not move |
| A rule for a repair run missing lanes under an older CI pin | refused: no CI change is left |
| The repair on the story that merged | refused: one story, one PR (`samePr`), and that story is often not the cause |

- `proof.js`, `plan-line.js`, `replay-red.js`, `behind-ok.js`, `ci-result.js` stay untouched.
- Product code beyond the repair cannot be told apart by a machine: the review judges it.
- Two separate breakages: one repair carries both fixes.

## Design probe

Uncovered: a flaky red still needs a repair (the flake is fixed); an outage that keeps failing jobs → Not included (the merge button).
General form: "main's verdict" is one reader, also usable by the board and the release.
Wins: no more work on a red main; the repair needs no hand-made test.
Cost: a `gh` read at each of two points per merge, and at each watch round while red.
Changeability: what counts as red and as repair lives in `main-red.js`.
Loop: a failed required job opens it; a finished green run closes it; the call, the needs-you line and the waiting lines show it open.

## Facts of 26-12

Main was red three runs in a row (6aaca17f6, 5819f5f46, 64cc55cdf); PR 712 merged onto the first red, PR 714 onto the last; the repairs were PR 713 and 715.

## Rollout

- No config or state migration; older versions ignore the new fields.
- Undo: revert; nothing stored needs cleaning.

## Contract

| What | Change |
|---|---|
| `trickster story add … --repair` | new |
| the hold line `main is red at <sha> (…): only its repair merges; …` | new |
| the `main is red …` call | prints the add command, or the rerun command for an outage |

## Test plan

Journey repair (test/merge/red-main.test.js):
  1. main's required job failed, an approved PR asks to merge → the hold line, nothing merged
  2. `story add --repair`, a line set → above the line; card and ship ask no tests fact; the reviewer's brief names the failing test (from `Check RED:`)
  3. check green, approval at the head → it merges
  4. main's next run is green → the held `--auto` merge starts, once
  5. Refused, each naming why: a mark while main is green; a mark on older work; a marked story without approval under `review: none`
  6. main turns red during the CI wait → nothing merged
  7. a risky PR held by red → waiting row, no command; green but `riskyTimes` refuses → held; both clear → merged, once
  8. Race: a second `--repair` while one is open → refused, naming it
  9. repair merged, main's run still open → no call, no 60-minute line
Journey rerun (test/merge/red-main.test.js):
  1. outage → the rerun command, no repair asked; rerun in progress → still held; green → the held merge starts
  4. a rerun red again → `redSince` and the mark stand
  2. newest run cancelled, or `gh` fails → the saved verdict stands; nothing saved, local CI or only a not-required job red → merge as today
  3. a flaky red (check step failed) → a repair is asked; main turns green first → the mark stays
Rules (unit tests): the verdict from a list of runs (attempts, lower run id, `timed_out`); `<test>` from a log; outage or not from a run's steps.
Test files: `test/merge/red-main.test.js`, `test/unit/red-main.test.js`

## Critique

Critic: spec-reviewer 26-12 at e782a7f54, 8 findings
- 1: → Spec value 1
- 2: → Spec value 3
- 3: → Spec value 2
- 4: → Spec value 4
- 5: → Spec value 2
- 6: → Spec value 3
- 7: → Spec value 2
- 8: → Spec value 5
Critic: builder 26-12 at 96ca1e8bb, 5 findings
- 1: → Spec value 2
- 2: → Spec value 1
- 3: → Spec value 1
- 4: → Spec value 4
- 5: → Spec value 4
Owner: recommended answers, unattended 27-12, values 52388777, main a7fdb5902

## Status

Built 26-12. Not tried: a rerun on a red main.

Tests first: the "Tests first:" commit of branch fix/a-1288-red-main.
