<!-- template: spec -->
# New board: the files of each part (#965)

Belongs to `docs/specs/board-sections.md`, which holds the agreement, the parts and the files outside the dashboard.

## Spec values

Only the files named here are claimed, no folder.

Touches:
  | Part | Files |
  |---|---|
  | 1, font, tokens | `scripts/dashboard/server.js` (full: its asset table moves), new `scripts/dashboard/assets.js`, `scripts/dashboard/new/page.js` (list, shield, flag and pause signs), `scripts/dashboard/tokens.js`, `scripts/dashboard/assets/inter-latin-wght-normal.woff2`, `scripts/dashboard/assets/inter-OFL.txt` |
  | 1, shared | new `dashboard-src/shared/StoryLine.jsx`; `dashboard-src/shared/parts.css`, `dashboard-src/shared/base.css`, `dashboard-src/shared/Copy.jsx`, `dashboard-src/shared/words.js`; `dashboard-src/shared/Strip.jsx` goes |
  | 1, board | new `dashboard-src/board/Section.jsx`, `dashboard-src/board/Group.jsx`, `dashboard-src/board/ListFoot.jsx`, `dashboard-src/board/Splitter.jsx`, `dashboard-src/board/sizes.js`, `dashboard-src/board/needs/say.js` (`sayOf`, `askOf` and `VERBS` move there from `data.js`), `dashboard-src/board/reports.css`; `dashboard-src/board/Board.jsx`, `dashboard-src/board/data.js`, `dashboard-src/board/board.css`, `dashboard-src/main.jsx` |
  | 1, headers only | `dashboard-src/board/needs/Needs.jsx`, `dashboard-src/board/checks/ChecksStrip.jsx`, `dashboard-src/board/agents/Strips.jsx`, `dashboard-src/board/plan/PlanStrip.jsx`, `dashboard-src/board/plan/Docs.jsx` (out of the Plan) |
  | 2 | `dashboard-src/board/needs/say.js` (the word "passed" goes), `scripts/dashboard/needs.js`, `scripts/dashboard/documents.js`, `dashboard-src/board/needs/NeedRow.jsx`, `dashboard-src/board/needs/needs.css`, `dashboard-src/board/needs/Needs.jsx`, `dashboard-src/board/plan/Docs.jsx`, `dashboard-src/board/reports.css` |
  | 3 | `scripts/dashboard/prs.js`, new `scripts/dashboard/board-checks.js`, `scripts/dashboard/new/state.js`, `scripts/lib/gh.js`; new `dashboard-src/shared/Lines.jsx`; `dashboard-src/board/checks/checks-strip.css`, `dashboard-src/board/checks/ChecksStrip.jsx` |
  | 4 | `scripts/dashboard/running.js`, `scripts/dashboard/rows.js` (the agents' fields), `scripts/dashboard/numbers.js`, new `scripts/dashboard/branch-heads.js`, `scripts/dashboard/state-cache.js`; `scripts/codex/jobs.js`; `dashboard-src/board/agents/agents.css`, `dashboard-src/board/agents/Strips.jsx` |
  | 5 | new `scripts/dashboard/story-view.js`; `scripts/dashboard/new/state.js`, `scripts/dashboard/state-cache.js`, `scripts/dashboard/needs.js` (its merge row), `scripts/story/history.js`; `dashboard-src/board/needs/say.js` ("passed" comes back, from `views[id].check`), `dashboard-src/board/plan/PlanNow.jsx`, `dashboard-src/board/plan/plan.js` |
  | 6 | `scripts/dashboard/status-band.js`; `dashboard-src/board/plan/plan.css`, `dashboard-src/board/plan/plan.js`, `dashboard-src/board/plan/PlanSteps.jsx` (becomes `PlanNext.jsx`), `dashboard-src/board/plan/PlanStrip.jsx`, `dashboard-src/board/plan/PlanTiles.jsx`, `dashboard-src/board/plan/PlanTracks.jsx`, `dashboard-src/board/plan/StoryRow.jsx` (goes); `dashboard-src/shared/Triage.jsx` (goes), `dashboard-src/shared/pipeline.js`, `dashboard-src/board/needs/NeedRow.jsx` (no `homeless` row) |
  | 7 | `dashboard-src/board/columns/Columns.jsx`, `dashboard-src/board/columns/groups.js` (goes), `dashboard-src/board/columns/columns.css`, `dashboard-src/board/tools/Tools.jsx`, `dashboard-src/board/tools/tools.css`, `dashboard-src/board/route.js` (no `g`), `dashboard-src/board/Board.jsx`, `dashboard-src/board/data.js`, `dashboard-src/story/Story.jsx` (reads the record), `scripts/dashboard/new/state.js`, `scripts/dashboard/placement.js`; new `dashboard-src/board/columns/StageLine.jsx`, `dashboard-src/board/columns/Ideas.jsx` |
  | 8 | `dashboard-src/board/columns/Card.jsx`, `dashboard-src/board/Board.jsx`, `dashboard-src/main.jsx`, `dashboard-src/story/Actions.jsx` (`board-stages-rest.md`, "Old controls"); new `dashboard-src/board/columns/card.css`, `dashboard-src/board/look/QuickLook.jsx`, `dashboard-src/board/look/look.css` |
  | 8, the board's own specs | `docs/specs/board-look.md`, `docs/specs/board-lists.md` |
  | 8, now wrong elsewhere | `docs/rules/dashboard-look.md`, `docs/rules/taste.md` (with its number in `.trickster-baselines/doc-sizes.json`), `docs/specs/tracks-tidy.md`, `docs/specs/board-scroll-plan.md`, `docs/specs/plan-panel.md`, `docs/specs/new-dashboard.md`, `docs/specs/dashboard-complete.md`; new `docs/changes/965-board-sections.md` |
  | every part, built | `scripts/dashboard/assets/app.js`, `scripts/dashboard/assets/app.css` |
  | each part, old tests | in test/dashboard: board-scroll-plan, board-todo-orderof, new-base, new-board-answers, new-board-view, new-step-rules, new-titles, no-inbox-page, light-board, light-weight, one-list-dashboard, plan-open-only, plan-panel-columns, plan-panel-tiles, plan-panel-now, new-plan-full, new-plan-lazy, new-plan-docs, new-story-window; `test/unit/dashboard-new-todo.test.js`, `test/unit/dashboard-new-board.test.js`; `test/story/derived-stage.test.js` (part 5); in test/helpers: new-board-sample, new-plan-sample, plan-panel-sample, plan-tiles-sample |

## Test plan

None of its own: `board-sections.md`.

## Status

- 23-12: cut out of `board-sections.md`, which was over the size limit; nothing changed in it.
