<!-- template: spec v4 -->
# Repairing a red main works from start to end (#1513)

Feature: Repairing a red main works from start to end
Goal: An agent that repairs a red main is never stuck on a refusal, a busy story list or a repeated line.
Concepts: problem dead-end refusal, lock held across a network read, unstable identity key; design actionable error message; implementation read before the lock, decide inside it; code `repairsOf`, `holdLine`, `samePr`
Area: `docs/features/ship-and-merge.md`, "Red main" (the older `red-main` spec was folded into it)
What it is: Four small faults in repairing a red main are fixed.
Why: Two refusals name no next step, adding a repair can block the story list, and one waiting line repeats.
How it works for you: A refusal prints the command to run, and a held merge is announced once per red.
What changes: A repair starts without a dead end, and the watch stops repeating itself.
Who: agents and the main conversation, each time main is red
Use case: an agent gets main green again and hears each fact once
Settings: none
Reuse: `main-red.js` `repairsOf` (gets the per-item answer as an optional argument), `repairOf`, `safe`; `links.js` `samePr`; `steps-plan.js` `callLines` key map. Nothing new.
Not included: reading scheduled runs; a second kind of red; any new right to reopen or ship.
Open questions: none

## Use cases

- An agent ships a repair on a Done story and wants to know what to do instead → Spec value 2
- The nightly Windows run is red and someone files its fix → Spec value 1
- Two agents add a repair, or anything else writes the story list, while GitHub answers slowly → Spec value 3
- A merge is held for an hour while other agents finish → Spec value 4

## User journeys

First and daily:
- 1. `ship` refuses the Done story and prints the command 2. the agent runs it and builds the new story → test: done-story
Failure and recovery:
- 1. `--repair` while only a nightly run is red 2. refused with the ordinary-fix command → test: nightly-red
Another person or machine: same as First and daily above
Leaving and off: none: nothing is created or switched on

## Parts

| Part | One concern | Build items |
|---|---|---|
| A | the two refusals and the lock | 3 |
| B | the watch line | 2 |

## Spec values

The user's answers, 1 Jan:

1. "a red nightly Windows run is fixed by an ordinary fix story, no repair mark: the refusal says so and prints the command."
2. "A repair is always its own new fix story, never a reopened Done one: the refusal prints the command."
3. "the GitHub and git reads of addRepair move out of the story list lock"
4. "the minutes leave the key of the watch's line."

### Causes (read in the code at `aade011d4`)

| Fault | Cause | Fix |
|---|---|---|
| Done story | `scripts/ship/ship.js:87-91` answers a merged story with `samePr`'s "Put the rest in a step of the same story", wrong for a Done one. `gate()`'s "add a new one" (`main-red.js:176`) is reached only at merge, and only by a story already marked `repair` | For `stage: done`, the sentence after "one story, one PR." is replaced (Contract) |
| Nightly red | `addRepair` answers only "main is not red" (`main-red.js:144`); `refresh` reads push runs only | The refusal says what an ordinary fix is and prints its command |
| Lock | `addRepair` calls `repairsOf` inside `store.change`. Per open repair, `repairOf` can run `gh pr view` (15 s) and git (10 s each); `withLock` gives up after 10 s | Lock fix, below |
| Watch line | `holdLine` adds " (red for N minutes)" from 60 minutes. It travels `keysOf` (`mainRed`), the step's `waits`, then `callLines`; `agents-cli.js:60` keys the call by the whole line | Watch key fix, below |

Lock fix:

- Before `store.change`: `repairOf` for each open marked item, kept by id.
- Inside: `repairsOf` takes that answer. An item that is no longer active is "no"; an active one with no kept answer is "none", so it blocks.
- A repair added in between has no kept answer, so the second add is refused: two at once still end as one.
- No GitHub or git call is left inside the lock for this decision.

Watch key fix:

- `callLines` already fills a map per line for the watch. It now stores the whole key: head plus line, with the suffix removed from the waits text before that text is cut to 200 characters.
- Removing it from the finished line would miss: the cut can end inside the suffix.
- Lines that wait on no red keep today's key. The printed line keeps its minutes.
- `callLines` of `main-red.js` prints no minutes today (`test/unit/red-main.test.js`, "needs-you line"): nothing to change there.

## Touches

**Files and callers**

| File | Change | Callers |
|---|---|---|
| `scripts/ship/main-red.js` | `repairsOf` optional answer; `addRepair` reads first, new "not red" text; an export beside `holdLine` that removes the age suffix | `repairsOf`: `addRepair`, `callLines`; `addRepair`: `story/cli.js` (unchanged) |
| `scripts/ship/ship.js` | Done-story text, in place (259 lines, limit 260) | `trickster ship` |
| `scripts/story/steps-plan.js` | the map holds the key; in place (257 lines) | `agents-cli.js` |
| `scripts/story/agents-cli.js` | uses that key | the watch |
| `docs/features/ship-and-merge.md` | "Red main": a repair is a new story; a red nightly or by-hand run is an ordinary fix | |
| `docs/changes/a-1513-red-main-repair.md` | new | |

**Gone or changed**: changed `--repair: main is not red` (refusal text); changed `one story, one PR` tail for a Done story at ship

**Old tests**:

| Test file | Do | What, or into which test |
|---|---|---|
| test/ship/reopened-story-ship.test.js | update | the Done story's new tail; the other checks stay |
| test/dashboard/new-story-actions.test.js | keep | the kept start of the line, or `samePr`, which does not change |
| test/helpers/legacy-phase3-1.js | keep | the kept start of the line, or `samePr`, which does not change |
| test/story/phase3-stories.test.js | keep | the kept start of the line, or `samePr`, which does not change |
| test/story/gaps-run-21-12-links.test.js | keep | the kept start of the line, or `samePr`, which does not change |
| test/story/one-pr.test.js | keep | the kept start of the line, or `samePr`, which does not change |

**Lanes**: not tried.
**Build items**: 5.
**In flight**: "Planning gets simpler" (#1492). None of these files is in its Touches table, but `trickster map touches` says it declares `scripts/story/`, so ship may name `steps-plan.js` and `agents-cli.js` as shared. No open pull request seen.

## Alternatives and non-goals

- Reopen the Done story: rejected by the user, and it would loosen a right.
- Treat a red nightly run as a second red: rejected, Windows never holds a merge.
- A longer lock timeout: rejected, it keeps the network read inside the lock.
- Remove the minutes from the hold line: rejected, the user keeps seeing them.

## Design probe

Uncovered: a fix branch shipped with no story gets an unmarked one and is only held at merge → Not included
General form: every refusal names the next command; a lock covers only local work; a told-once key holds no clock value.
Wins: no stuck agent during a red; the list stays writable.
Cost: one lock-free list read per `--repair`; one build, one review.
Changeability: the red wording stays in `main-red.js`.
Loop: none: the change stores no new state

### Threat classes (merge-gate code)

No check gets looser: `gate`, `repairOf` and `verdictOf` are unchanged. While main is red, only a repair built after the red merges.

| Class | Case | Result |
|---|---|---|
| Crash halfway | dies during the reads | nothing written |
| Crash halfway | dies between the add and the move above the line | as today: the repair exists, not above the line |
| Stale state | a kept "old" answer, and that repair's commits are rewritten in the same seconds | a second open repair is possible; each is still dated at its merge |
| Stale state | a kept "new" answer for a repair that has just become old | this add is refused; the next one succeeds |
| Stale state | the saved red is outdated | `addRepair` reads GitHub first, as today; a failed read keeps the saved verdict |
| Two at once | two `--repair` adds | the second finds an item with no kept answer: refused |
| Resumed agent | runs `ship` again on the Done story | same refusal, nothing pushed |
| Manual change | a repair dropped, reopened or given another kind during the reads | judged inside the lock from the list: not a repair |

## Rollout

- No config or state format change, no migration. The pinned copy reads the same list.
- A held line already told may be told once more after the update.
- Undo: revert the PR.

## Contract

| Output | State |
|---|---|
| `#<id> is linked to PR #<n>: one story, one PR.` and, for a merged story that is not Done, its tail | kept |
| Done story, the new tail, built in `ship.js` and not in `samePr`: `#<id> is Done. A red main's repair is always a new story, never this one reopened: trickster story add "Main is green again" --kind fix --repair, then build it on a new branch` | changed |
| `--repair: main is not red` followed by `: a red nightly or by-hand run holds no merge, so fix it as an ordinary fix: <command>` (title through `safe`). `<command>`: with a line set `trickster story idea "<title>"` (`story add` is refused then, unchanged), else `trickster story add "<title>" --kind fix` | changed |
| `#<id> is the repair of this red already` | kept |
| The hold line, with `(red for N minutes)` | kept |
| Exit codes, CLI flags, config keys | kept |

## Test plan

Journey done-story (`test/ship/reopened-story-ship.test.js`):
  1. An agent runs `ship --story` on a Done story with a merged PR → refused with the `--repair` command, no PR created. Fails today: the text says "Put the rest in a step".

Journey nightly-red (`test/merge/red-main.test.js`, "repair 5"):
  1. `--repair` while main's push run is green, no line set → the refusal prints `trickster story add "Main is green again" --kind fix`, nothing added. Fails today: no command.
  2. The same with a line set → it prints `trickster story idea "Main is green again"`. Fails today.
  3. Each printed command is run → exit 0.

Journey watch-once (`test/merge/red-main.test.js`):
  1. Story #1 is held, red for 61 minutes → the watch prints its line with the minutes.
  2. The red is 75 minutes old and another story has news → the next watch does not print #1's line again. Fails today: printed again. One or two lanes: the whole line fits in 200 characters.
  3. The same with a line whose cut falls after the number and inside the suffix. Fails today.
  4. Told at 59 minutes (no suffix), other news at 61 → not printed again. Fails today.
  5. Main goes green, then red at another commit, #1 still held → its line is printed once for the new red. Guard: the commit stays in the key.

Rules (unit tests, `test/unit/red-main.test.js`):
  1. An open repair with a PR, then a second add → no `pr view` runs while `stories.json.lock` exists (a wrapper round the fake gh notes it). Fails today.
  2. Race (guard, passes today): a repair added between the first read and the lock (the test wraps `store.change`; the fake gh cannot add it) → the other add is refused, one repair stands.

Test files: `test/ship/reopened-story-ship.test.js`, `test/merge/red-main.test.js`, `test/unit/red-main.test.js`

## Critique

Critic: spec-reviewer opus at 4d349fe2f, 5 findings
- 1: the printed fix command is refused while a line is set → Spec value 1
- 2: the Done text was wrong for stories that are no repair → Spec value 2
- 3: the same ship could be refused again: a new branch is named → Spec value 2
- 4: the watch test could pass today; cases at 59 minutes and a second red added → Spec value 4
- 5: the race test did not say how the second repair gets in → Spec value 3
Owner: agreed 02-01, values 67a7fe3a, main aade011d4

## Status

- Done: spec, critic (5 findings, all taken), the user's yes. Tests first: f0ce23b12. Next: build.
- Journeys nightly-red and watch-once are in `test/merge/red-main-paths.test.js` (`red-main.test.js` is near the line limit).
- Not run: the full suite.
