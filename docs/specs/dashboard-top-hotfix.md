<!-- template: spec v3 -->
# Dashboard top hotfix (#890)

Feature: Ten design fixes in the top of the Board, from the Board header down to the stage tabs.
Targets: no redrawn picture; the owner's ten answers of 11-12 on `docs/specs/pictures/dashboard-top-hotfix-before.jpg` are the target (owner answers, all final); the builder compares its after screenshot against each answer; reference: the existing Status and In flight bands (`docs/specs/dashboard-status-band.md`)
Goal: The owner found ten problems in the dashboard top (two counts that disagree, wrapping and cut chips, stale agents, a header that overflows at 1024 px, two bands that look unlike, a dashed filter button). Each is fixed; the top reads true and calm at every width.
Who: the owner, at each Board visit.
Flow: see Spec values 1-10.
Settings: none.
Notifications: none.
Not included: the stage tabs' own count (it keeps counting stories in the Checks stage); a redesign of the bands; any width above 1200 px beyond the label column.

## Problem

The screenshot `dashboard-top-hotfix-before.jpg` shows: the header bell says "3 need you" and the Status band "5 need you"; In flight chips break word by word and spill outside their box; chips are cut at the right edge with no sign; stale agents stay in flight after their story merged; at 1024 px the search is cut and "+ Idea" is off screen; Status and In flight are drawn as two different components; the In flight label wraps to two or three lines; the sidebar Checks dot says 1 while the tab says 0; "+ Filter" has a dashed border like a drop zone.

## Decision (owner answers 11-12, all final)

1. Bell and Status band read one source: the Needs-you list of the status file.
2. Each In flight chip is one line ("builder #870"); a long branch is cut with an ellipsis and shown in full on hover (`title`).
3. The In flight row's height follows its content.
4. Chips that do not fit are not cut without a sign: the first chips stay, a "+N more" chip expands the row.
5. An agent shows only between its started and stopped facts and never after its story merged; the count follows.
6. Under 1200 px the search is an icon button; the bell and "+ Idea" are always visible.
7. Status and In flight are one style: same frame, padding, label column and chevron, on one grid.
8. The label column has a fixed width as wide as Status's label needs; counts stay on one line.
9. The sidebar Checks badge counts failed check runs and says so on hover ("1 red run"); the stage tab keeps counting stories in the Checks stage.
10. "+ Filter F" has the solid style of the All / Mine / Codex group; the F hint stays.
11. (owner 12-12) Checks badge counts red runs still open: only red runs on open branches or main's latest; a fixed or merged branch drops out (today it counts every finished red run: 171).
12. (owner 12-12) The '+N more' button says 'less' while expanded and '+N more' when folded.

## Spec values

1. One source: the bell's number, its popover rows and the Status band's summary and Needs-you rows all come from `statusData(state).needs` (the story status model's needs). `needsYou()` in `board.js` stays for the Board's own filter and the Needs-you strip.
2. Chip text: the kind, the label and the step as today, on one line (`white-space:nowrap`); a label over 28 characters is cut to 27 plus an ellipsis; every chip carries its full text in `title`.
3. The In flight and Status summaries use `min-height`, never a fixed `height`.
4. Chip budget: 4 chips in the summary; the rest sit in `[data-sum-rest]` (hidden) behind `button[data-sum-more][aria-expanded]` reading "+N more"; a click toggles the rest and prevents the summary's own fold toggle. No "+N more" chip when 4 chips or fewer. The server cannot measure the width; 4 is the budget for 1024-1440 px.
5. `readState` drops an `agents-active.json` entry when its story is Done (or merged by its PR), or when an `agent-stopped` fact for that story and role is later than the entry's `since`. A stop before the entry's start does not hide it. `data-count="agents"` counts what is left.
6. A `(max-width:1199px)` block: `.search-box` is at most 40 px wide, its words and `kbd` are `display:none`, the button keeps `aria-label="Search stories"`; no rule in it hides the bell or "+ Idea". The style test's allowed media blocks grow by this one.
7. Both frames carry `data-band-box`; one frame rule and one summary rule (padding, `min-height`, chevron, font) serve both; `[data-status-box]` and the two `summary` selectors carry no padding of their own.
8. Both summaries start with `<b data-band-label>`; its rule fixes the width (90 px or more, `flex:0 0`) and `white-space:nowrap`; `[data-count]` and `.status-you` are `white-space:nowrap`.
9. The Checks badge number is the count of finished runs with a red lane in the state's checks; its `title` is `<n> red run` or `<n> red runs`; with none red and a run going, it keeps the running dot and count. The badge's dot colour stays red.
10. `.menu.add>summary` has a solid 1px `--line2` border like `.seg`; the `+ Filter <kbd>F</kbd>` markup is unchanged.
11. The badge (value 9) counts a finished red run only when its branch is main, or an open story (not Done) holds it as `link.branch`, and no later finished green run of that branch exists; a branch whose latest run is green or whose story is Done adds none. The title counts the same. A finished red run with no branch (a hand-run check) counts the same, until a later finished green run with no branch.
12. `board-chips.js` sets the button text to `less` on expand and back to `+N more` (N kept from the drawn text) on fold.
13. The one needs list (value 1) is the model's rows plus the Board's merge and look rows the model lacks (an open PR makes a merge row; a story a running train holds is dropped), one row a story: the model reads local files only, the open PRs come from the dashboard.

## Reuse

Skill `trickster:reuse-first`. Bell and Status: `statusData` (`scripts/dashboard/status-band.js`) already holds the needs; `topbar.js` `needsZone` and `parts.js` `top-needs` take them instead of calling `needsYou`. Chips: `band.js` `bandHtml` builds them; the new budget and ellipsis are one helper there. Agents: `readState` (`data.js`) and `running.js` `agentsOf` (the facts are already read in `readState`). Layout: the existing `ui.css` fold and section rules and `board.css` Status rules merge into one rule set; no new component. Filter: the existing `.seg` border. Client: one more `assets/board-*.js` handler (the page scripts are loaded by glob). Tokens: `tokens.js` and `look.css` variables; no new colour.

## Touches

**Files and callers**: `scripts/dashboard/topbar.js`, `parts.js` (`top-needs`), `shell.js` (`navCounts`, `topBar` call), `status-band.js` (label, frame), `band.js` (chips, label, frame), `data.js` (`readState` agents), `running.js` (`agentsOf` input), `assets/board.css`, `assets/ui.css`, `assets/look.css`, a new `assets/board-chips.js`.
**Old tests**: `test/dashboard-ui-styles.test.js` (rewrite: the allowed media blocks gain `(max-width:1199px)`, same checks otherwise); `test/dashboard/header-sidebar.test.js`, `test/dashboard/in-flight.test.js`, `test/dashboard/status-band.test.js` (keep; their texts stay true); `test/dashboard-part2.test.js` (keep: the Checks badge still exists and shows a pill).
**Lanes**: dashboard (`test/dashboard/**` is in the lane's files).
**Build items**: 10.
**In flight**: none known.

## Alternatives and non-goals

- Measuring the width in the browser to show "what fits": rejected, a fixed budget of 4 chips is testable and stable; upgrade when a width needs another count.
- Changing the stage tab's Checks count: rejected (Decision 9).
- Hiding stale agents only in CSS: rejected, the count would still lie.

## Design probe

Uncovered: an agent with no story shows until its stop fact or 12 h (Spec value 5); two red runs of one story count twice ("runs"); a run with no lanes is never red; under 1024 px is no target.
General form: one band component (frame, label cell, counts, chips with a budget) that any later band reuses; the badge says what it counts in its `title`, a pattern for every sidebar count.
Wins: the owner reads one number everywhere; the top does not break at laptop widths.
Cost: the Status model is read for the header on every page (it is kept 60 s by `modelOf`).
Changeability: the chip budget and the 28-character cut are two constants in `band.js`; the breakpoint is one media query.

## Rollout

Pinned copies read no new config; a dashboard older than this change draws the old top. No migration. Undo: revert the commit.

## Contract

- `top-needs` and `status` parts agree on the needs count (same source).
- New DOM: `[data-band-box]`, `[data-band-label]`, `[data-sum-rest]`, `button[data-sum-more][aria-expanded]`; `title` on every `.run-summary` chip and on the Checks badge.
- Changed: `state.agents` no longer holds an agent of a Done story or one stopped after its start; the nav Checks badge number counts red runs.
- No API, config or fact-format change.

## Test plan

Each test is lasting; each fails today for the missing behaviour.

1. Bell number, Status summary number and the model's needs count are equal; the popover lists the same stories as the Status Needs-you section (`test/dashboard/top-hotfix.test.js`).
2. A long branch chip is one short line cut with an ellipsis, full text in `title`; an agent chip has its full text in `title` (same file); `.run-summary` is `white-space:nowrap` with an ellipsis (`test/dashboard/top-hotfix-css.test.js`).
3. The summaries set `min-height`, never a fixed `height` (css file).
4. With more than 4 chips the rest sit behind "+N more"; with 4 or fewer there is none (render file); a click toggles the rest and does not fold the band (`test/dashboard/top-hotfix-client.test.js`).
5. An agent of a Done story, and one stopped after its start, are not in `state.agents`; the agents count follows; a stop before the start does not hide it (render file).
6. A `(max-width:1199px)` block makes the search an icon button and hides neither the bell nor "+ Idea" (css file); the style test is updated for the new block (`test/dashboard-ui-styles.test.js`).
7. Both frames carry `data-band-box` and one label cell; shared frame and summary rules, no own padding (render and css files).
8. The label cell has a fixed width and `nowrap`; counts are `nowrap` (css file).
9. The Checks badge counts red runs, says "N red run(s)" on hover (render file).
10. "+ Filter" has no dashed border and keeps its F hint (css and render files).
Visual-only (screenshot against the answers at 1024, 1280 and 1440 px): no text outside its box, chip rows and the label column, the icon search button, the "+N more" chip.
Test files: `test/dashboard/top-hotfix.test.js`, `test/dashboard/top-hotfix-css.test.js`, `test/dashboard/top-hotfix-client.test.js`, helper `test/helpers/served-css.js`.

## Status

Spec agreed 11-12 (owner answers, all final). Tests first: the branch's `Tests first: dashboard top hotfix (#890)` commit.

Built 11-12 on branch fix/a-890-dashboard-top: all ten fixes; the 20 tests-first tests pass; after pictures `pictures/dashboard-top-hotfix-after-1440.png` and `-1024.png`. The bell reads the status file's needs; the Status band's route icon was dropped so both label columns align.

Fix round 12-12: the one needs list keeps every kind the old pill counted (spec value 13); the Checks badge counts open red runs (value 11); the '+N more' button says 'less' while expanded (value 12). The Status box has no direct summary: `[data-status-box]` is the frame, its `<summary>` sits inside `[data-status-band]`.
