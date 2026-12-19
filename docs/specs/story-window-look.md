<!-- template: spec v4 -->
# Story window look (#1020)

Goal: the story window reads like the Plan panel redo (#1015, target `docs/specs/pictures/dash-35.png`): one section-header shape, the
story's place in the spec-to-merge pipeline pinned on top, its documents and history one tab away, and long bodies that scroll inside
their own box instead of pushing everything down. Dashboard track. The change replaces a section (Life of the story) and adds tabs: the
long UX way; the target comes from the `trickster:ux-reviewer` (rule `ux-references`) before any test or build.
Not included: what the window writes (`docs/specs/new-dashboard-story-window.md` stays), the Board's Plan Now strip itself (#1015's build).

## Problem
Before pictures: `docs/pictures/1020/before-1020-1440.png` (To do), `before-1015-1440.png` (Done), `before-1072-1440.png` (7 life
points), this repo's dashboard, 19-12, 1440 x 900.
- One long scroll: details, Life, the read-only line, Now, prompt, Done when, Steps, Notes, Agent runs and History stack in one column;
  on a story with a long details text the Now box and the answer sit below the fold.
- Two timelines say the same: "Life of the story" (points with times) and the Now box (stage, next, you) both describe where the story
  is, in two shapes, neither the pipeline the Plan panel target uses.
- Section headers are plain 13 px lines (`h3` plus a muted count); the target's shape (icon, bold title, count pill, ghost action) is
  nowhere.
- A story with 7 life points overflows sideways: the window body shows a horizontal scroll bar (`before-1072`).
- What the story has (its spec, branch, PR, job card, facts) is not shown; the owner runs `trickster story show` for it.
- The read-only line ("This browser can only look…") sits between Life and Now, far from the controls it explains.

## Use cases
- The owner opens a story and sees at once which step it is at and who has it → Spec value 1
- The owner reads a story with a 40-line details text and still sees Now and the answer without scrolling → Spec value 3
- The owner looks for the story's spec or PR → Spec value 4
- The owner checks when the tests were written and who approved → Spec value 5
- Reading the spec's text inside the window → Not included

## User journeys
First and daily:
- open a Building story: head, pipeline (Spec and Tests green, Build blue, the rest grey), the Now line under it, tab Story open. → test: story-window-look
- switch to Documents: spec path, branch, PR link and the job card command; History: log and facts in one time line. → test: story-window-look
Failure and recovery:
- a story with no facts: pipeline all grey but the current stage, Documents says "No spec yet"; a sent-back story marks Review red. → test: story-window-look
- read-only browser (no key): the line moves to the footer beside the off controls, one `[data-why]`. → test: story-window-look
Another person or machine:
- a project with its own stages (`columns` config) maps unknown stages to the nearest pipeline step, never an error. → test: story-window-look
Leaving and off:
- Esc closes from any tab; reopening the story opens tab Story (the tab is not remembered). → test: story-window-look

## Spec values
1. Pipeline, pinned under the head: six steps Spec, Tests, Build, Review, Ship, Merge, each a short bar and its word, drawn like the
   Plan target's Now row. A step is `done` (green) when its fact exists: `spec-agreed`, `tests-written`, `built`, `approved`, `pr`,
   `merged` (the times `lifeOf` already reads, plus `approved`); the first not-done step is `now` (blue when an agent or Codex job
   runs, amber when the story needs the owner, else grey outlined); the rest `next` (grey). A sent-back story (CHANGES after the last
   `approved`) marks Review red. A Done story without facts shows all green. Each step's `title` holds its word and time (or "not yet").
2. Under the pipeline, one Now line: what happens now, who has it (agent, Codex, you) and the time, from today's `NOW` table in
   `Stage.jsx`. The "Life of the story" section goes (owner question 1); its times live on the pipeline steps and in History.
3. Head, pipeline and tab row stay pinned; only the tab body scrolls. Inside a tab, the details text shows at most 8 lines and scrolls
   inside its box; History scrolls inside a box of at most 60% of the window height. The window never scrolls sideways.
4. Tabs (shared `Tabs`): Story (the answer, Now box, prompt, Codex, pictures, Done when, Steps, Notes), Documents, Runs, History.
   Documents lists the spec path (`spec` of the story's latest `critiqued` or `spec-agreed` fact; only a `docs/specs/*.md` path, else
   none), the branch, the PR (a link to the PR address the Board uses) and, with a job card, the command `trickster story card brief <id>`
   (shared `Copy`). Nothing there: "No spec yet". Tab counts are pills (`Label`).
5. History: the log entries and the story's facts in one time line, newest first; a fact row is its kind word, who and when (no fact
   data beyond a short commit). New data on `/api/state/story/<id>`: `docs` `{ spec, branch, pr, card }` and `facts` `[{ kind, by, at }]`.
6. One section-header shape (shared, new `Head`): icon, bold title, count pill (`Label`), optional ghost action on the right; used by
   every section of the window. The Plan redo (#1015) reuses it (owner question 2).
7. The read-only line moves to the footer, beside the off Add and Move controls. Every text is a JSX text node (escaped); no new
   `dangerouslySetInnerHTML`; no first-project words; each file under 260 lines.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Pipeline and Now line | 4 |
| B | Section-header shape | 3 |
| C | Pinned tabs and inside scroll | 4 |
| D | Story data: documents and facts | 3 |

Build items. A: `pipelineOf(life, stage, needs, running)` in new `shared/pipeline.js`; new `shared/Pipeline.jsx`; the Now line in
`Stage.jsx` (Life removed from `Contents.jsx`); CSS. B: new `shared/Head.jsx`; every `h3` in `story/` through it; CSS. C: `Story.jsx`
pinned block and `Tabs`; the Documents and History tab bodies; details and History inside scroll; the read-only line in `Actions.jsx`'s
footer. D: `approved` in `story-life.js` `FACTS`; `docs` and `facts` in `scripts/dashboard/story-data.js` (spec path checked); docs and
the CHANGELOG line.

## Touches
**Files:** `dashboard-src/story/Story.jsx`, `Stage.jsx`, `Contents.jsx`, `Runs.jsx`, `Actions.jsx`, `story.css`; `dashboard-src/shared/`
new `Pipeline.jsx`, `pipeline.js`, `Head.jsx`, reused `Tabs`, `Label`, `Dot`, `Fold`, `Copy`, `Window`; `scripts/dashboard/story-data.js`,
`story-life.js`; the built `scripts/dashboard/assets/app.js` (`npm run build` in `dashboard-src/`, never edited by hand).
**Old tests:** `test/journeys/new-story-window.test.js`, `new-story-window-codex.test.js`, `new-story-window-review.test.js`,
`test/dashboard/new-story-data.test.js` (hooks `[data-life]`, `[data-life-point]` go with value 2; `[data-win-now]`, `[data-win-notes]`,
`[data-win-history]`, `[data-runs]`, `[data-done-when]` kept). **Overlap:** #1017 changes `titleOf` (word cut), which the window head uses.
**Lanes:** dashboard, unit; normal route.

## Alternatives and non-goals
Keep Life and add the pipeline: two timelines again. Tabs for every section (Steps, Notes…): the Story tab would be empty of what the
owner acts on. Render the spec's text in the window: a new file-reading route (owner question 3). A remembered tab per story: no ask.
Non-goals: new stages, the window's width (560 px), what any control writes, the Board's own Now strip.

## Design probe
Uncovered: a project whose workflow skips a step (no tests-first): that step stays grey before a green one; value 1 keeps the first
not-done step as `now` even when later ones are green.
General form: one `pipelineOf` from facts and stage; a step is one row (word, fact kind).
Wins: where the story is in one glance; the spec and PR without a terminal; no sideways scroll.
Cost: three shared parts, two data fields, CSS; old Life tests rewritten.
Changeability: the step list is one array; the Plan Now strip and the Board card can reuse `Pipeline`.

## Rollout
One PR, parts D, A, B, C in order. No config or state format change; no migration (`approved` facts exist already).

## Contract
Hooks kept: as in Touches. New: `[data-pipeline]`, `[data-step="<name>"][data-state="done|now|next|red"]`, `[data-now-line]`,
`[data-tab="story|docs|runs|history"]`, `[data-doc="spec|branch|pr|card"]`, `[data-fact="<kind>"]`, `[data-head]`. Data fields `docs`, `facts`.

## Test plan
Journey story-window-look (`test/journeys/story-window-look.test.js`), the `new-story-window` helper (a real server, the built page, temp
folders with spaces and non-ASCII letters): a Building story with `spec-agreed` and `tests-written` facts draws Spec and Tests done, Build
now (blue with a running agent, amber with a needs answer); a CHANGES verdict after `approved` marks Review red; a Done story with no facts
is all green; the head, pipeline and tabs stay in place while a 40-line details text scrolls inside; a 7-fact story has no sideways
scroll (`scrollWidth <= clientWidth`); Documents shows spec, branch, PR and the card command, and "No spec yet" without them; a fact with
spec `../../etc/x.md` shows no spec; History mixes log and facts newest first; read-only: one `[data-why]` in the footer; a story
title and a fact `by` with `<b>` show as text; Esc closes from the History tab.
Rules (`test/unit/story-pipeline-rules.test.js`): `pipelineOf` for no facts, each fact alone, a gap (tests before agreed), sent back,
done, a running agent, a needs answer and an unknown stage. Data (`test/dashboard/new-story-data.test.js`, added): `docs` and `facts`
fields, the spec path check.

## Critique
(the critic's findings go here, each taken, declined with its reason, or an owner question)

## Status
19-12: draft, before pictures taken. Rule `ux-references` has no section for a detail panel or window (List, Dashboard page, Settings
panel, Line): skill `ux-research` first, then the ux-reviewer's target. Next: critic, target, owner Q&A.
