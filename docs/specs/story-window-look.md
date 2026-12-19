<!-- template: spec v4 -->
# Story window look (#1020)

Targets: `docs/specs/pictures/story-window-look-1.png@c59e131`, `-2.png@eacdf67`, `-3.png@523c543` (owner confirmed); 19-12 "Yes, build it", at 7465bedd: 1 a Building story waiting on the owner (tab Story), 2 the same on tab Documents, 3 a Done story

Goal: the story window reads like the Plan panel redo (#1015, target `docs/specs/pictures/dash-35.png`): one section-header shape, the
story's place in the spec-to-merge pipeline pinned on top with what waits for the owner, its documents and history one tab away, and
long bodies that scroll inside their own box instead of pushing everything down. Dashboard track. The change adds tabs and a pinned
block: the long UX way; the target came from the `trickster:ux-reviewer` (rule `ux-references`, section Detail panel).
Not included: what the window writes (`docs/specs/new-dashboard-story-window.md` stays), the Board's Plan Now strip itself (#1015's build).

## Problem
Before pictures: `docs/pictures/1020/before-1020-1440.png` (To do), `before-1015-1440.png` (Done), `before-1072-1440.png` (7 life
points), this repo's dashboard, 19-12, 1440 x 900.
- One long scroll: details, Life, the read-only line, Now, prompt, Done when, Steps, Notes, Agent runs and History stack in one column;
  on a story with a long details text the Now box and the answer sit below the fold.
- The Now box (stage, Next, You) is three rows for one sentence, and no picture shows the step order spec to merge the Plan target uses.
- Section headers are plain 13 px lines (`h3` plus a muted count); the target's shape (icon, bold title, count pill, ghost action) is
  nowhere.
- A story with 7 life points overflows sideways in the 560 px window: `.story-life` is one `flex` row (`story.css:65`), so the window
  body shows a horizontal scroll bar (`before-1072`).
- What the story has (its spec, branch, PR, job card, facts) is not shown; the owner runs `trickster story show` for it.
- The read-only line ("This browser can only look…") sits between Life and Now, far from the controls it explains.

## Threat model
The window shows a spec's text. Defends against a story record or fact naming a file outside `docs/specs/` (a hand-edited
`stories.json`, a sloppy agent's fact), and against markup in a spec reaching the page as HTML. No new reader and no new route: the
server puts only the basename of the fact's spec (`SPEC_FILE` matched, `scripts/story/spec-ready.js:17`) in `docs.spec`, and the page
reads the text through the existing `/api/reports/spec/<name>?text`, whose `readReport(root, config, "spec", name)`
(`scripts/dashboard/reports.js:53`) refuses `\`, `/`, `:`, `..` and absolute names, lists the file in the folder first, opens it with no
link followed, rechecks dev and inode and the real path inside the folder, and cuts at 200 KB with `truncated`. The root is the server's
(`mainCheckout`, `server.js:126`), the same checkout `/api/reports/spec` reads. The page shows the text as a text node.
`SPEC_FILE` alone accepts `docs/specs/..\..\x.md` and `docs/specs/a.md:b.md` (an NTFS stream); `readReport` refuses both.
Bug classes tested: `../` and `..\` in the fact, an absolute path, an NTFS stream name, a link named like a spec, a folder, a file over
200 KB (truncated), `<script>` in the text, a PR value that is not a number. Security review: Part D is risky-route (the
security-reviewer reads it beside the card-reviewer).

## Use cases
- The owner opens a story and sees at once which step it is at, who has it and since when → Spec value 1
- A story waits on the owner's answer and the owner is on another tab → Spec value 3
- The owner reads a story with a 40-line details text and still sees Now and the answer without scrolling → Spec value 4
- The owner opens a finished story and sees what changed first → Spec value 5
- The owner reads the story's spec without a terminal → Spec value 6
- The owner checks when the tests were written and who approved → Spec value 7
- Rendering the spec's markdown as formatted HTML → Not included

## User journeys
First and daily:
- open a Building story: head, the Now card (pipeline, Who has it, Time, You, Next), tab Story open, Life as today. → test: story-window-look
- Documents: spec path and its text, branch, PR link, the job card command; History: log and facts in one time line. → test: story-window-look
- open a Done story: the Now card all green with "Done", the green "What changed" card first in tab Story. → test: story-window-look
Failure and recovery:
- a story with no facts in stage Checks: Spec, Tests, Build green "not recorded", Review now; a sent-back story marks Review red. → test: story-window-look
- a spec only on a branch shows its path as text and "Not in this checkout yet"; read-only browser: one pinned `[data-why]`. → test: story-window-look
Another person or machine:
- a project with no git remote: the PR shows as `#<n>` text, no link; unknown stages give no `now` step, never an error. → test: story-window-look
Leaving and off:
- Esc closes from any tab; reopening the story opens tab Story (the tab is not remembered). → test: story-window-look

## Spec values
1. The Now card, pinned under the head (target 1): the `Head` "Now" with the stage word as its pill; one row of the six pipeline steps
   Spec, Tests, Build, Review, Ship, Merge (a bar each under its word, drawn like the Plan target's Now row), then Who has it and Time.
   The stage decides `now`: spec→Spec, tests→Tests, building→Build, checks and look→Review, merge→Merge; inbox, todo and hold have no
   `now` step; done makes every step done. Steps before `now` are done (green); facts only add their times (`spec-agreed`,
   `tests-written`, `built`, `approved`, `pr`, `merged`), shown on hover (`title`: word and time, or "not recorded"). `now` is blue when
   an agent or Codex job runs, else amber when the story needs the owner, else grey (a running agent or job wins over a needs answer);
   later steps grey. Sent back: the latest CHANGES run is later than the latest `approved` fact that is not carried or forced; Review is
   then red. This rule wins over target 1, which draws Review grey on a sent-back story.
2. Who has it is one tag: the agent's role or "Codex" (blue) while one runs, else "Waits: you" (amber) when the story needs the owner,
   "Done" (green) on a Done story, else "Nobody"; Time is since when (the running agent's or job's start, else the latest life point; a Done story the merge
   time). Under the row, two lines from today's `NOW` table (`Stage.jsx`): You (bold) and Next. The card replaces the Now box.
3. When the story needs the owner (a question, blocker, round cap, Look OK, merge or proposal: today's `NeedRow` in the window), an amber
   "Needs you" card sits pinned under the Now card on every tab (target 1): warning icon, "Needs you", the kind in muted words ("question
   from the builder"), the count on the right, then the `NeedRow` controls. At most 25% of the window high, scrolling inside past that.
   A queued answer's status line with Undo (today's `story-box` under the head) moves into this card.
4. The window is 720 px wide (from 560), full height on the right. Its head is one line: the `#id` chip, the short title (`data-win-title`,
   the full title in its `title`), stage and kind chips, and today's tag, agent and risky chips when set, then Edit and Close. Head, Now
   card, Needs you card, the read-only strip and the tab row stay pinned at the top, the Add and Move to footer at the bottom; only the
   tab body scrolls. The details text shows at most 8 lines and scrolls inside its box; History scrolls inside a
   box of at most 60% of the window height. "Life of the story" keeps today's display in tab Story below the details (points, times, the
   detail line); at 720 px its 7 points at most fit, and the window never scrolls sideways.
5. Tabs (shared `Tabs`, arrow keys): Story, Documents, Runs, History. Story has no count; the others a count pill (`Label`, 0 shown
   muted). Story opens by default; a save from Add or Edit opens tab Story, where it shows. Story holds, in order: on a Done story the
   green "What changed" card (target 3: check icon, "What changed", the count, one row per change: the resolution reason or the merged
   PR's title with a green "Merged" pill), then Details, Life, the start prompt, Codex, pictures, Done when, Steps, the "Last check" fold
   (kept as today) and Notes. Done when and Steps rows show a tick when done, an empty circle when not: no other state, no badge (the
   target's "Done" badges are dropped too). An empty tab says one line: "No runs yet",
   "No history yet", "No spec yet".
6. Documents (target 2): a `Head` "Documents" with its count, rows Spec (the path from the story's latest `critiqued` or `spec-agreed`
   fact, only when `SPEC_FILE` matches), Branch, PR as `docs.pr = { number, url | null }` built by the server (url only when the number
   matches `/^\d+$/` and the repo's GitHub remote was found, as `status-band.js`; else `#<n>` as text) and, with a job card, Job card:
   the command `trickster story card brief <id>` with "Copy command" (shared `Copy`). Below, a `Head` "Spec text" and the spec's text
   from `/api/reports/spec/<name>?text` (Threat model) in a `pre` box that scrolls inside, with "Cut at 200 KB" when `truncated`; a spec
   not in the main checkout (404) shows its path and "Not in this checkout yet".
7. History: the log entries and the story's facts in one time line, newest first. Facts: an allowlist of kinds (`tests-written`,
   `built`, `approved`, `pr`, `shipped`, `look-asked`, `look-ok`, `merged`, `closed`, `hold`, `unhold`, `critiqued`, `spec-agreed`),
   the newest 50, a fact dropped when a log entry has the same kind and minute. A fact row: kind word, who, when; no other data.
   New data on `/api/state/story/<id>`: `docs` `{ spec, branch, pr, card }` and `facts` `[{ kind, by, at }]`.
8. One section-header shape (new `Head`): icon, bold title, count pill (`Label`), optional ghost action on the right; every section and
   card of the window uses it. `Pipeline` and `Head` live in `dashboard-src/story/` until #1015 reuses them (then they move to `shared/`).
9. The read-only line stays in `Story.jsx`, in a pinned strip shown whenever the browser is off (no key) or `state.age` is set. Every
   text is a JSX text node (escaped); no new `dangerouslySetInnerHTML`; no first-project words; each file under 260 lines.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The Now card | 4 |
| B | Header shape and the cards | 4 |
| C | Pinned block, tabs, width and inside scroll | 4 |
| D | Story data: documents, facts, spec text | 4 |

Build items. A: `pipelineOf(stage, life, needs, running, runs, facts)` and `holderOf` in new `story/pipeline.js`; new
`story/Pipeline.jsx`; the Now card replacing the Now box in `Stage.jsx`; CSS. B: new `story/Head.jsx` and every `h3` in `story/` through
it; the Needs you card around `NeedRow`; the What changed card; Done when and Steps rows without badges. C: `Story.jsx` pinned block (head,
Now card, Needs you card, read-only strip) and `Tabs`; the 720 px window in `story.css`; Documents and History bodies, inside scroll and
empty lines; a save opens tab Story. D: `approved` in `story-life.js` `FACTS`; `docs` (spec basename, `pr` checked) and `facts` in
`scripts/dashboard/story-data.js`; the Documents tab reads `/api/reports/spec/<name>?text` (no new route); docs and the CHANGELOG line.

## Touches
**Files:** `dashboard-src/story/Story.jsx`, `Stage.jsx`, `Contents.jsx`, `Runs.jsx`, `Actions.jsx`, `story.css`, new `Pipeline.jsx`,
`pipeline.js`, `Head.jsx`; `dashboard-src/board/NeedRow.jsx` (inside the card, unchanged); reused `dashboard-src/shared/Tabs`, `Label`,
`Dot`, `Fold`, `Window`, `story/Copy`; `scripts/dashboard/story-data.js`, `story-life.js`, `prs.js` (`githubRepo`), `reports.js`
(`readReport` and `/api/reports/spec`, reused, unchanged), `scripts/story/spec-ready.js` (`SPEC_FILE`, reused); the built
`scripts/dashboard/assets/app.js` (`npm run build` in `dashboard-src/`, never edited by hand).
**Old tests:** hooks kept: `[data-win-now]` (now on the Now card), `[data-win-title]` (now in the head), `[data-win-notes]`,
`[data-done-when]`, `[data-life]`, `[data-life-point]`, `[data-runs]`, `[data-win-history]`. Tests that must click a tab first:
`test/journeys/new-story-window-codex.test.js` (`[data-runs]`, `[data-run=…]`: tab Runs), `test/journeys/new-story-window.test.js`
(`[data-win-history]`: tab History) and their helper `test/helpers/new-story-window.js` (a `tab(page, name)` step);
`new-story-window-review.test.js` reads `[data-win-now]` (pinned, no click). `test/dashboard/new-story-data.test.js` gets the new fields.
**Lanes:** dashboard; unit gets `test/unit/story-pipeline-rules.test.js` in its `files` list. Risky route for Part D.

## Alternatives and non-goals
Replace Life with the pipeline: the owner keeps both (19-12). Tabs for every section (Steps, Notes…): the Story tab would lose what the
owner acts on. Facts decide `now`: a project that skips a fact would show the wrong step; the stage decides. The spec's markdown as HTML:
a renderer and an injection surface, not asked. A remembered tab per story: not asked. The "Done", "Building" and "Waiting" badges on Done
when and Steps rows, and chips (a version, a story id) on Steps, as the target draws them: no data says which line is being built, so a
row is done or not done only. Kept as today, though the target does not draw them: the "Last check" fold (tab Story), the tag, agent and
risky head chips, the queued-answer status with Undo (in the Needs you card), the pinned Add and Move to footer. Non-goals: new stages, a width setting (720 px fixed, narrower screens as today), what any control writes, the Board's
own Now strip.

## Design probe
Uncovered: a story moved back a stage after later facts (sent back to Spec): steps after `now` stay grey though their facts exist; their
times stay in History and Life.
General form: one `pipelineOf` from stage and facts; a step is one row (word, stages, fact kind).
Wins: where the story is, who has it and what waits, on every tab; the spec without a terminal; no sideways scroll.
Cost: three parts in `story/`, two data fields, the spec text through the reports reader (security review), CSS; old tests click a tab.
Changeability: the step list and the stage table are one array each; #1015 moves `Pipeline` and `Head` to `shared/`.

## Rollout
One PR, parts D, A, B, C in order. No config or state format change; no migration (`approved` facts exist already).

## Contract
Hooks kept: as in Touches. New: `[data-pipeline]`, `[data-step="<name>"][data-state="done|now|next|red"]`, `[data-holder]`,
`[data-needs-card]`, `[data-what-changed]`, `[data-pinned]`, `[data-tab="story|docs|runs|history"]`, `[data-doc="spec|branch|pr|card"]`,
`[data-spec-text]`, `[data-fact="<kind>"]`, `[data-head]`, `[data-empty]`. Data fields `docs`, `facts`. No new route
(`/api/reports/spec/<name>?text` reused).

## Test plan
Journey story-window-look (`test/journeys/story-window-look.test.js`), the `new-story-window` helper (a real server, the built page, temp
folders with spaces and non-ASCII letters): the window is 720 px wide; a Building story with `spec-agreed` and `tests-written` facts:
Spec and Tests done with their times in `title`, Build now (blue and the agent's role in Who has it with a running agent; amber and
"Waits: you" with a needs answer; blue and the role when both), Time since the agent's start, You and Next lines; a Checks story with no facts: three green "not
recorded", Review now; a CHANGES run after a non-carried `approved` marks Review red, a carried approval does not count; a Done story:
all green, "Done" and the merge time, the What changed card first in tab Story with the PR's "Merged" pill; a question answered from tab
History (the pinned Needs you card), the card at most 25% of the window high with a long question; head, Now card and tabs stay in place
while a 40-line details text scrolls inside; a 7-point story shows Life as today with no sideways scroll (`scrollWidth <= clientWidth`);
Done when and Steps rows have a tick or an empty circle and no badge; the Last check fold, the risky chip and a queued answer with Undo still show; tab Story has no count, the others a pill (0 muted); Documents:
path, spec text, branch, PR link, card command; a spec only on a branch: path and "Not in this checkout yet"; no git remote: `#<n>` text;
PR values `javascript:alert(1)` and `1/../../x` never become a link; empty tabs say their line; arrow keys move between tabs; a save from
Add note opens tab Story; read-only: one pinned `[data-why]`; 200 facts give at most 50 rows, a fact matching a log entry once; a title,
a fact `by` and a spec with `<b>` and `<script>` show as text; Esc closes from tab History.
Spec text (`test/dashboard/story-spec-text.test.js`, through `/api/reports/spec/<name>?text` and `docs.spec`): the named spec's text;
facts naming `docs/specs/../x.md`, `docs/specs/..\..\x.md`, `docs/specs/a.md:b.md`, an absolute path, a link and a folder give no text
(no `docs.spec`, or a 404); a 300 KB spec comes back cut at 200 KB with `truncated`; no fact gives `spec: null`.
Rules (`test/unit/story-pipeline-rules.test.js`): `pipelineOf` for each stage of the table, unknown stage, facts out of order, sent back
with carried and forced approvals, a running agent, a needs answer; `holderOf` for an agent, Codex, a needs answer, done and nobody.

## Critique
- 1 taken: the stage decides `now` and facts only add times; the stage-to-step table and "not recorded" for fact-less earlier steps → value 1.
- 2 taken: sent back = the latest CHANGES run later than the latest non-carried, non-forced `approved` → value 1.
- 3 taken: the read-only line stays in `Story.jsx`, a pinned strip shown whenever off or `state.age` → value 9.
- 4 taken: Story tab by default; a save opens tab Story; empty tabs say one line; count 0 pills → value 5.
- 5 taken: `docs.pr = { number, url | null }` built by the server from the GitHub remote, tested without a remote and with a `javascript:` value → value 6.
- 6 taken: History facts by kind allowlist, newest 50, deduped against the log, tested with 200 facts → value 7.
- 7 taken: the old tests that must click a tab are named in Touches; the unit lane gets the new rules file.
- 8 taken: `Pipeline` and `Head` stay in `story/` until #1015 reuses them; the stale `titleOf` overlap line dropped → value 8.
Owner (19-12): Life kept below the pipeline → value 4; the Now card replaces the box → values 1-2; the answer pinned on every tab
→ value 3; Documents also shows the spec text, read-only → value 6, Threat model.
Security spec pass (19-12), all taken:
- 9 taken: no new reader or route: the window reads `/api/reports/spec/<name>?text` (`readReport`, `reports.js:53`) → Threat model, value 6.
- 10 taken: `SPEC_FILE` accepts `..\` and `a.md:b.md` (NTFS stream); `readReport` refuses both; both in the bug classes and tests.
- 11 taken: the shared 200 KB cut with `truncated`; the 300 KB test expects the cut → value 6, Test plan.
- 12 taken: the checkout read is the server's root (`mainCheckout`, `server.js:126`), as `/api/reports/spec` → Threat model.
- 13 taken: `docs.pr.url` only for a `/^\d+$/` number and a found GitHub repo; `1/../../x` gives no link → value 6, Test plan.
Target (owner confirmed 19-12, 7465bedd), taken: 720 px window → value 4; one Now card with pipeline, Who has it, Time, You and Next,
step times on hover → values 1-2; amber Needs you card capped at 25% → value 3; no count on tab Story, the green What changed card on a
Done story → value 5; Life with today's display → value 4; the header shape on every card → value 8. Declined from the drawing: the
Done, Building and Waiting badges on Done when and Steps rows and the chips on Steps (no data) → Alternatives and non-goals.
Draft read: ux-reviewer 19-12 at 6242e0ad, APPROVED with fixes, taken: a running agent or job wins the Build bar and Who has it, else
amber → values 1-2; sent back marks Review red though target 1 draws it grey → value 1; the keep-list (Last check fold, tag, agent and
risky chips, queued-answer status with Undo, pinned footer) → values 3-5, Alternatives and non-goals.
Owner: agreed 19-12, values 55a6bb1d, main 220c13354

## Status
19-12: draft, before pictures, critic (8 findings, at 354b124e), owner Q&A answers, security spec pass (5 changes), ux-references section
Detail panel and the target (owner confirmed "Yes, build it" at 7465bedd) taken; draft read approved with fixes, taken. Spec agreed; tests first: 23857106. Built 19-12; card review round 1 fixes taken.
