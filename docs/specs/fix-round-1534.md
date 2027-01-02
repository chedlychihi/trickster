<!-- template: spec v4 -->
# Fix round: small story list and ship faults (#1534)

Feature: Small story list and ship faults repaired
Targets: none: command line only, no screen changes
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
  2. A builder ships a file its branch pushed before another story declared it → the ship goes on, with a `Warning:` line.
  3. Anyone holds a story with `--ask` after its earlier wait ended → the story stays on hold.
Who can do what: unchanged; `--replace` only where `card save` is already allowed (never an agent).
Created / changed: no new data; a saved card loses its `earlier` list only under `--replace`.
Ends / cleanup: nothing new is created.
Settings: none.
Notifications: none.
Reuse: `scripts/story/overlap.js` `scan`, `decide`; `scripts/story/specs.js` `specSources` (`shared: true`, as data); `scripts/story/steps.js` `changeStep`; `scripts/story/short.js` `renamed`; `scripts/story/waits.js` `run`; `scripts/story/store.js` `change` (`lockMs`).
Not included: the wording of the "declares no Touches" refusal; a longer wait for every other list write; taking back single files from a card.
Open questions: two, below.

1. How is a too wide card file list taken back? Recommended: `story card save <id> <card.md> --replace` forgets the earlier cards' files. Dropping them automatically would lose the files of parts built side by side.
2. A short change or fix touches a file that a story on the **same branch** declares: refused today. Recommended: let it pass with a `Warning:` line, as both go out together. No: drop Part A item 3.

## Use cases
- A maintainer wants to change only a readme when the card names nothing else → Spec value 1
- A builder wants to ship and re-save a card after another story declared an already pushed file → Spec value 1
- An orchestrator wants to take back a too wide card list when it blocks other stories → Spec value 1
- A reader wants counts and story titles printed as written → Spec value 1
- A planner wants status and next start to see a spec on another story's branch → Spec value 1
- An agent wants its note kept when many agents write the list → Spec value 1

## User journeys
First and daily:
- 1. Save a card naming only a shared file 2. It saves → test: root file
Failure and recovery:
- 1. Push a file 2. Another story declares it 3. Save the card and ship again → test: shipped file
- 1. A saved card is too wide 2. Save again with `--replace` → test: replace card
Another person or machine:
- 1. A spec sits on another story's branch 2. Status and next start see it → test: spec elsewhere
Leaving and off:
- 1. A wait ends 2. The story is held again with `--ask` → test: hold again

## Faults

"Read" means confirmed in the code, not run. "Run" means reproduced by calling the function.

| Source | Today | Should | Shared place | Seen |
|---|---|---|---|---|
| Root file card (#779) | `overlap.js:85` drops `planner.sharedFiles` (default has `README.md`), then `:128` says "declares no Touches" | A card or spec naming only shared files counts as declaring | `scan` returns whether anything was declared before the filter; `decide` reads it | read |
| Same-branch file (#1465) | `overlap.js:211-212`: `mergesCleanly` of the own branch is never true, so refused | Question 2 | the `clean` filter in `undeclaredChanges` | read |
| Shipped file (#1437) | `overlap.js:91-96`: a later declaration of a pushed file is a hit for ship (`ship.js:106`) and card save (`card-list.js:46`) | A file on `origin/<own branch>` that the other branch has not changed only warns | `scan`: such a hit goes to `drafts` | read |
| Too wide card | `cards.js:144-147` adds every earlier file to the next save; nothing takes it back | Question 1 | `saveCard` | read |
| Printed names (#1237) | `short.js:32`: "open PRs 3" becomes PR 3's title. `short.js:60` only protects titles with `(#n)`: "Repair what #12 broke" gets #12 renamed | Plural "PRs" is a mention only before `#`; a title or short title holding a mention is never rewritten inside | `renamed` | run |
| Spec on another branch (#1295) | `specs.js:174` without `shared` reads the own branch or the base only; `next-start.js:22`, `cli-status.js:58` do not pass it | Both see it | the two calls pass `shared: true` | read |
| Tick twice (#1457) | `steps.js:102-104` writes a new `doneAt`; `steps-ship.js:34` then ignores later parts' builds | Ticking a ticked step keeps `doneAt`, `doneBy` and `resolution`; a named commit is still saved | `changeStep` | read |
| Hold frees at once | `waits.js:228` writes `after` only when held or a new wait exists; the ended wait stays, and `ends` (`:55-57`) frees the story | A new hold replaces ended waits | `waits.js` `run`: `old.after.length` also writes `none` | read |
| Note lost (#1422) | A note waits 10 s for the list lock (`store.js:101`, `artifacts.js:90`), then is refused (`story log`) or dropped silently (hooks) | A note waits 40 s, as a verdict does (`agent-gates.js:232`) | `store.js` exports the wait; note writers pass it | read |

Dropped points: none.

## Parts

| Part | One concern | Build items |
|---|---|---|
| A | Card and ship refusals (`overlap.js`, `cards.js`, `cli-cards.js`) | 1 shared-only card; 2 pushed file warns; 3 same-branch file warns (question 2); 4 `--replace` (question 1) |
| B | Story list facts and printing (`steps.js`, `waits.js`, `short.js`, `next-start.js`, `cli-status.js`) | 1 tick keeps its time; 2 hold replaces ended waits; 3 printed names; 4 spec on another branch |
| C | Notes wait for the lock (`store.js`, `cli-inbox.js`, hooks) | 1 note wait |

Two builders: one takes A, the other B then C. No file is in two parts.

## Spec values
1. Each small fault on its checklist is fixed, with a test that failed before

## Touches
**Files and callers**
| File | Function and callers | Part |
|---|---|---|
| `scripts/story/overlap.js` | `scan`, `decide`, `undeclaredChanges`; callers `card-list.js`, `ship.js`, `end-check.js` | A |
| `scripts/story/cards.js`, `scripts/story/cli-cards.js` | `saveCard`, `card save` | A |
| `scripts/story/steps.js` | `changeStep`; callers `stories.js` `stepStory`, `checklist.js` | B |
| `scripts/story/waits.js` | `run` | B |
| `scripts/story/short.js` | `renamed`; caller `printed` | B |
| `scripts/story/next-start.js`, `scripts/story/cli-status.js` | `startsOf`, `build` (dashboard calls it) | B |
| `scripts/story/store.js`, `scripts/story/cli-inbox.js` | `change`, `story log` | C |
| `scripts/hooks/agents-status.js`, `scripts/hooks/fact-refusals.js`, `scripts/hooks/agents-entry.js` | the note writes | C |
| `docs/features/reviews-and-building.md`, `docs/features/ship-and-merge.md` | `--replace`; the two warn cases | A |

**Gone or changed**: `changed` ticking a ticked step (B); `changed` three refusals become saves or warnings (A)
**Old tests**: none: no existing test is expected to change, not tried
**Lanes**: story, unit
**Build items**: 9
**In flight**
| Branch | Shared files | Order |
|---|---|---|
| `feature/a-1492-planning-gets-simpler-one-question-round` | `cli-cards.js`, `cli-status.js`, `next-start.js`, `steps.js`, `store.js`, both feature pages; `overlap.js` had no change at d1b6f9a5c | merges first; build on its versions |
| `fix/a-1513-red-main-repair`, `fix/a-1514-dashboard-clicks-and-lists` | none | merge first |

## Alternatives and non-goals
- Card list: a flag (chosen), dropping unchanged earlier files by itself (loses parallel parts), a separate "card clear" command (more surface).
- Note: a longer wait for note writes (chosen), a queue of unsaved notes (new state to sweep), a longer default for all writes (the dashboard server would block).

## Design probe
Uncovered: the owner's note typed in the dashboard keeps the 10 s wait and shows its refusal: Not included
General form: each repair sits in the function all its callers share.
Wins: fewer manual ways around; no follow-up story needed.
Cost: status reads one more `git grep` per open story branch, cached per commit, inside its 2 s budget.
Changeability: the note wait is one constant; shipped-file rule is one filter in `scan`.
Loop: none: each repair is closed by its test.

## Rollout
No format change; an older pinned copy reads saved cards as before. Undone by reverting the PR.

## Contract
- New flag: `story card save <id> <card.md> --replace`.
- Kept: every refusal and output line's wording. A pushed or same-branch file uses the existing `Warning:` lines.

## Test plan
Journey root file (`test/story/overlap-refuse.test.js`):
  1. Card naming only `README.md` → save exits 0
  2. Refused: card naming no file → "declares no Touches", nothing saved
Journey shipped file (`test/story/overlap-refuse.test.js`):
  1. Own branch pushed with a file, another story's card then declares it → card save and the ship check warn, exit 0
  2. Refused: the other branch also changed the file, or the own change is not pushed → refused as today
  3. Same-branch story declares the file, short change → the ship check warns (question 2)
Journey replace card (`test/story/overlap-refuse.test.js`):
  1. Save wide, save narrow → the other story is still refused
  2. Save with `--replace` → the other story saves
Journey spec elsewhere (`test/story/next-start.test.js`):
  1. A spec on story 1's branch names story 2 → next start and `story status` do not say "no spec" for 2
Journey hold again (`test/story/checked-waits-2.test.js`):
  1. Wait on a done story, then `hold --ask` → `story list` still shows it on hold
Rules (unit tests):
- `renamed`: "open PRs 3" and "Repair what #12 broke" stay; "PRs #3" and "PR 3" are still named (`test/unit/title-first.test.js`).
- Tick twice: same `doneAt` (`test/story/story-types.test.js`).
- Note: the lock held by a live pid for 11 s, then freed → `story log` exits 0 and the note is there (`test/story/phase3-stories.test.js`).
Test files: `test/story/overlap-refuse.test.js`, `test/story/next-start.test.js`, `test/story/checked-waits-2.test.js`, `test/unit/title-first.test.js`, `test/story/story-types.test.js`, `test/story/phase3-stories.test.js`

## Status
- Done: spec drafted from code reading; no critic yet, not agreed, no test run.
- Next: critic, the two questions, tests first per part.
