<!-- template: spec v4 -->
# Dashboard clicks and lists: three small faults (#1514)

Feature: Dashboard clicks and lists (#1514)
Targets: `docs/specs/pictures/clicks-refused-line.png@5c9fd14` (owner confirmed)
Built: docs/specs/pictures/dashboard-clicks-and-lists-built-1.png@244c028, docs/specs/pictures/dashboard-clicks-and-lists-built-2.png@3cf2f01 (#1514, replaces 5c9fd14-clicks-refused-line.png)
States: full `docs/specs/pictures/clicks-refused-line.png`; empty none: with no agents the line takes the button row until Close, as the questions of today do; narrow none: the narrow words are the short column of the table below
Goal: A press that fails says nothing, and a finished list can stay grey.
Done when: a refused press shows one line with what to type, and every open Done list loads after Try again.
Concepts: problem silent failure, stuck loading state; design error message with a manual way; implementation one refusal path, reactive read of what is open; code `note`, `askBlock`, `useDone`
What it is: You are told when a button above the message box did not work, and finished lists load again.
Why: Four presses swallow a refusal, and a second list opened during a failed read stays grey.
How it works for you: One line says what did not start and what to type; Try again fills every open list.
What changes: No press fails silently and no open list needs closing and opening again.
Who: everyone who uses the box or the finished list, when something fails.
Use case: a press or a read fails, and the user still gets what they asked for.
Not included: a Try again button for the box; any change for closing by a name button (already right, below).

## Checked causes

| Fault | Found in the code | Result |
|---|---|---|
| 1. Refused press | `recap`, `questions`, `nightStatus`, `askWhy` in `hooks/band/ask.tsx` have an empty `catch` and never read `drop`; their callers in `buttons.tsx` and `register.tsx` do not redraw | fix |
| 2. Day closed by its name button | gone since #1405: `Opener` keeps the body through `useLayoutEffect(… setPresent(true), [open])`, not through `change()`. A probe closed a day by name and by head: same glide 200px to 80px, all 3 rows kept | no code change |
| 3. Second list after a failed read | `more()` in `use-done.js` returns while `failed` is set; `retry` reads only the failed name. A probe: after Try again one read (`list=fixed`), Closed keeps its grey row | fix |

- Fault 2 was true at `ebb0f0b6` (the review that found it); `present` was then set in `change()` only.
- The probes used the built `app.js` on the fake page. Not tried in a real browser.

## Use cases

- A user wants a recap, the questions, the night status or an answer why when the press is refused → Spec value 1
- A user wants the rows of every list they opened when a read failed and then works → Spec value 3
- A user wants a day to glide shut when closed by its name → Spec value 2

## User journeys

First and daily:
- 1. Press Recap 2. It is refused 3. One line says what to type, Close removes it → test: band-refused
Failure and recovery:
- 1. Open a list while reads fail 2. Open a second 3. Try again 4. Both fill → test: done-retry
Another person or machine: none: same as First and daily above
Leaving and off: none: nothing is stored or switched on

## Parts

| Part | One concern | Build items |
|---|---|---|
| A | the refused press and the open lists | 2 |

## Spec values

1. A refused Recap, Night status, Questions or Ask why shows one line in the block above the message box, for example "Recap did not start.", with what to type instead and Close; no Try again button.
2. A day closed by its name button glides shut.
3. A Done list opened after a failed read loads after Try again.

| Press | Title | Reason | Shorter, for one line |
|---|---|---|---|
| Recap | Recap did not start. | Type "/trickster:recap" in the message box. | Type "/trickster:recap". |
| Questions | Questions did not start. | Type "/trickster:questions" in the message box. | Type "/trickster:questions". |
| Night status | Night status was not sent. | Type "night status" in the message box. | Type "night status". |
| Ask why | Ask why was not sent. | Ask in your own words in the message box. | Ask in your own words. |

## Compare list

- the block after a refused press, text: today nothing, target the picture → the picture (owner 02-01)

## Build

- **Box**: one helper in `ask.tsx` runs the call, treats a throw or an answer with `drop` as refused, calls `note(title, reason, shorter)` and redraws. The four functions use it and take `redraw`.
- The line stays until Close or another question takes its place, as the other notes do.
- **Lists**: the effect in `Done.jsx` that reads the stories of shown days reads every open list not yet read (`shown`, today's day), and also runs when `failed` clears. It returns while `failed` is set.
- The read in `toggle()` then goes: the effect covers it. `retry` stays for the next page of a list already read.
- No loop: a failed read sets `failed`, and only Try again or a newer read of the section clears it. `busy` stops a double read.

## Touches

**Files and callers**

| File | Change | Callers |
|---|---|---|
| `hooks/band/ask.tsx` | helper; `recap`, `questions`, `nightStatus`, `askWhy` | `buttons.tsx` `buttonRow`; `register.tsx` `press` |
| `hooks/band/buttons.tsx` | passes `view.redraw` to the three | `register.tsx` |
| `hooks/band/register.tsx` | `press` passes a redraw to `askWhy` | the drawn lines |
| `dashboard-src/board/done/Done.jsx` | the effect and `toggle` | `Board.jsx` |
| `scripts/dashboard/assets/app.js` | rebuilt (`npm run build` in `dashboard-src/`), never by hand | the dashboard page |
| `test/helpers/section-kit.ts` | with `refuse` on, `command.run` throws (the real one rejects; only `prompt.submit` answers `drop`) | `hooks/band/section-*.test.tsx` |
| `docs/features/screens.md` | one rules row: a refused press says what to type | none |

**Gone or changed**: none: four functions of the box take one more argument, no name or text goes
**Old tests**: none dropped or changed; the retry tests in `done-section-list.test.js` stay green.
**Lanes**: `dashboard` and the lanes that list `test/helpers/**`; band tests run through `test/unit/agents-band.test.js`.
**Build items**: 2.
**In flight**: no open pull request seen. No file of the Touches table of "Planning gets simpler" (#1492) changes; its `docs/features/board.md` is not needed. Another `app.js` rebuild in flight means rebuilding after the merge.

## Alternatives and non-goals

- A Try again button in the box: not agreed; typing is the other way.
- Let `retry` collect every failed or skipped name: a second record of what is open; the effect reads `shown` itself.
- A change in `Opener.jsx` for fault 2: nothing left to fix.

## Design probe

Uncovered: a press that works after a refused one leaves the line until Close: Not included
General form: one refusal path for every sending press; one rule for lists: open and unread is read
Wins: a fifth button gets the line by using the helper; `toggle` loses its own read
Cost: one builder, one CI run
Changeability: the words sit beside each call in `ask.tsx`
Loop: the line opens on a refusal, Close ends it; the user sees it

## Rollout

- No config or state change, no migration. The band and the page come with the update.
- Undo: revert the merge.

## Contract

- New shown lines: the table under Spec values. Nothing else a user, hook or test reads changes.

## Test plan

Journey band-refused (`hooks/band/section-refused.test.tsx`, new; `section-ask.test.tsx` is at 250 lines):
  1. Refused: Recap, Questions, Status and Ask why, each with `refuse` on (a throw or a `drop`) → its title and what to type, no Try again; Close removes it. Fails today: no line.
  2. Terminal 80 columns, compact, one agent → Questions and Recap both show their shorter words (66 cells free). Fails today.
  3. `section-height.test.tsx` gets the Questions line (the longest): it stays on one line at terminal 75 and app 65.
Journey done-retry (`test/dashboard/done-section-list.test.js`):
  1. Reads fail, open Small fixes, then Closed; reads work, press Try again → both show rows, no grey row. Fails today: Closed stays grey.
  2. Reads keep failing, press Try again → one read per open unread list per press, then none: no loop.
  3. Small fixes fails, then an earlier day is opened; reads work, Try again → the day's stories show. Fails today.
  4. The same with a day's own Closed line → its rows show. Fails today.
Rules: a day closed by its name button keeps its rows while it glides (`test/dashboard/board-one-glide.test.js`). The test holds the animation open with its own `animate` stub (`glideLog` ends it at once): 3 rows, then 0 after its end. It passes today, so it only guards; fault 2 has no failing test.
Test files: `hooks/band/section-refused.test.tsx`, `hooks/band/section-height.test.tsx`, `test/dashboard/done-section-list.test.js`, `test/dashboard/board-one-glide.test.js`

**Pictures** (the Recap line, by the builder):

- Terminal, 80 columns, 3 agents; the button row stays as today, not as in the drawing.
- App, 80 columns, 3 agents; the same.

## Critique

Critic: spec-reviewer opus at da1208779, 5 findings
- 1: the compact test named words that never show → Spec value 1
- 2: the no-loop test contradicted the build; two cases with a day added → Spec value 3
- 3: the fake refusal does not exist in Claude Code: it throws → Spec value 1
- 4: the guard test cannot use its file's helper → Spec value 2
- 5: seven pictures for one text line: two stay → Spec value 1

Draft read: ux-reviewer 02-01 at 076d32f96, 5 findings: test plan case 2, Recap shows its shorter words too (1); picture needs 3 agents (2); button row stays as today (3); no agents not drawn (4); "box." alone on line two, taste (5)
Owner: agreed 02-01, values cc83f56d, main aade011d4

## Status

- Done: spec, causes checked, critic (5 findings, all taken).
- Tests first: 129eeb4f5.
- Built: see the change note; the row in `docs/features/screens.md` follows after #1492.
- Not tried: a real refused press; the browser.
