<!-- template: spec v4 -->
# Plan panel (#1096): headers, two columns and the four tiles

Goal: every section of the Board's Plan panel has one header shape and its own place, and a footer of four tiles shows what waits, what drifted, what joined the batch and what is finished.

Targets: `docs/specs/pictures/dash-35.png@d8058d7`, `docs/specs/pictures/tracks-open-1.png@90f3c4e` (owner confirmed); 22-12, "Yes, build that": dash-35 for the panel, tracks-open-1 for the track rows (open stories only)

| Fact | Value |
|---|---|
| Who | whoever opens the dashboard of any project |
| Built already | part A, the Now section (values 1 to 3), merged in PR 542 |
| Built here | parts B, C and D on one branch, one PR, after #1150 (section folders) |
| Settings, notifications | none |

## Problem
| Today (`docs/pictures/1015/before-plan-1440.png`) | Effect |
|---|---|
| The open panel is as tall as its longest column | the Checks and Agents strips are far below |
| A step with a long title sits beside its PR text | the title is squeezed into a one-word column |
| Section headers are small muted words | the sections run together |
| Drift rows fill the Needs block as if each were a question | real questions are buried |
| Joined and finished stories show nowhere in the panel | the owner asks in chat |

## Use cases
- The owner sees each story in flight, its step, who has it and since when → Spec value 1
- The owner reads a long step list and the panel does not grow → Spec value 4
- The owner opens a track and reads only its open stories, with their stage → Spec value 4
- The owner sees proposals and stories without a track in one tile → Spec value 5
- The owner sees drift with its command, apart from the questions → Spec value 5
- The owner sees what joined the batch and why, and what was finished → Spec value 6

## User journeys
First and daily:
- 1. Open the Plan 2. two columns of one height, each scrolls inside 3. open a track: its open stories, one line each. → test: plan-panel-columns
- 1. A story drifts 2. it shows in the Drift tile, not in the Needs block 3. copy its command. → test: plan-panel-tiles
Failure and recovery:
- `/api/plan` fails: Now, Needs you and Drift still show, the rest offers "Try again". → test: plan-panel-tiles
- The browser refuses the copy: the command stays selectable and a line says so. → test: plan-panel-tiles
Another person or machine:
- A project with no batch and no track but one gap: the Plan row opens and shows Needs you and Drift only. → test: plan-panel-tiles
Leaving and off:
- The batch is closed: Detours and Done are left out, the rest stays. → test: plan-panel-tiles

## Spec values
Values 1 to 3 (part A) are merged and unchanged: `test/journeys/plan-panel-now.test.js` holds them.
1. Now is the first section: one row for each story in flight, with the six steps Spec, Tests, Build, Review, Ship, Merge.
2. A row shows `#id`, the short title, the bars, "Who has it" and the time; past 5 rows it scrolls inside.
3. Rows, agents and `needsList` come live with `/api/state`; `codex` lists the live Codex jobs.
4. Part B, headers and columns:
   - Every section header is `shared/Head.jsx`: Goal (target), Steps (list, "n left"), Latest (activity, count), Tracks (flag, count), a track's "Notes and specs" (file, count, "All n"), All reports (file, "last n", "Show all n").
   - The columns are 350px high. Left: Goal and the Steps header stay; the steps, then Latest, scroll. Right: the Tracks header stays; the tracks scroll.
   - A step row: the title takes the free width and wraps as one block; one story number; the PR as its number only; the state at the right. A step whose story has part steps adds "parts n/m done" (`partsLine`).
   - A track line: chevron, name, 10-part bar, "n of m done", then "n open", or "nothing left" in muted.
   - An open track lists its open stories in one column, 34px a row, a hairline between: stage-coloured dot, title, stage word in the stage's colour, `#id` in mono last. A story in work has the highlighted row.
   - Kept: the Plan row, Next, Show for earlier steps, PR links, "Show n more" (12 a page), documents, loading and failure lines.
5. Part C, tiles in the order Needs you, Drift, Detours, Done this session: four equal columns; icon tile, title, big count; past 5 rows a tile scrolls inside.
   - `drift` rows leave the Needs block, its count, the menu badge, the page title, the card edge and the "Needs you" filter. The closed Plan row shows "n gaps" when n is above 0.
   - n is the number of `drift` rows. A story can have two (no track, no description), so n counts gaps, never stories.
   - Needs you (amber): one row for each `proposal` row ("a proposal waits", "Review" opens its address), then one row "n stories without a home · needs a track" (`no-track` and `general`) with "Triage", which copies `/triage`. The count is the number of rows, as drawn. Ideas are never counted: they stay in the To do column.
   - Proposals stay in the Needs block too, so a closed Plan hides none.
   - Drift (red): one row for each gap, with a chip and its command to copy. The count is the number of rows.

     | Gap | Line | Chip |
     |---|---|---|
     | `outside-batch` | worked on outside the open batch | outside |
     | `merged-not-done` | merged, but not done | not done |
     | `no-description` | has no description | no words |
   - A command is copied as the server wrote it; with `<…>` words in it, a line says "Replace the <…> words first".
   - Empty: count 0 in grey, "Nothing waits here" and "Zero gaps is the normal case.".
   - New data: a `drift` row of `needsList` also carries `gap`. Both tiles read `/api/state`, so they are live.
   - With no step and no track the Plan row still opens when there is a gap or a proposal: "No plan chosen yet", "n in flight", "n gaps".
6. Part D, two tiles of the open batch; with no batch both are left out.
   - Detours (violet, dots on a line): stories that joined after the batch started and are still in it, newest first, each with its reason. Source: `batch.changes` of type `joined`; a story that joined twice shows once, its last reason.
   - Done this session (green): stories with `resolution.kind` `done` and `doneAt` after the batch's start, newest first; a line "n merged" counts those with a PR; each row has a tick and its PR number as a link.
   - Empty: count 0 in grey, "No detours", "Nothing finished yet".
   - New data in `/api/plan`: `detours: [{ id, short, why, at }]` and `done: [{ id, short, pr, prUrl, at }]`, at most 12 each. The Plan row's data gets `detoursTotal`, `doneTotal` and `mergedTotal`: counts come from these, and a change of them makes an open panel read again.
7. Every text is a JSX text node, no `dangerouslySetInnerHTML`; no project's own words; each file under 260 lines.

## Compare list
"Owner 22-12": the answer or a confirmed picture says it. "Recommended": taken under the owner's standing instruction, not confirmed one by one.

| Place | Drawn | Built | Basis |
|---|---|---|---|
| Track rows | dash-35: two columns, done stories ticked | tracks-open-1: one column, open stories, "n open" | Owner 22-12 |
| Tracks header | tracks-open-1: a line of explanation | dash-35: title and count | Owner 22-12 (dash-35 rules the panel) |
| Ideas without a track | not told apart | in the To do column, never in the tile | Owner 22-12 |
| Stories without a description | not drawn | rows in Drift | Owner 22-12 |
| Tile names and order | Needs you, Drift, Detours, Done this session | the same (the 19-12 spec said "No home") | Owner 22-12 |
| Latest | scrolls after the steps | the same (the 19-12 spec pinned it) | Owner 22-12 |
| Step progress | "2 of 4 merged · now #1007" | "parts n/m done" | Recommended |
| Steps header | button "Report now" | left out: `trickster story report` does not exist yet | Recommended |
| Step row | several story numbers | one, the step's story | Recommended |
| Proposals | tile only | tile and Needs block | Recommended |
| Proposal row | "1 proposal waits" | "a proposal waits": the state holds no number | Recommended |
| Triage | a button to a page | copies `/triage`: that page is gone (#1021) | Recommended |
| Drift command | `story batch add 1012 --why` | the server's whole command | Recommended |
| Plan row | no gap chip | "n gaps" | Recommended |
| Done | "tags dev.337 to dev.339", version pills | "n merged", PR numbers: no version is stored per merge | Recommended |
| Now, who has it | "Codex build", "Waits: ship", "Waits: builder" | role or "Codex", "Waits: you", "Nobody" (merged) | Recommended |
| Now, Ship | the current step on one row | never current (merged) | Recommended |
| "New" tags, the sample note | drawn | not built, they mark the drawing | Recommended |
| Left menu, Inbox | drawn | gone since #1021 | Merged since |

## Parts
| Part | One concern | Build items |
|---|---|---|
| B | Section headers and the two columns | 4 |
| C | Drift out of Needs, the Needs you and Drift tiles | 4 |
| D | Detours and Done tiles | 3 |

- B1 headers through `Head`. B2 the two columns. B3 the step row and "parts n/m done". B4 the track rows.
- C1 `gap` on drift rows. C2 drift out of the Needs counts, "n gaps". C3 the Needs you tile. C4 the Drift tile.
- D1 `detours`, `done` and the totals. D2 the Detours tile. D3 the Done tile.
- One branch, commits in this order; "Tests first" holds all failing tests. 11 items print "suggest: split"; kept as one PR.

## Old child stories become steps
The main conversation does this at the start; this spec changes no story.

| Step | Command | Why |
|---|---|---|
| 1 | `trickster story set <child> --parent none` for #1097, #1098, #1099 | `spec-ready` takes the old child path while a part child has this parent |
| 2 | `trickster story resolve <child> moved --to 1096` for each | their work is parts B, C and D here |
| 3 | `trickster story reopen 1096 "parts B to D"`, if it now shows Done | PR 542 is merged and is still its PR |
| 4 | `trickster story set 1096 --kind feature --done-when "<line>" --branch <build branch>` | kind "other" skips the spec checks; a part step serves a Done-when line |
| 5 | `trickster story spec-ready 1096 --agreed`, after the critic and the Q&A | adds the steps "Part B", "Part C", "Part D" |

## Touches
Paths as they are after #1150.

| What | Files |
|---|---|
| Board | `dashboard-src/board/Board.jsx`, `dashboard-src/board/data.js` |
| Plan | `dashboard-src/board/plan/PlanStrip.jsx`, `dashboard-src/board/plan/PlanSteps.jsx`, `dashboard-src/board/plan/PlanTracks.jsx`, `dashboard-src/board/plan/Docs.jsx`, `dashboard-src/board/plan/plan.css`, new `dashboard-src/board/plan/PlanTiles.jsx` |
| Shared | `dashboard-src/shared/menu.js`, `dashboard-src/shared/pipeline.js` (the list without drift, beside `WAITS`), `dashboard-src/shared/Icon.jsx` (one drawing, branch) |
| Server | `scripts/dashboard/needs.js`, `scripts/dashboard/status-band.js` |
| Built | `scripts/dashboard/assets/app.js`, `scripts/dashboard/assets/app.css` |
| Notes | `docs/rules/dashboard-look.md`, new `docs/changes/1096-plan-panel-tiles.md` |
| New tests | `test/dashboard/plan-panel-columns.test.js`, `test/dashboard/plan-panel-tiles.test.js` (already in the dashboard lane) |
| Old tests that change | `test/journeys/new-plan-full.test.js`: "Steps · 2 left", the bracketed PR title, "the tracks heading carries no count" |
| Old tests that stay green | `test/journeys/plan-panel-now.test.js`, `test/journeys/plan-open-only.test.js`, `test/journeys/new-plan-lazy.test.js`, `test/journeys/new-plan-docs.test.js`, `test/journeys/new-plan-docs-guards.test.js`, `test/journeys/new-board-view.test.js`, `test/journeys/dashboard-needs.test.js`, `test/journeys/drift-lines.test.js` |
| Lanes | dashboard, and those the server files select |

Order: PR 591, then #1150, then this. PR 575 moves the old tests named here: the later one merges main. #965, #1016, #1018 and #1019 share both built files.

## Alternatives and non-goals
- Not chosen: tiles fed by `/api/plan` only: Needs you and Drift would not be live or show without a plan.
- Not chosen: one count of stories for gaps: a story can have two.
- Not included: "Report now" (#844), version tags, writes from the panel, narrow screens.

## Threat model
Story titles, log reasons and commands could hold markup: text nodes only. No new address, write or file reader. A command is shown and copied, never run.

## Design probe
Uncovered: two agents on one story: the Now row names the first, the Agents strip shows both.
General form: a tile is a header, a count and rows from one list; a fifth tile is one more list.
Wins: questions no longer buried in drift; a panel of fixed height; joined and finished work visible.
Cost: one field on drift rows, two lists and three totals in the plan data, one new file, three old asserts.
Changeability: the gap words and the tile order are one table each in `PlanTiles.jsx`.

## Rollout
One PR. No config or state format change, no migration. Undo: revert the PR.

## Contract
Kept: every `data-` hook of the Plan tests. New: `[data-gaps]`, `[data-tile="needs|drift|detours|done"]`, `[data-tile-count]`, `[data-gap="<gap>"]`. New fields: value 5 (`gap`) and value 6.

## Test plan
Journey plan-panel-columns (test/dashboard/plan-panel-columns.test.js):
  1. every section has the one header, with its count and action
  2. a step: whole title, one number, PR number only, "parts n/m done" only with part steps
  3. an open track: open stories only, stage word, highlight for one in work; "nothing left"; "Show n more"
Journey plan-panel-tiles (test/dashboard/plan-panel-tiles.test.js):
  1. drift is gone from the Needs block, badge, page title, card edge and filter; a proposal is in both places
  2. "n gaps" equals the drift rows; a story with two gaps counts twice; an idea counts nowhere
  3. each gap kind: line, chip, command; the `<…>` line; a refused copy
  4. a gap alone opens the Plan row; `/api/plan` failing keeps the first two tiles
  5. Detours: joined, joined twice, left again; Done: a dropped and a moved story are absent; 13 rows give 12 and the total 13
  6. a finished story without a track makes an open panel read again; no batch, no part D tiles; `<img>` in a title is text
Pictures, 1440 wide: the open panel beside each target; heights, scroll and widths are checked there (the tests have no layout).

## Reuse
- `Head`, `Label`, `Bar`, `Icon`, `Copy` (`dashboard-src/shared/`), `needsOf` and `sayOf` (`board/data.js`), `StoryNumber`, `STAGE_WORDS`.
- `storyDrift` (`scripts/story/drift.js`), `planned` (`scripts/story/batch.js`), `partsLine` (`scripts/story/spec-parts.js`), `planData`.

## Critique

## Status
- 19-12: part A agreed, built and merged (PR 542). Parts B to D held for the three-feature plan (#1093).
- 22-12: parts B to D refreshed on main 5c943acd; targets confirmed; critic, Q&A and tests are open.
