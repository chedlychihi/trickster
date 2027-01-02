<!-- template: spec v4 -->
# Fix round: small story list and ship faults (#1534)

Feature: Small story list and ship faults repaired
Targets: none: command line and one existing dashboard button, no screen changes
Goal: The story list, the card check and the ship check stop refusing, rewriting or forgetting things they should not.
Concepts: problem false refusal; design one shared place per fault; implementation idempotent write, lock wait; code overlap scan, printed-name rewrite, hold release
What it is: Nine small repairs, each with a test that fails today.
Why: Correct work is refused, undone or shown wrongly, and each case costs a manual way around.
How it works for you: The same commands as before; one new flag drops an old card's file list.
What changes: Cards, ships, ticks, holds, notes and printed names do what they say.
Who: every clone that uses the story list, many times a day.
Use case: a person or agent runs a story command or ships, and the result matches the list and the branch.
Flow:
  1. The main conversation saves a card naming only a shared file in the terminal → `Card saved on #<id>`.
  2. A builder ships again a file an earlier green ship of this branch held, now declared by another story → `Warning: #<other> declares <file>; this branch shipped it before, so it is no clash`, and the ship goes on.
  3. Anyone holds a story, by command or dashboard, after its earlier wait ended → the story stays on hold.
Who can do what: unchanged; `--replace` only where `card save` is already allowed (never an agent).
Created / changed: no new data; a saved card loses its `earlier` list only under `--replace`.
Ends / cleanup: nothing new is created.
Settings: none.
Notifications: a hook that could not save a note records a `hook-failed` fact, listed by the return summary.
Reuse: `scripts/story/overlap.js` `scan`, `decide`; `scripts/lib/runs.js` `read` (the ship rows); `scripts/story/specs.js` `specSources` (`shared: true`, as data); `scripts/story/steps.js` `changeStep`; `scripts/story/short.js` `renamed`; `scripts/story/waits.js`; `scripts/story/store.js` `change` (`lockMs`); `scripts/hooks/agents-status-lib.js` `failed`.
Not included: the wording of the "declares no Touches" refusal; a longer wait inside hooks; a queue that retries unsaved notes; taking back single files from a card.
Open questions: none.

## Use cases
- A maintainer wants to change only a readme when the card names nothing else → Spec value 1
- A builder wants to ship and re-save a card after another story declared an already shipped file → Spec value 1
- A builder wants to work on a branch two stories share without a clash between them → Spec value 1
- An orchestrator wants to take back a too wide card list when it blocks other stories → Spec value 1
- A reader wants counts and story titles printed as written → Spec value 1
- A planner wants status to see a spec on another story's branch → Spec value 1
- An agent wants its note kept, or to learn that it was not → Spec value 1

## User journeys
First and daily:
- 1. Save a card naming only a shared file 2. It saves → test: root file
Failure and recovery:
- 1. Ship a file 2. Another story declares it 3. Save the card and ship again → test: shipped file
- 1. A saved card is too wide 2. Save again with `--replace` → test: replace card
- 1. The list stays busy while a hook writes a note 2. The failure is recorded → test: busy list
Another person or machine:
- 1. A spec sits on another story's branch 2. Status sees it → test: spec elsewhere
- 1. Two stories share a branch 2. Neither clashes with the other → test: same branch
Leaving and off:
- 1. A wait ends 2. The story is held again → test: hold again

## Faults

"Read" means confirmed in the code, not run. "Run" means reproduced by calling the function.

| Source | Today | Should | Shared place | Seen |
|---|---|---|---|---|
| Root file card (#779) | `overlap.js:85` drops `planner.sharedFiles` (default has `README.md`), then `:128` says "declares no Touches" | A card or spec naming only shared files counts as declaring | `scan` returns whether anything was declared before the filter; `decide` reads it | read |
| Same-branch file (#1465) | `overlap.js:203` ignores a same-branch story's changed files, but its declared files still refuse | A story on the same branch is never a clash, for ship and card save; no line is printed | `scan` skips it; the two later same-branch filters go | read |
| Shipped file (#1437) | `overlap.js:91-96`: a file this branch already shipped, declared later elsewhere, refuses the next ship and card save (met on PR 728) | It warns with the line in Flow 2 | `scan`, see below | read |
| Too wide card | `cards.js:144-147` adds every earlier file to the next save when the spec has a `## Parts` table (`specs.js:188`); nothing takes it back | `card save --replace` forgets them, other parts' files too: the new card must name those | `saveCard` | read |
| Printed names (#1237) | `short.js:32`: "open PRs 3" becomes PR 3's title. `short.js:60` only protects titles with `(#n)`: "Repair what #12 broke" gets #12 renamed | Plural "PRs" is a mention only before `#`; a title or short title holding a mention, long or short form, is never rewritten inside | `renamed` | run |
| Spec on another branch (#1295) | `specs.js:174` without `shared` reads the own branch or the base only; `cli-status.js:58` does not pass it | Status shows the spec | that call passes `shared: true` | read |
| Tick twice (#1457) | `steps.js:102-104` writes a new `doneAt`; `steps-ship.js:34` then ignores later parts' builds | Ticking a ticked step, by command or dashboard, keeps `doneAt`, `doneBy` and `resolution`; a newly named commit is saved | `changeStep` | read |
| Hold frees at once | `waits.js:228` writes `after` only when held or a new wait exists, and `askHold` (`scripts/dashboard/actions.js:74-82`) never writes it; the ended wait stays and `ends` frees the story | A new hold keeps only its open waits | one function in `waits.js` writes a hold (stage, `after`, `hold`, fact); the command and `askHold` call it | run |
| Note lost (#1422) | A note waits 10 s for the list lock (`store.js:101`), then is refused (typed) or dropped without a word (hooks). The lock wait is the likely cause, not a proven one | `story log` and `learn --apply` wait 40 s. Hook notes keep 10 s and report a failed write | `store.js` exports the typed wait; hooks call `failed` | read |

**Shipped file rule.** A hit becomes the Flow 2 warning, not a refusal, when both hold:
- the file is in the diff from the base to the commit of a green `ship` row of this branch in `runs.jsonl`;
- the other branch has not changed the file.

A push by hand, or a row git cannot read, leaves the refusal.

Dropped points: none. The next-start half of the spec fault is dropped: "no agreed spec" comes from the story's own yes (`next-start.js:36`), not from the spec read.

## Parts

| Part | One concern | Build items |
|---|---|---|
| A | Card and ship refusals: shared-only card, shipped file warns, same branch never clashes, `--replace` | 4 |
| B | Story list facts and printing: tick keeps its time, one hold function, printed names, status sees the spec | 4 |
| C | Notes on a busy list: typed commands wait, hooks report a failed write | 2 |

Two builders: one takes A, the other B then C. No file is in two parts.

## Spec values
1. Each small fault on its checklist is fixed, with a test that failed before

## Touches
**Files and callers**
| File | Function and callers | Part |
|---|---|---|
| `scripts/story/overlap.js` | `scan`, `decide`, `startCheck`, `undeclaredChanges`; callers `card-list.js`, `ship.js`, `end-check.js` | A |
| `scripts/story/cards.js`, `scripts/story/cli-cards.js` | `saveCard`, `card save` | A |
| `docs/features/reviews-and-building.md`, `docs/features/ship-and-merge.md` | `--replace`; the two clash rules | A |
| `scripts/story/steps.js` | `changeStep`; callers `stories.js` `stepStory`, `checklist.js` | B |
| `scripts/story/waits.js`, `scripts/dashboard/actions.js` | `run`, `askHold` | B |
| `scripts/story/short.js` | `renamed`; caller `printed` | B |
| `scripts/story/cli-status.js` | `build` (dashboard calls it) | B |
| `scripts/story/store.js`, `scripts/story/cli-inbox.js`, `scripts/story/learn-apply.js` | `change`, `story log`, `learn --apply` | C |
| `scripts/hooks/agents-status.js`, `scripts/hooks/fact-refusals.js`, `scripts/hooks/agents-entry.js`, `scripts/hooks/agent-gates.js` | the note writes whose result is ignored | C |

**Gone or changed**: changed `story tick` of a ticked step keeps its facts (B); changed `story card save` and `ship` refusals become saves or warnings (A)
**Old tests**: none: the overlap tests were searched for same-branch cases, found none; not run
**Lanes**: story, ship, unit
**Build items**: 10
**In flight**
| Branch | Shared files | Order |
|---|---|---|
| `feature/a-1492-planning-gets-simpler-one-question-round` | `cli-cards.js`, `cli-status.js`, `steps.js`, `store.js`, both feature pages; it does not change `overlap.js`, `waits.js`, `short.js`, `cards.js` (3724823d3) | merges first; build on its versions |
| `fix/a-1513-red-main-repair`, `fix/a-1514-dashboard-clicks-and-lists` | none | merge first |

## Alternatives and non-goals
- Card list: a flag (chosen), dropping unchanged earlier files by itself (loses parallel parts), a separate "card clear" command (more surface).
- Note: longer typed waits and a report from hooks (chosen), 40 s inside hooks (passes the 60 s hook limit and can lose the verdict), a queue of unsaved notes (new state to sweep).
- Shipped file: the ship rows (chosen), the pushed branch on origin (a push by hand would pass a refused file).

## Design probe
Uncovered: the owner's note typed in the dashboard keeps the 10 s wait and shows its refusal: Not included
General form: each repair sits in the function all its callers share.
Wins: fewer manual ways around; no follow-up story needed.
Cost: status reads the other open stories' branches: 0.7 s became 1.2 s warm here (14 listed stories), inside its 2 s budget; a cold read took 2.6 s even without it, and a cut read shows "not started" for "no spec".
Changeability: the typed wait is one constant; the shipped-file rule is one filter in `scan`.
Loop: none: each repair is closed by its test.

## Rollout
No format change; an older pinned copy reads saved cards as before. Undone by reverting the PR.

## Contract
- New flag: `story card save <id> <card.md> --replace`.
- New line: `Warning: #<other> declares <file>; this branch shipped it before, so it is no clash`.
- Kept: every other refusal and output line.

## Test plan
Journey root file (`test/story/overlap-refuse.test.js`):
  1. Card naming only `README.md` → save exits 0
  2. Refused: card naming no file → "declares no Touches", nothing saved
Journey shipped file (`test/ship/ship-undeclared-touches.test.js`):
  1. A green ship row's commit holds the file, another story's card then declares it → card save and ship print the new line, exit 0
  2. Refused: the other branch also changed the file → as today
  3. Refused: the file was pushed by hand and never shipped green → as today
Journey same branch (`test/ship/ship-undeclared-touches.test.js`):
  1. A story on the same branch declares the file → card save and ship pass, no line
Journey replace card (`test/story/overlap-refuse.test.js`):
  1. A story with a `## Parts` spec saves wide, then narrow → the other story is still refused
  2. Save with `--replace` → the other story saves, and the dropped files are no longer claimed
Journey busy list (`test/story/phase3-stories.test.js`):
  1. Lock held by a live pid for 11 s, then freed → `story log` exits 0, the note is there
  2. Lock held past 10 s at an agent's stop → a `hook-failed` fact names the note, the hook exits 0
Journey spec elsewhere (`test/story/status.test.js`):
  1. A spec on story 1's branch names story 2 → `story status` does not say "no spec" for 2
Journey hold again (`test/story/checked-waits-2.test.js`):
  1. Wait on a done story, then `hold --ask` → still on hold
  2. The same through the dashboard's "On hold" → still on hold
Rules (unit tests):
- `renamed`: "open PRs 3", "Repair what #12 broke" and the cut form of a long title holding `#12` stay; "PRs #3" and "PR 3" are still named (`test/unit/title-first.test.js`).
- Tick twice, by command and by `stepStory` as the dashboard calls it: same `doneAt`; tick again with another commit: new commit, same `doneAt` (`test/story/story-types.test.js`).
Test files: `test/story/overlap-refuse.test.js`, `test/ship/ship-undeclared-touches.test.js`, `test/story/phase3-stories.test.js`, `test/story/status.test.js`, `test/story/checked-waits-2.test.js`, `test/unit/title-first.test.js`, `test/story/story-types.test.js`

## Critique
All 7 taken in.
- 1: Hook waits → Spec value 1 (Note lost, Part C: typed commands only wait 40 s, hooks report)
- 2: Pushed is not shipped → Spec value 1 (Shipped file rule; journey shipped file, row 3)
- 3: Untrue warnings → Spec value 1 (new line in Flow 2; same branch prints none)
- 4: One same-branch rule → Spec value 1 (Same-branch file, Part A item 3)
- 5: Dashboard hold → Spec value 1 (Hold frees at once, Part B item 2)
- 6: Next-start half → Spec value 1 (dropped under Faults; status timed, Design probe Cost)
- 7: `--replace` test and other parts → Spec value 1 (Too wide card; journey replace card)
Lows: ship test file and lane added; old tests searched, still not run.
Cases: tick from the dashboard, tick with another commit, long title with a number → Test plan, Rules.

## Status
- Done: critic's findings worked in; not agreed, no test run.
- Next: agreement, tests first per part.
