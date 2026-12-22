<!-- template: spec v4 -->
# Board sections: own height, one story line, only what helps (#965)

Feature: each section of the board is as tall as what it holds, every story line opens its story, and a section shows only what the owner acts on.
Targets: to draw (ux-reviewer), then the owner confirms.
Goal: the owner, 22-12: "ask yourself what is the utility vs how to display it best".
Who: the owner, all day. Notifications, settings: none.
Way: long (it replaces sections of a page).

**Build items:** 1 own height · 2 one story line · 3 reports without specs · 4 agents · 5 checks · 6 detours

Owner answers (22-12):
| Question | Answer |
|---|---|
| Understood, and spec now | yes |
| The four boxes under the plan | 5 lines, scroll beyond, lazy loading |
| An agent's line | story, role, time, stuck |
| Checks | running and red only, GitHub included |

## Problem
| Today | Effect | Where |
|---|---|---|
| Plan and Tracks share a fixed 312px, each scrolls inside | rows cut, empty space beside a full list | `board/plan/plan.css` |
| A story is drawn by about nine components; in some only the number links, in some nothing | the owner clicks a title and nothing happens | `StoryRow`, `PlanSteps`, `PlanTracks`, `PlanTiles`, `PlanNow`, `Strips`, `ChecksStrip`, `Docs` |
| "All reports" lists every spec, dated by the last pull | hand-offs and night reports drown | `scripts/dashboard/reports.js` |
| The Agents list keeps an agent up to 12 h, with no sign that it is stuck | an ended agent looks at work | `scripts/dashboard/running.js` |
| Checks knows only this PC's checks | CI is the gate, so the strip says "No check is running" while GitHub runs | `board/checks/ChecksStrip.jsx` |
| Every story added to an open batch counts as a detour, planned ones too | 49 detours, few real | `scripts/dashboard/status-band.js` |

## Use cases
- Reads the whole plan and all tracks by scrolling the page only → Spec value 1
- Opens a story from any line that names it → Spec value 2
- Finds the last hand-off or night report at once → Spec value 3
- Sees who works on what, and who is stuck → Spec value 4
- Sees what is being checked and what is red, on GitHub or this PC → Spec value 5
- Sees only unplanned work as a detour → Spec value 6

## User journeys
First and daily:
- 1. Open the Plan with 9 steps left and 7 tracks 2. every row shows, no inner scroll 3. open a track: the section grows, the page scrolls. → test: board-sections
- 1. Click a story's title anywhere 2. its window opens 3. close it: the page is where it was. → test: board-story-line
- 1. Done holds 79 2. five lines show 3. scroll inside the box: the next 20 are read. → test: board-sections
- 1. A PR's check runs on GitHub 2. Checks shows the story and "4 of 7 parts passed" 3. it turns red: the line goes on top with the failed part. → test: board-checks-line
Failure and recovery:
- 1. The next lines of a box cannot load 2. the box says so and offers "Try again", the lines shown stay. → test: board-sections
- 1. GitHub cannot be read 2. Checks says "GitHub: not read" and shows this PC's checks. → test: board-checks-line
- 1. An agent's process died 2. its line turns amber after the quiet time, and is gone when the list drops it. → test: board-agents-line
Another person or machine:
- 1. A project without GitHub 2. Checks shows this PC's checks, no GitHub words. → test: board-checks-line
- 1. An agent without a story 2. its line says its job and is no link. → test: board-agents-line
Leaving and off:
- 1. No batch 2. Detours and Done are left out, Needs you and Drift share the width. → test: board-sections
- 1. Keyboard only 2. Tab reaches a line once, then its buttons; Enter opens the story. → test: board-story-line

## Spec values
1. **Own height** (natural height: a box as tall as its content).
   - Goal, Steps, Latest, Tracks and Now have no fixed height and no scroll inside. The two columns start at the same top; the shorter one ends earlier.
   - Done steps stay folded in one "n earlier steps" row. An open track shows 12 stories, then "Show n more", as today.
   - The four boxes (Needs you, Drift, Detours, Done) are equal: at most five rows, then they scroll inside. A box with fewer rows takes the height of the tallest box in its row.
   - Lazy loading: Detours and Done get 12 rows with the plan, the next 20 when the box is scrolled near its end: `GET /api/plan?tile=detours|done&from=<n>` gives `{ rows, total }`. Needs you and Drift are in the state already and draw 20 at a time.
   - "and n more" goes; the count is in the head.
   - Replaces value 4's fixed heights (312, 176, 258px) and value 2's Now scroll in `plan-panel.md`.
2. **One story line.** One component, `shared/StoryLine.jsx`, draws every line that names a story.

   | Part | Rule |
   |---|---|
   | Lead | optional: a stage sign, a dot, a tick |
   | Title | short title, one line, an ellipsis, full in `title`; the only link: `/story/<id>` |
   | Click area | the title's link covers the whole line; buttons and the PR link lie above it and keep their own action |
   | Facts | muted: `#id`, then the section's own facts, parted by " · " |
   | End | optional: state, time or one button |
   | Hover, focus | the line is shaded; a focus ring around the line |

   - Used by: Now, Steps, Tracks, the four boxes, Agents, Checks, the reports' story, the Plan row's "Next". Columns' cards, the hold list, the search and Done below the columns already link whole and stay as they are.
   - "Open story" buttons go. The copy button of a number stays.
   - Needs you: the line opens the story; its button keeps the answer word. A row about Codex or a check without a story opens what it opens today.
   - A line without a story (a typed step, a red check on a branch) looks the same and is no link.
3. **Reports: hand-offs and night reports only.**
   - The Plan's list, "Show all" and their filters show Hand-off, Night report and Review. Specs and pictures are left out of the answer without `track` (`/api/reports`).
   - A spec is read in its story's window (already there). A track's "Notes and specs" stays.
   - Name: "Reports" (today "All reports"). Five rows, then "Show all n".
4. **Agents at work.** One story line an agent: title, role, "12 min, usually 25 min".
   - Stuck: no sign of life for the profile's `quietMinutes` (default 10; 0: never): amber, "quiet for 14 min". Same source as `trickster agents`.
   - An ended agent leaves at once. Order: stuck first, then the longest running.
   - The closed row says "3 at work", in amber "1 quiet" when there is one.
   - A running Codex job is a line too, role "Codex".
   - No model, no step list, no last action (owner's answer; replaces value 5's agent part in `dashboard-complete.md`). Collecting a Codex job stays in Needs you.
5. **Checks: running and red.** One story line a check:

   | Line | Facts | End |
   |---|---|---|
   | red, first | "GitHub" or "this PC", the first failed part, "+n" for more | "2 h ago" |
   | running | "GitHub" or "this PC", "4 of 7 parts passed" | "3 min, usually 18" |

   - A red one stays until a newer check of the same branch starts or passes, or its story is done.
   - GitHub: the open PRs' checks the server already reads each minute (`scripts/dashboard/prs.js`), plus their counts, first failed part, start and address; no new `gh` call. Only required checks count.
   - A click opens the story; "Log" opens the check (this PC: the Checks page; GitHub: the check's page). Stop stays on a check of this PC and asks first.
   - Nothing runs and nothing is red: one quiet row, "All green, last one 12 min ago".
   - Part tiles, the live log and "Before this one" leave the board; the Checks page has them.
6. **Detours: unplanned work only.** `trickster story batch add <id> "<why>" --planned` marks the join as planned (`planned: true` in `batch.changes`); it is a step and no detour. Without the flag: a detour, as today. `orchestrate/plan.md` says to use it when the next plan is added to an open batch.
7. Every text is a JSX text node; no project's own words; each file under 260 lines.

## Reuse
`StoryRow.jsx` (its two lines become `StoryLine`), `Head`, `Dot`, `Glyph`, `Copy`, `Strip`, the scroll draw of `Columns.jsx`, `useDocs`, `createPrs`, `quiet` of `scripts/story/agents-cli.js`.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Own height, the story line, the boxes' lazy loading | 1, 2 |
| B | Agents and Checks on the story line | 4, 5 |
| C | Reports without specs, planned joins | 3, 6 |

## Touches
| What | Files |
|---|---|
| Shared | new `dashboard-src/shared/StoryLine.jsx`, `dashboard-src/shared/parts.css`; `dashboard-src/board/plan/StoryRow.jsx` goes (its `PrLink` moves) |
| Plan | `dashboard-src/board/plan/PlanStrip.jsx`, `PlanNow.jsx`, `PlanSteps.jsx`, `PlanTracks.jsx`, `PlanTiles.jsx`, `Docs.jsx`, `plan.css` |
| Agents, Checks | `dashboard-src/board/agents/Strips.jsx`, `dashboard-src/board/checks/ChecksStrip.jsx`, their css, `dashboard-src/board/Board.jsx` |
| Server | `scripts/dashboard/status-band.js`, `scripts/dashboard/routes.js`, `scripts/dashboard/documents.js`, `scripts/dashboard/running.js`, `scripts/dashboard/rows.js`, `scripts/dashboard/prs.js` |
| Batch | `scripts/story/batch.js`, `skills/orchestrate/plan.md` |
| Built | `scripts/dashboard/assets/app.js`, `scripts/dashboard/assets/app.css` |
| Notes | `docs/specs/plan-panel.md` (values 2 and 4), `docs/specs/dashboard-complete.md` (values 5 and 6), `docs/rules/dashboard-look.md`, new `docs/changes/965-board-sections.md` |
| New tests | `test/dashboard/board-sections.test.js`, `board-story-line.test.js`, `board-agents-line.test.js`, `board-checks-line.test.js`, `test/story/batch-planned.test.js` |
| Old tests that change | plan-panel-columns, plan-panel-tiles, plan-panel-now, new-plan-full, new-plan-docs, new-board-view |

## Alternatives and non-goals
| Rejected | Why |
|---|---|
| Boxes with "Show all" in place | owner: scroll beyond five |
| The whole row as `<a>` | a PR link or a button inside a link is invalid and breaks the keyboard |
| Specs behind a filter | they are found in their story |
- Out: the Checks page's look (#1018), Group by (#968), column width and 20 cards (`board-stages-rest.md`), narrow widths.
- Joins here: #1019, and the Agents and Checks parts of #989.

## Threat model
- A PR's check name and address come from GitHub: names are text; an address is a link only when it starts with `https://github.com/`.
- `tile` and `from` are checked like `track` and `from` today: anything else is 400.
- No new write.

## Design probe
Uncovered: a plan of 60 open steps (a long page, folded parts help); a project with 30 tracks.
General form: a section is as tall as its content; a list that can grow without end shows five rows and reads the rest on scroll; a story is always the same line.
Wins: the owner reads one long clear page and learns one line.
Cost: a longer page; two more reads on scroll.
Changeability: rows shown and rows read are two constants; the line is one component.

## Rollout
- After #1175 (it changes `board/done/`, `board/tools/`, `plan.css`, `parts.css`, `Board.jsx` and `/api/state`).
- No setting, no migration. A batch from before keeps its old joins as detours until it is closed.

## Contract
| New | Shape |
|---|---|
| `GET /api/plan?tile=detours\|done&from=<n>` | `{ rows, total }`, 20 rows |
| `agents[].quiet` in `/api/state` | minutes without a sign of life, null when unknown |
| `prChecks` in `/api/state` | `[{ pr, story, state, passed, all, failed, startedAt, url }]`, running and red only; null: not read |
| `batch.changes[].planned` | true for `batch add --planned` |

## Test plan
Journey board-sections (`test/dashboard/board-sections.test.js`):
- no fixed height and no inner scroll on Plan and Tracks in the built css; a box shows five rows; the next 20 are asked once on scroll; the failure line; a bad `tile` or `from` is 400
Journey board-story-line (`test/dashboard/board-story-line.test.js`):
- every listed section draws `StoryLine`; one link a line to `/story/<id>`; the PR link and buttons keep their own action; no link without a story; markup in a title stays text
Journey board-agents-line (`test/dashboard/board-agents-line.test.js`):
- quiet turns amber at `quietMinutes`, 0 never; stuck first; an ended agent is gone; a Codex job is a line
Journey board-checks-line (`test/dashboard/board-checks-line.test.js`):
- red first and until replaced; GitHub counts from the rollup, only required checks; no GitHub, unread GitHub; a foreign address is no link
- Rule batch-planned: `--planned` is a step and no detour; without it, a detour

## Critique

## Status
- 22-12: drafted. Next: the critic, the drawing, the owner's look.
