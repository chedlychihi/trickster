<!-- template: spec v4 -->
Feature: While main is red, only its repair merges, and the repair ships by itself
Targets: none, no screen changes
Goal: A broken main gets repaired without hand steps and gets no new work on top.
Concepts: problem broken trunk; design stop the line with a fix-only exception; implementation status-gated merge, a PR label that picks the CI run; code `lastFinished` in `scripts/ship/ci-result.js`
What it is: You get a merge that waits while main's own check is red and lets only the marked repair through, once its run is green.
Why: Approved work merged onto a red main, and the repair needed hand steps before it could ship.
How it works for you: Other approved work waits with one line and goes on by itself; the repair needs a review but no new failing test.
What changes: A red main stops growing, and its repair ships the normal way.
Who: every project with `prGate.ci: github` and the trickster workflow on its main; each merge.
Use case: a session wants to ship the repair of a red main while other approved work is waiting.
Flow:
  1. The watch says "main is red" (as today, `baseLines` in `scripts/story/steps-merge.js`) → the line now also says `trickster story set <id> --repair`.
  2. The fixer marks the story, fixes, ships → the PR carries the label `trickster-repair`; its CI run runs every lane and excuses none.
  3. Review approves, the run is green → the repair merges by the usual switches.
  4. Another approved story asks to merge → `main is red at <sha> (<lanes>): only its repair merges (run it again: gh run rerun <run> --failed; repair: trickster story set <id> --repair)`.
  5. Main's next run is green → the waiting `--auto` merges start by themselves.
Who can do what: the main conversation or an agent marks a repair, refused while main is not red; the owner overrides with GitHub's own merge button.
Created / changed: at the mark, a field on the story (the red commit); at ship, the label (created once); at a held merge, the refused start in `merge-state.json`.
Ends / cleanup: the field goes when the story merges or main is seen green; the label stays on the merged PR; the refused start goes when it is retried.
Settings: none
Notifications: the hold line once per story and head; no call for an agent on it.
Reuse: `scripts/ship/ci-result.js:lastFinished` (also returns the run and its failed jobs); `scripts/ship/proof.js` label `trickster-serial` (same way for `trickster-repair`); `scripts/ship/merge.js:ready` (the one place merge, train and auto share); `scripts/story/steps-merge.js:refusalOf` (a third kind, `main`); new: `scripts/ship/main-red.js` (`merge.js` has no room under the 260-line limit).
Not included: making a repair story by itself (the repair goes on the story the red call names); a red nightly or hand-started run; CI that is not the trickster workflow; a merge done on GitHub.
Open questions:
  1. A risky repair by day: merge by itself? Recommended: no, today's switches decide (`riskyMerge`, `nightRun`); everything behind it waits for your yes.
  2. Is GitHub's merge button enough as your override? Recommended: yes, no new switch.

## Use cases

- A session wants its repair of a red main to ship without a new failing test → Spec value 2
- Anyone with approved work wants it not to land on a broken main → Spec value 1
- The owner wants no other work passed off as a repair → Spec value 2
- The owner wants to merge anyway → Not included

## User journeys

First and daily:
- 1. Main turns red 2. approved work waits 3. the repair is marked, shipped, reviewed, merged 4. main turns green, the waiting work merges → test: repair
Failure and recovery:
- 1. Main is red from a flaky test or an outage 2. the failed jobs are run again 3. green, the waiting work merges → test: rerun
Another person or machine: none: same as First and daily above
Leaving and off: none: there is nothing to turn off

## Parts

| Part | One concern | Build items |
|---|---|---|
| Hold | red is read, others wait and resume | 1 |
| Mark | mark, label, tests-first | 2 |
| Run | the repair's CI run | 3 |
| Merge | what lets the repair through | 4 |

1. `main-red.js` and the hold in `ready`:
   - Red = in the newest finished `push` run of `trickster-ci` on the base branch, a job named in the base's `prGate.requiredChecks` failed.
   - Cancelled, timed out as cancelled, still running or unread is no verdict: the last finished one stands. Never read, or none: not red.
   - A held `--auto` merge is retried once main is not red; the watch counts it as open.
2. `trickster story set <id> --repair`: refused while main is not red. Ship adds the label. Tests-first asks no fact and no `Tests first:` commit of a marked story (card and ship).
3. A run of a PR with the label `trickster-repair` plans every lane and replays nothing on the base (`plan-line.js`, `replay-red.js`, read from `GITHUB_EVENT_PATH`; no workflow change).
4. A PR passes the hold only with all of these, else the hold line names what is missing:
   - the label;
   - the required check green at its head, and each lane job red on main has a passing job of the same lane there;
   - an `APPROVED` review at its head, also where the profile says review none.
   - Then tests-first asks nothing of it, and the limit of 3 behind merges (`behind-ok.js`) does not count. Shared files or a conflict still ask for the merge-in.

## Spec values

1. While main's own check is red, only its repair merges; other approved work waits, with one line that says why, and goes on by itself when main is green.
2. For a repair, the failing test on main counts as the first failing test. The independent review stays, always.

## Touches

**Files and callers**:
- `scripts/ship/main-red.js` (new): called by `ready` in `merge.js`, so by `merge`, `merge --train` and `--auto`.
- `scripts/ship/merge.js`, `ci-merge.js` (`upToDate`, `acceptBehind`), `behind-ok.js` (the streak), `ci-result.js`, `ship.js`, `proof.js`, `auto-next.js`.
- `scripts/story/steps-merge.js` (`refusalOf`, `baseLines`), `watch-results.js` (`openOf`), `typed-set.js`, `cards.js` (`testsRefusal`).
- `scripts/checks/feature-tests.js` (`inspectFeatureTests`), `scripts/lanes/plan-line.js`, `replay-red.js`.
- `docs/checks.md`, `docs/specs/trickster.md`, a note in `docs/changes/`.

**Gone or changed**: changed `an approved PR merges onto a red main` (Hold).
**Old tests**: none dropped or rewritten (not run).
**Lanes**: ship, merge, story, unit.
**Build items**: 4.
**In flight**: #84 and #1386 name `merge.js`, #1306 names `plan-line.js`; PR #704 and #716 are open (overlap not checked).

## Alternatives and non-goals

| Option | Verdict |
|---|---|
| Mark plus a full, unexcused run | taken |
| No mark: any PR whose run is green on the red lanes | refused: after a flaky red every PR passes |
| Read the excused lanes from each run's annotations | refused: more reading for the same proof |
| The merge runs the red lanes on this PC | refused: slow, and not the system that was red |

- Product code beyond the repair cannot be told apart by a machine: the review judges it, and its brief says "repair of main: any change not needed for it is a finding".
- Known limit: after a flaky red, a PR someone marks by intent would pass; it still needs a review.
- Two repairs of one red: both may pass until main's next run ends; the merge lock takes them one by one.
- Two separate breakages: one repair PR carries both fixes.

## Design probe

Uncovered: a required job red with no lane job (plan or audit): the label and green required check are all the proof → Spec value 2; an outage that keeps failing jobs → Not included (the merge button).
General form: "main's verdict" is one reader, also usable by the board and the release.
Wins: no more work on a red main; the repair needs no hand-made test.
Cost: two `gh` reads per merge; while red, a repair runs every lane, again after its Version commit.
Changeability: what counts as red and as repair lives in `main-red.js`.
Loop: a failed required job on main opens it; a green finished run closes it; the waiting lines and the watch's red call show it open.

## Rollout

- No config or state migration; the story field and the refused start are ignored by older versions.
- CI runs the pinned tag: before this release is the pin, a repair's run misses lanes, so it is held with the lane named.
- Undo: revert; nothing stored needs cleaning.

## Contract

| What | Change |
|---|---|
| `trickster story set <id> --repair` | new |
| PR label `trickster-repair` | new |
| the hold line `main is red at <sha> (…): only its repair merges (…)` | new |
| `main is red …` call | gains the mark command |
| `check --plan`, `check` under the label | every lane, no replay |

## Test plan

Journey repair (test/merge/red-main.test.js):
  1. main's required job failed, an approved PR asks to merge → the hold line, nothing merged
  2. a marked story with no tests-written fact gets a card and ships → the PR has the label
  3. its run green on the red lane, approved → it merges, also as the 4th behind merge
  4. main's next run is green → the held `--auto` merge starts again, once
  5. Refused: label but the red lane has no passing job; label but no approval; `story set --repair` while main is green → each names why
Journey rerun (test/merge/red-main.test.js):
  1. main red, then the same run rerun green → the held merge starts
  2. newest run cancelled or running after a red one → still held; after a green one → not held
  3. `gh` fails, no run, local CI, or only the Windows job red (not required) → merge as today
Rules (unit tests): the verdict from a list of runs; lane names of split jobs; a labelled run plans every lane and replays nothing.
Test files: `test/merge/red-main.test.js`, `test/unit/red-main.test.js`

## Status

Draft 26-12: not agreed, not built. Not tried: how ship treats a story that already merged once, when its repair goes on it.
