<!-- template: spec v4 -->
# Board built from one set of parts (#1346)

Feature: Board built from one set of parts (#1346)
Targets: docs/pictures/1346/tracks.png@8efbe05, docs/pictures/1346/arrow.png@4a7af78, docs/pictures/1346/agents.png@acfd243, docs/pictures/1346/small.png@cb48cdc, docs/pictures/1346/quick-place.png@46aa329 (owner confirmed: "yes build them")
States: full docs/pictures/1346/tracks.png, docs/pictures/1346/arrow.png, docs/pictures/1346/agents.png, docs/pictures/1346/quick-place.png; empty docs/pictures/1346/small.png; narrow none: narrow widths keep today's rules
Way: short
Components: new shared opener, list foot, section list, row grid; variant section head, story line, quick view
Goal: everything on the board that lists, folds or cuts looks and moves the same.
Who: the owner, all day, in Firefox; every user of the board.
Reuse: `useOpen` (`dashboard-src/shared/motion.js`) → `shared/Opener.jsx`; `Foot` and `CutList` (`board/ListFoot.jsx`) → `shared/Foot.jsx`; `Group` (`board/Group.jsx`) → `shared/List.jsx`; `keepFold` (`shared/keep.js`); `StoryLine`; new: none exists, the row grid of Agents and Reports (`shared/GridRow.jsx`). The old files are deleted; net fewer lines in `dashboard-src`.
Not included: the rest of the page (stage line, cards' look, story window layout), a light look, Stop for agents.
Data tables (arrow places, opener places, columns, touches, old tests): `board-one-parts-data.md`.

Flow:
  1. The owner clicks "26 more" under a list → it grows to 12 rows; "Show less" makes it small again.
  2. The owner clicks a head with a chevron → it glides open, the same way everywhere, in Firefox too.
  3. The owner right clicks a row or the eye → the quick view stands beside its title; arrows reach every card.
Who can do what: reading and folding: anyone on the page; no new write. Drift's button only copies.
Created / changed: per browser in localStorage: open folds (same keys as today), sizes, "animations" choice, the notice's cross. Nothing on disk or GitHub.
Ends / cleanup: kept values stay with the browser. An ended agent or command leaves the list (values 14, 15).
Settings: Animations: on or off, default as the system says, left menu foot.
Notifications: one line "Windows has animations off…" until the user clicks either button.
Open questions: see the end.

## Use cases
- The owner wants more of a list and then less → Spec value 3
- Wants the Plan's four lists to read alike → Spec value 2
- Wants every fold to move the same → Spec value 4
- Wants a track and its stories told apart → Spec value 6
- Wants agents and reports at one look → Spec value 7
- Wants a short look at any card without leaving it → Spec value 9
- Wants Drift to say what is wrong in words → Spec value 11
- Sees no movement and wants to know why → Spec value 12
- Wants whole titles → Spec value 13
- Trusts that who is listed is really at work → Spec value 14

## User journeys
First and daily:
- 1. Opens the Plan 2. sees Now, then Needs you beside Drift, then Done beside Detours 3. "n more", "Show less". → test: board-lists
- 1. Opens a track, a day, a card's parts 2. each glides, its sign turns. → test: board-openers
- 1. Opens Agents and reports 2. opens an agent's commits 3. clicks a report. → test: board-agents-reports
- 1. Right clicks a card 2. goes left, right, up, down 3. Esc. → test: board-quick-look
Failure and recovery:
- 1. A read of more rows or of a track fails 2. "Try again" stands in the list's foot. → test: board-lists
Another person or machine:
- 1. A user without a mouse 2. Enter or Space on a head, on "n more", on the eye. → test: board-openers
Leaving and off:
- 1. Animations off 2. everything opens at once. → test: board-motion

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Shared parts, the Board's lists and folds (values 1-4, 6, 11) | 4 |
| B | Server: whole titles, whole lists, who is listed (13-15) | 3 |
| C | Agents and reports, quick view, eye, animations switch (7-10, 12) | 4 |
| D | Checks page and story window openers; the test of value 5 | 3 |

One pull request, built B, A, C, then D (B keeps `from=` and `after=` working); each stands alone with its files (`board-one-parts-data.md`, "Files"). A's first commit: `shared/{Opener,Foot,List}.jsx`, `useOpen` moved from `motion.js` into `Opener.jsx`, `board/plan/Docs.jsx` on the new imports.

## Spec values
1. **Plan order**: Now; Needs you | Drift; Done in this plan | Detours; Next | Tracks. Nothing waits or drifts: the head's word alone.
2. **Needs you, Drift, Done, Detours are one section component** (`shared/List.jsx`): head (name, count, line), rows of 51 px, empty word on the head line, same height rule, scroll, foot. Only what is inside a row differs. Now, Next and Tracks use it too.
3. **One list foot.** Down arrow: "n more", then up arrow "Show less".
   - n is what does not fit in the small size. Scrolling never changes it.
   - Small: the rows as today. Tall: 12 rows, or all when fewer; dragged to 12 or more, tall is 20. The wheel scrolls in both after a click into the list.
   - Tall and not all in view: "Show less", then muted "19 more, scroll"; it counts down and is no button.
   - "Show less" goes back to the first row; the arrow stays under the pointer.
   - A list never hides one single row. "Back to top" and "next page" clicks are gone.
   - Every "n more" shows at least one more row or says nothing (the Done foot with a row open, #1340).
   - Growing and shrinking glide as in value 4.
   - Every place and its words: data file, "Down arrows".
4. **One opener** (`shared/Opener.jsx`, on `useOpen`; no `interpolate-size`):
   - Sign: `right`, 14 px, muted, turns 90 degrees; in the sign column, or at the row's right end where a sign stands.
   - Height glides `t-open` (160 ms), closing too, content drawn until closed; rows below move along; the clicked row stays.
   - The whole head is the target; links and buttons keep their own; Enter, Space, `aria-expanded`.
   - Content that comes later: grey rows take its room, no second glide (`one-list-behaviour-parts.md`, B). A second click turns back. Animations off: at once.
   - Every place: data file, "Openers". The View menu, windows, quick view and story panel are no openers.
5. **A test refuses a second version**: outside `dashboard-src/shared/`, no `<details`, no `aria-expanded` (except beside `aria-haspopup`), no `name="right"`, no `data-list-foot`, no `lfb`.
6. **Tracks**: 24 px above a track but the first; its stories indented to its name, 13 px normal, muted facts; a chevron at its right end; "14 more" shows all at once, "Show less".
7. **Agents and reports** are one section where Agents stands; Reports leaves from under Done.
   - Agents left, reports right, one row grid (`shared/GridRow.jsx`); columns: data file, "Columns". Boxes only for the section, none per agent.
   - Each half 7 rows (the handle changes both), scrolls alone, own foot. An opened agent takes room inside its half.
   - Head closed: "1 quiet, 5 at work, 1 to collect"; middle "the longest has run 41 min, 3 new reports"; right the first agent, else the newest report.
   - One half empty: its head line alone ("Nobody at work", "No reports yet"), the other over the full width. Both: "Nobody at work, no reports yet", the section does not open.
   - An agent has a chevron only with commits or files; a report has none, its row opens the document.
8. **Quick view place**: beside the title of what was clicked, 12 px behind its end, top on the row's top; no room at the right: left of the row or card. A cut title ends at the box's edge. Its own title is whole, a part or step two lines at most.
9. **Quick view arrows**: up and down as today, but a cut To do section opens first ("n more"), so no card is skipped. Left and right: the next column that has cards, the card at about the same height, the column scrolls into view. Pictures take left and right only while a picture has the focus. Foot: "Esc closes, ← → ↑ ↓ cards". From a list line, left and right do nothing.
10. **The eye**: icon only, 15 px muted, no background, a button; click or right click opens; tooltip "Quick view (right click)". Shown on hover and focus. Rows: left of the copy sign (Tracks: before the number), only the title's box ends 48 px earlier. Cards: right edge of the number's line. Never over text.
11. **Drift in plain words**: head "3 not in the plan"; row "somebody works on it, but it is not in the plan" or "nobody wrote what it is for"; the button copies "Take story 1157 into the plan, or put it on hold." or "Write down what story 1188 is for."
12. **Animations switch** at the left menu's foot, above owner and version: "Animations: on", "off", or "off, as in Windows" (elsewhere "as in your system settings"). "Motion" leaves View. System off and nothing chosen: above the sections "Windows has animations off, so the board stands still.", "Turn on for the board", a cross.
13. **Whole titles** everywhere on the Board, Checks and quick view: the stored title; where it ends in "…", the first line of the details when that line starts with it. A hand-written `short` stays, a `short` ending in "…" is not used. Only the box's edge cuts (CSS), the tooltip has it whole.
14. **Ended agents leave the list** (board and `trickster agents`): one with a delivered hand-back and no later tool event, or stopped with no command of its own listed. One waiting for its own background command stays, "waiting for its run", and Now names it, never "Nobody on it". Ship and agent slots do not change.
15. **Ended background commands leave `trickster agents`**, at the latest after 2 h as today.

## Compare list
- Plan order: today Needs you and Drift first, target Now first → target (owner 25-12)
- Quick view: today at the clicked section's end, target beside the title → target (owner 25-12)
- Eye: today pill with "Right click", target icon → target (owner 25-12)
- Motion switch: today in View, target left menu foot → target (owner 25-12)
- Reports rows: today five columns, target the same content trimmed to half width → target (owner 25-12)
- Words of the arrows and Drift: data file and value 11 (owner 25-12)

## Touches
**Files and callers**: data file, "Files".
**Gone or changed**: gone `board/ListFoot.jsx` (A); gone `board/Group.jsx` (A); gone `shared/Fold.jsx` (A); gone `interpolate-size` (A); gone `::details-content` (A).

Also gone: "Back to top", the "Right click" words. The attributes data-section="reports" (on the reports half) and data-motion-switch (on the moved switch) stay.
**Old tests**: data file, "Old tests".
**Lanes**: dashboard; story lane for part B.
**Build items**: 14.
**In flight**: `gh pr list` showed no open pull request when written.

## Alternatives and non-goals
| Option | Verdict |
|---|---|
| Fix each fold where it is | no: that is how they drifted |
| Opener without `<details>` | no: the shared opener still draws `<details>` where one stands today, so keys, kept state and tests stay; it sets `open` itself after the glide |
| One foot, lists stay as they are | no: the owner's "key point" is the whole section |

## Design probe
Uncovered: a touch screen (no hover for the eye): the title still opens the story. Narrow widths are not drawn: today's rules hold.
General form: a list is `List` + `Foot`, a fold is `Opener`; a new screen gets both and the test keeps it so.
Wins: one place to change a foot or a movement; less CSS and code.
Cost: four parts in turn, one PR; many old dashboard tests read the Plan and Reports.
Changeability: sizes 12 and 20 in `Foot`; times in `scripts/dashboard/tokens.js`.
Loop: none: every click opens and closes what it shows; a new own fold or foot fails the test of value 5 in the PR that adds it.

## Rollout
- No migration. A pinned older dashboard reads the same state; `scripts/dashboard/assets/` are built again, never merged by hand.
- Undo: revert the PR.
- Value 15 stays in: value 14's waiting ends by it.

## Contract
| What | Change |
|---|---|
| `GET /api/plan?track=` and the track's stories in `/api/plan` | all stories in one answer |
| `GET /api/done` lists | `list=…&all=1`: the whole rest |
| Titles in `/api/*` | whole (value 13) |
| `/api/state` `agents` | `waits: true` on one waiting for its run; ended ones not sent |
| `trickster agents` | ended agents and commands not printed; a waiting one says `waits for its run` |
| localStorage | `trickster-motion`, fold and size keys kept; new `trickster-motion-told` |
| Commands, config keys | none |

## Test plan
Behaviour in the existing dashboard tests; sizes and movement are looked at, not unit-tested.

Journey board-lists (`test/dashboard/plan-panel-tiles.test.js`, `board-sections.test.js`):
1. 31 detours → "26 more" → 12 rows and "Show less" → 5; 6 rows → no foot; no "Back to top" anywhere; the four Plan lists share one head and foot markup
2. Done with a row open and one new story → the foot's click shows a row
Journey board-openers (new `test/dashboard/board-openers.test.js`):
3. the lint of value 5 over `dashboard-src`; Enter on a head toggles `aria-expanded`
Journey board-agents-reports (`test/dashboard/board-agents-line.test.js`, `new-plan-docs.test.js`):
4. 7 agents, 21 reports → one section, two halves; a report row opens the document; empty halves as value 7
Journey board-quick-look (`test/dashboard/board-quick-look.test.js`):
5. right from a column skips an empty one; the focused picture takes the arrows; the eye's click opens
Journey board-motion (`test/dashboard/board-motion.test.js`):
6. the switch at the menu; system off and nothing chosen → the line, either button ends it
Journey agents-listed (`test/story/agent-pulse.test.js`):
7. handed back, no later tool → not listed; stopped with its own command running → listed and waiting; the command's end notice → row gone
Rules (unit tests): whole title (cut title, detail line that does not start with it, short with "…"); `placeAt` (`test/unit/dashboard-look-place.test.js`).
Alignment, one measure: `trickster shot <board> <out.png> --breaks` on the built board: no find in the Plan's four lists and both halves.
Real run: the built board on this repository. Chrome: `trickster shot` pictures beside the targets. Firefox: agents start no browser, so the owner tries: open and close each kind, click twice fast, "n more", quick view arrows.
Test files: `test/dashboard/board-openers.test.js`, `plan-panel-tiles.test.js`, `board-sections.test.js`, `board-agents-line.test.js`, `new-plan-docs.test.js`, `board-quick-look.test.js`, `board-motion.test.js`, `test/story/agent-pulse.test.js`, `test/unit/dashboard-look-place.test.js`.

## Open questions
Each is built as recommended unless the owner says otherwise.

| Question | Recommendation |
|---|---|
| Drift's head with both kinds | "2 not in the plan, 1 without a description" |
| Who tries Firefox | the owner, five clicks, before the merge |
| `dashboard-look.md`'s component table | the build PR names the four parts there |

## Critique
Draft read: ux-reviewer 25-12 at eda40dc237c7aea624256601b49f4f72a69b2681
Critic: spec-reviewer 25-12 at a0d16dd1, 8 findings
- the opener's state and timing were open → taken, data file "Openers"
- A's first commit and C's files were incomplete → taken, Parts, data file "Files"
- value 15 and how value 14 is read → taken, values 14, Rollout, data note
- up and down skipped cut cards → taken, value 9
- rules of the drafts' list were missing → taken, value 3, data file "Further rules"
- the test of value 5 met arrows that fold nothing → taken, data note
- old tests and helpers were missing → taken, data file "Old tests"
- story window openers could drop out → taken, Parts, D
Critic: spec-reviewer 25-12 at 164e76f7, 2 findings
- A was built before the answers it needs from B → taken, Parts
- the unknown cause in value 14 could stall the build → taken, data note
Owner: recommended answers, unattended 25-12, values 7c0438b8, main abd87cd6e

## Status
- 25-12: written from the drafts the owner accepted and the later words (Plan order, one section component, left and right). Not tried: all of it; critique taken; next: the failing tests.
- 25-12: tests first written (commit "Tests first: board one parts"), 24 failing; each title names its part. Next: build B, A, C, D.
