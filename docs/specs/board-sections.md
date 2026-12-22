<!-- template: spec v4 -->
# Board: sections with set heights, and the kanban as the main view of the work (#965)

Feature: each section of the board has its own set height and scrolls inside, every story line opens its story, and the stage columns show at a glance what moves.
Targets: docs/specs/pictures/board-cards-1.png@cbeea95, docs/specs/pictures/board-cards-2.png@fe7a18c, docs/specs/pictures/board-cards-3.png@9823c44, docs/specs/pictures/board-cards-4.png@d43f1db, docs/specs/pictures/board-cards-5.png@9e9269c, docs/specs/pictures/board-sections-1.png@7f2aa88, docs/specs/pictures/board-sections-2.png@5a3e1c0, docs/specs/pictures/board-sections-3.png@8af7619, docs/specs/pictures/board-sections-narrow.png@d54204f (owner confirmed); board-cards 23-12 "ok for screens", board-sections 22-12 "yes, build it"; where they differ, board-cards wins
States: full docs/specs/pictures/board-cards-1.png; empty none: empty stages and lists stand in the full pictures, one sentence each; narrow docs/specs/pictures/board-sections-narrow.png
Components: card, column, idea, Quick look docs/specs/pictures/board-cards-parts.png@5ed5e4e; header docs/specs/pictures/board-sections-part-header.png@c88597c; check docs/specs/pictures/board-sections-part-check.png@24c200f; agent docs/specs/pictures/board-sections-part-agent.png@804087a; plan docs/specs/pictures/board-sections-part-plan.png@df5cef8; resize docs/specs/pictures/board-sections-part-resize.png@ae8f445
One spec in several files; a value named here is written out there:

| File | Holds |
|---|---|
| `board-look.md` | the sections and the Plan: order, contents, sizes |
| `board-lists.md` | how lists, lines, reports, detours, resizing behave; rule lines |
| `board-agents-checks.md` | the Agents and Checks sections |
| `board-stages-rest.md` | the stage line and the columns |
| `board-cards.md` | the card, Quick look, the one record a story |
| `board-cards-values.md` | sizes, type and colours of `board-cards.css` |

Goal: the owner, 22-12: "ask yourself what is the utility vs how to display it best".
Who: the owner, all day. Notifications, settings: none. Way: long (it replaces a page).
Not included: Done's own redo, the story window's names (#1186), phones, very low windows, twelve or more stages.

**Build items:** 1 set heights · 2 one story line · 3 reports without specs · 4 agents · 5 checks · 6 detours · 7 stage columns, stage line · 8 quiet head and small notes · 9 resizable panels · 10 font · 11 one record a story · 12 the card · 13 Quick look

Owner answers: 22-12 (sections) `board-lists.md`, 22 and 23-12 (kanban, Needs you) `board-cards.md`, both "What the owner said". One branch, one PR. Grouped in: #989, #1016, #1019, #1045; the story window and the Checks page come next (#1186).

## Problem
| Today | Effect |
|---|---|
| Plan and Tracks share 312px; in some lists only a story's number links; "All reports" lists every spec | too little to read, clicks that do nothing, hand-offs drown |
| A dead agent looks at work for 12 h; Checks knows only this PC | the owner trusts a wrong board |
| 5 agents work, 2 cards show it; a card says "check failed", Needs you "Checks passed" | the kanban does not show the work moving |
| On hold is a small mark without its reason; "To do 74" is 29 stories and 45 ideas | nobody sees what is stuck or comes next |
| The Plan says "Review, step 4 of 6", the column To do | two answers about one story |

## Use cases
- Reads the plan and the tracks in place, each scrolled by itself → Spec value 1
- Opens a story from any line that names it → Spec value 2
- Finds the last hand-off or night report at once → Spec value 3
- Sees who works on what, and who is stuck → Spec value 4
- Sees what is being checked and what is red, on GitHub or this PC → Spec value 5
- Sees only unplanned work as a detour → Spec value 6
- Makes a section higher or a part wider, and finds it so again → Spec value 11
- Sees at a glance which stories move, in which stage, and what is red or quiet → Spec value 7
- Reads on a card who works, check, steps, parts, track, place, and why it is on hold → Spec value 14
- Finds the same facts in the Plan and on the card → Spec value 13
- Sees a story's screens without leaving the board → Spec value 15

## User journeys
First and daily:
- 1. Open the Plan 2. running stories stand above finished ones, Next has only what comes next. → test: board-sections
- 1. Drag Checks' edge two rows down 2. reload: still so 3. double-click: as before. → test: board-resize
- 1. Click a title 2. the story opens. → test: board-story-line
- 1. Open the board 2. the last stage that moves is in view. → test: board-columns
- 1. An agent starts 2. the card turns blue; the Plan says the same stage. → test: board-one-record
- 1. Space on a card 2. its pictures and steps 3. Space: gone, focus on the card. → test: board-quick-look
Failure and recovery:
- 1. The plan cannot be read 2. it says so; the rest shows. → test: board-sections
- 1. GitHub cannot be read 2. Checks says so; no card says "passed". → test: board-checks-line
- 1. An agent goes silent 2. line and card turn amber. → test: board-agents-line
- 1. A picture or the story cannot be read 2. Quick look says so, the rest stands. → test: board-quick-look
Another person or machine:
- 1. A project without GitHub, plan or pictures 2. cards show title, number, "No track"; no empty frames. → test: board-cards
- 1. A project with its own stage and a limit 2. it has its column and "3 of 5". → test: board-columns
Leaving and off:
- 1. No batch 2. Detours and Done are left out. → test: board-sections
- 1. Put a story on hold 2. it stays in its stage with its reason and leaves the plan's places. → test: board-one-record
- 1. Keyboard only 2. Tab, Enter and Space reach card, parts and Quick look. → test: board-cards

## Spec values
1. **Lists in set heights** (fixed-height panels with inner scroll), each story in one list of the Plan. `board-lists.md`, "Lists".
2. **One story line**: every line that names a story opens it, through one component. `board-lists.md`, "Story line".
3. **Reports: hand-offs, reviews and night reports only**, new ones marked. `board-lists.md`, "Reports".
4. **Agents at work: rich cards, two across**, with role, time, story, last commits, quiet after `quietMinutes`. `board-agents-checks.md`.
5. **Checks: running and red only**, of this PC and GitHub, red first, opening on their parts and failing lines. `board-agents-checks.md`.
6. **Detours: unplanned work only**; a planned join is marked with `--planned`. `board-lists.md`, "Detours".
7. **The stage columns**, a stage line above them, ideas before To do, 20 cards and more on scroll. A story on hold stays in its stage. `board-stages-rest.md`.
8. **Quiet head and small notes.**
   - Nothing needs the owner: no "Needs you" block; the head says "Nothing needs you" in plain quiet text (#1016).
   - Every work in progress shows (#1045): agents, Codex jobs, checks, stories in Now. No further list.
   - Punch list Dashboard, notes about these files: 14, 22, 23, 25 to 31.
9. Every text is a JSX text node; no project's own words; each file under 260 lines.
10. **One look for all parts**: headers, groups, rows, tiles, colours, type: `board-look.md`. Orange words only in Needs you, the page head and Quick look's Now.
11. **Resizable panels** (splitters with **container queries**), kept per browser. `board-lists.md`, "Resizing".
12. **The font ships with the dashboard**: Inter (48 KB, SIL Open Font License, its text beside it), served as bytes (`font/woff2`) by the dashboard itself, no outside address. Not loaded: Segoe UI, nothing jumps.
13. **One record a story** (coordinated views): one function on the server gives stage, track, place, steps, parts and check; Plan and kanban read it. `board-cards.md`.
14. **The card**: what moves leads, by colour; needs-you is a small sign. `board-cards.md`.
15. **Quick look** (Space): only extra, read only. `board-cards.md`.

## Reuse
`StoryRow.jsx` (its two lines become `StoryLine`), `Glyph`, `Dot`, `Copy`, `useDocs`, `createPrs`, `quiet` of `scripts/story/agents-cli.js`. For the record and Quick look: `board-cards.md`.

## Parts
One builder after the other; each builds `app.js` and `app.css` (the only shared files) and takes the tests of its area.

| Part | One concern | Build items |
|---|---|---|
| 1 | One record a story, on the server | 1 |
| 2 | Plan and report data, planned joins | 3 |
| 3 | Agent and check data | 2 |
| 4 | Frame: font, tokens, shared parts, resizing | 3 |
| 5 | Plan, Needs you, Reports | 3 |
| 6 | Agents, Checks | 2 |
| 7 | Stage line and columns | 2 |
| 8 | Card, Quick look, docs | 3 |

Part 1 only adds `views`; part 7 switches the page to it and removes `placed` and `plan.todo`. Part 3 fills `check` in part 1's file; parts 5 and 7 both change `Board.jsx` and `data.js`.

## Touches
Folders: `dashboard-src/board/` and `dashboard-src/shared/`, `scripts/dashboard/`.

| Part | Files |
|---|---|
| 1, record | new `scripts/dashboard/story-view.js`, `scripts/dashboard/spec-worker.js`; `scripts/dashboard/new/state.js`, `scripts/dashboard/rows.js`, `scripts/dashboard/state-cache.js`, `scripts/dashboard/server.js` (starts the worker), `scripts/story/store.js` (one stage function), `scripts/ship/merge-queue.js` |
| 2, plan data | `scripts/dashboard/status-band.js`, `scripts/dashboard/needs.js`, `scripts/dashboard/documents.js`, `scripts/dashboard/reports.js`, `scripts/story/batch.js`, `skills/orchestrate/plan.md` |
| 3, agent and check data | `scripts/dashboard/running.js`, `scripts/dashboard/prs.js`, `scripts/dashboard/numbers.js`, `scripts/lib/gh.js`, `scripts/codex/jobs.js`, `scripts/hooks/agents-status.js` |
| 4, font, tokens | `scripts/dashboard/server.js` (full: its asset table moves), new `scripts/dashboard/assets.js`, `scripts/dashboard/new/page.js` (list, shield, flag and pause signs), `scripts/dashboard/tokens.js`, `scripts/dashboard/assets/inter-latin-wght-normal.woff2`, `scripts/dashboard/assets/inter-OFL.txt` |
| 4, shared | new `dashboard-src/shared/StoryLine.jsx`, `dashboard-src/shared/Lines.jsx`; `dashboard-src/shared/parts.css`, `dashboard-src/shared/base.css`, `dashboard-src/shared/Copy.jsx`, `dashboard-src/shared/words.js`; `dashboard-src/shared/Strip.jsx` goes |
| 4, board | new `dashboard-src/board/Section.jsx`, `dashboard-src/board/Group.jsx`, `dashboard-src/board/ListFoot.jsx`, `dashboard-src/board/Splitter.jsx`, `dashboard-src/board/sizes.js`; `dashboard-src/board/Board.jsx`, `dashboard-src/board/data.js`, `dashboard-src/board/board.css`, `dashboard-src/main.jsx` |
| 5, Plan, Needs you | `dashboard-src/board/plan/Docs.jsx`, `dashboard-src/board/plan/plan.css`, `dashboard-src/board/plan/plan.js`, `dashboard-src/board/plan/PlanNow.jsx`, `dashboard-src/board/plan/PlanSteps.jsx`, `dashboard-src/board/plan/PlanStrip.jsx`, `dashboard-src/board/plan/PlanTiles.jsx`, `dashboard-src/board/plan/PlanTracks.jsx`, `dashboard-src/board/plan/StoryRow.jsx` (`StoryRow.jsx` goes, `PlanSteps.jsx` becomes `PlanNext.jsx`), `dashboard-src/board/needs/NeedRow.jsx`, `dashboard-src/board/needs/needs.css`, `dashboard-src/board/needs/Needs.jsx` |
| 6, Agents, Checks | `dashboard-src/board/agents/agents.css`, `dashboard-src/board/agents/Strips.jsx`, `dashboard-src/board/checks/checks-strip.css`, `dashboard-src/board/checks/ChecksStrip.jsx` |
| 7, columns | `dashboard-src/board/columns/Columns.jsx`, `dashboard-src/board/columns/groups.js`, `dashboard-src/board/columns/columns.css`, `dashboard-src/board/tools/Tools.jsx`, `dashboard-src/story/Story.jsx` (reads the record), `scripts/dashboard/new/state.js`, `scripts/dashboard/placement.js`; new `dashboard-src/board/columns/StageLine.jsx`, `dashboard-src/board/columns/Ideas.jsx` |
| 8, card | `dashboard-src/board/columns/Card.jsx`; new `dashboard-src/board/columns/card.css`, `dashboard-src/board/look/QuickLook.jsx`, `dashboard-src/board/look/look.css` |
| every part, built | `scripts/dashboard/assets/app.js`, `scripts/dashboard/assets/app.css` |
| 8, now wrong elsewhere | `docs/rules/dashboard-look.md`, `docs/rules/taste.md`, `docs/specs/tracks-tidy.md`, `docs/specs/board-scroll-plan.md`, `docs/specs/plan-panel.md`, `docs/specs/new-dashboard.md`, `docs/specs/dashboard-complete.md`; new `docs/changes/965-board-sections.md` |
| each part, old tests | `test/dashboard/`: board-scroll-plan, board-todo-orderof, new-board-view, new-step-rules, new-titles, no-inbox-page, light-board, plan-open-only, plan-panel-columns, plan-panel-tiles, plan-panel-now, new-plan-full, new-plan-docs, new-story-window; part 7: `test/unit/dashboard-new-todo.test.js`, `test/dashboard/light-weight.test.js`; `test/unit/dashboard-new-board.test.js`, `test/helpers/new-board-sample.js` |

## Alternatives and non-goals
| Rejected | Why |
|---|---|
| Free tiles, moved anywhere | owner: drag the edges only |
| For the columns and the card | `board-cards.md`, "Rejected" |
- Out: #1018, #968, #1186.

## Threat model
Titles, reasons, check names, log lines and picture labels are text, never markup. GitHub's: `board-agents-checks.md`. No new write, no new address but the font's.

## Design probe
Uncovered: a very low window; twelve or more stages in the stage line → Not included
General form: every list has a set height and scrolls inside; a story is always one record, drawn as a line or as a card.
Wins: one calm shape at any amount of data; no two places disagree about a story.
Cost: long lists are read through a window; about 100 bytes a story more in `/api/state`.
Changeability: a new fact about a story is one field of the record; rows and cards drawn are constants; sizes and colours are variables.

## Rollout
- After #973 and #1181. No setting, no migration. After the update the orchestrator marks the planned stories of the open batch with `--planned`.
- A page left open over the update keeps its old code until it is reloaded; until then it places cards by the row's own stage.

## Contract
| New or changed | Shape |
|---|---|
| `views` in `/api/state` (part 1) | the record of `board-cards.md` |
| `placed`, `plan.todo` (part 7) | go; `columns` starts with `inbox` |
| the Plan, reports, batch | `board-lists.md`, "Contract" |
| agents, checks | `board-agents-checks.md`, "Contract" |

## Test plan
The cases of each journey stand in its part's file.
Journey board-one-record (`test/dashboard/board-one-record.test.js`)
Journey board-cards (`test/dashboard/board-cards.test.js`)
Journey board-columns (`test/dashboard/board-columns.test.js`)
Journey board-quick-look (`test/dashboard/board-quick-look.test.js`)
Journey board-sections (`test/dashboard/board-sections.test.js`)
Journey board-resize (`test/dashboard/board-resize.test.js`)
Journey board-story-line (`test/dashboard/board-story-line.test.js`)
Journey board-agents-line (`test/dashboard/board-agents-line.test.js`)
Journey board-checks-line (`test/dashboard/board-checks-line.test.js`)
Rule batch-planned (`test/story/batch-planned.test.js`): `--planned` is a step and no detour, also for a story already inside and for sub-stories; without it a detour

Not tested by code: sizes, colours, the head's quiet words. Pictures of the built board beside the targets show them.

## Critique
22-12, all taken: critic, 8 and 5 findings; fresh critic as builder at c865e9be, 10 findings.

Critic: spec-reviewer at dc4da51de4eae204e195dabe78e22dcc54ad7c88, 8 findings
- 1 taken: the store's own stage, with parts, hold, reopened and draft → board-cards.md, "Stage"
- 2 taken: what is kept, what is not, git outside the redraw, a measured limit → board-cards.md, "Cost"
- 3 taken: `merging`, "Passed, merge is queued" → board-cards.md, record and "States"; board-stages-rest.md, head; board-look.md, Now
- 4 taken: a PC check only while it runs or at the branch head → board-cards.md, "Data"
- 5 taken: places without a plan, "All started" only with an empty To do → board-cards.md, "Place"; board-look.md
- 6 taken: a record for every row sent; Done and Detours keep title and PR → board-cards.md, record; board-lists.md, "Contract"
- 7 taken: part 1 adds, part 7 switches and removes → "Parts", "Contract"
- 8 taken: two more old tests, the "Reads" cells → "Touches"; board-cards-values.md
Owner: recommended answers, unattended 23-12, values aeef349b, main 0f8016d51

## Status
- 23-12: the columns, card and Quick look accepted ("ok for screens"); text brought in line and cut by concern; pictures `board-columns-1` to `-4` replaced. Critic taken; one PR; Needs you stays with the Plan open. Next: the owner's yes, tests.
- 22-12: critic (two passes) and draft read taken, the Board leftovers grouped in.
- 22-12, evening: the whole board drawn again with the owner in twelve drawings, read by two fresh critics (12 and 8 findings, all taken), accepted: "yes, build it". Resizable panels and the font are new. Next: a fresh critic on this text, the tests. Build after #973 and #1181.
