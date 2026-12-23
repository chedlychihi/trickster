<!-- template: spec v4 -->
# The new dashboard, complete

Replaced in part (#965): the new board replaced values 5 and 6; see `docs/specs/board-sections.md`.

Feature: close the gap between the merged new dashboard (0.1.4-dev.309) and its confirmed targets (`docs/specs/pictures/dash-1..29.png`, plan `docs/specs/new-dashboard.md`), found by the all-targets compare of 15-12 (marked pictures in the story). The owner expected a complete dashboard after the finish (#943) and found missing sections and missing design. One round, built in seven parts, each its own PR merged in order.
Targets: docs/specs/pictures/dash-30.png@89e4ade, -31.png@ad6ba55, -32.png@7fa9d54, -33.png@9ffcdbc, -34.png@a612b4e (owner confirmed)
Today: the Plan panel shows only the 8 track bars; the Agents panel has no model, steps or Codex job card; titles are long technical sentences cut with "…"; the Checks row and panel lack part icons and story names; the Plan panel links no hand-off, report or spec.

## Use cases

- The owner opens the Plan and sees the goal, its steps with state and PR, when it started and what is next, with the tracks and their stories beside it → Spec value 2
- The owner reads a night report, a hand-off, a spec or a reviewer report from the Plan, per goal and per track, without opening a folder → Spec value 3
- Every title on every screen is a short human title, never a cut technical sentence → Spec value 1
- The owner sees which agent works on what (model, steps with times) and collects a finished Codex job from the Agents panel → Spec value 5
- The Checks row and page show a part's state by icon, name the run by its story, and say "not run" for a part that did not run → Spec value 6

## User journeys

First and daily:
- 1. the owner opens the Board 2. the Plan row says "<n> of <m> done, started <date>" and "Next: <story>" 3. they open it: goal and steps left, tracks with stories right → test: new-plan-full
- 1. in the open Plan they click the goal's night report 2. a window shows its text, read-only 3. closing it returns to the Plan → test: new-plan-docs
- 1. an agent builds a story 2. the Agents panel shows its model and steps with times 3. a Codex job finished: the card shows its files 4. the owner presses Collect (key present) → test: new-agents-full
Failure and recovery:
- 1. a story has no short title 2. its screen shows the title cut at a word, never the technical sentence 3. after the fill the short title shows → test: new-titles
- 1. a document in the list was deleted or is not under the fixed folders 2. the row is left out or says "not found", nothing else breaks → test: new-plan-docs-guards
- 1. Collect is pressed without the key, or by a cross-site page 2. nothing happens, the page says why → test: new-agents-guards
Another person or machine:
- 1. a browser without the key (look only) 2. every read shows (plan, documents, agents); Collect and Hide are greyed with the "can only look" line → test: new-agents-guards
- 1. the Board opens on a big project 2. needs, cards and the Plan row show first; the Plan body, documents and Agents load when opened, each with its own skeleton 3. one section's read fails and says so alone → test: new-plan-lazy
Leaving and off:
- 1. no goal is set, or no documents exist 2. the Plan shows the tracks as today and the document list says "No reports yet" → test: new-plan-full

## Spec values

Owner decisions (15-12, not asked again): (1) one round for everything the gap report found; (2) the Plan links every document kind: hand-offs, night and session reports, specs, also reviewer reports and pictures; (3) shown per goal and per track plus one list by date; (4) #844 (the generated owner report) joins the Plan panel; (5) Group by stays as built, a labelled heading per bigger story (#968, not part of this round); (6) no Stop button at all (agents are Claude Code subagents, not processes); (7) a story without a short title shows its title cut at a word, as the code does today; (8) documents are read with no key, the folders hold nothing private; (9) wording of the Plan: plain chips, short headings, counts that say "done", states Done / Building / Waiting, dates relative first (default taken, not picked); (10) the story number is the link, never the title, in the dashboard's own colours, never standard link blue; (11) every section loads lazily and performance is a requirement of each section.

Threat model: the reader is a local page or process without the key; a sloppy agent never forges. Classes: a path or id escape, a link swap between list and read, a huge file, markup in a document's text, a cross-site POST on Collect or Hide, a stale cached list.

1. Short titles. A title on screen is the story's `short` field (`scripts/story/short.js` exists: `shortOf`, `cutTitle`, 60 characters; `rows.js` uses it). Without one, the title cut at a word with the full title on hover (an Inbox row shows it whole on two lines: inbox-look value 1). The second line of a card is the first sentence of the details, never the title again. For the old stories (about 770 without `short`) `trickster story short --list` prints a batch of ids with titles and `trickster story short --set-file <json>` writes a batch in one store lock with one log line; one agent job fills them.
2. Plan panel in full. `planData` (`status-band.js`) returns, besides `tracks`, `goal` (`{title, text}`), `steps` (`[{text, done, pr}]`), `startedAt`, `next` (`{id, short}`) and per track `stories` (`[{id, short, stage}]`, at most 12 per track, the rest as a count with the Show link). The open panel is two columns: goal and steps left, tracks with their stories right, as `dash-4`. The row line says "<n> of <m> done started <date>" and "Next: <title>". An older band without the new fields renders as today.
3. Plan documents. No new route and no second reader: the existing `GET /api/reports/<dir>/<name>` (`reports.js` `readReport`: fixed sources, links refused, O_NOFOLLOW, inode recheck, realpath inside the folder, one size cap of 200 KB) serves every document. `reportSources` gains entries for hand-offs (`.trickster/handoffs`), session reports (`session-reports`), specs (`docs/specs`), reviewer reports and the picture folders. `plan.docs` is a listing of those sources, computed outside `planKept` and cached by the folders' mtimes (a new file shows at the next read); the server sends 20 rows at a time and "Show more" asks for the next page. Each row: a kind chip, the file's first heading (read capped at 4 KB), the date. The goal shows its latest hand-off and night report; a track shows the documents of its stories; the "Reports" list shows all by date. A document opens as escaped text in a read-only window.
4. The generated report (#844). `trickster story report [--since <time>]` prints plan status, hand-off and night hand-off built from stored data (tracks, goal steps, needs you, merged since, causes of red runs). The Plan's "Report now" link shows the same text, read-only.
5. Agents panel in full. Per agent: the model, its story, the step list (done and now, each with a time). No Stop. The Codex job card: files changed, "Collect the change", "Hide the change"; Collect and Hide are new keyed entries in `routes.js` that call the existing codex commands, and like the Look answers they need the key and `sec-fetch-site: same-origin` with an Origin (a cross-site POST is refused). A running Codex job is listed like an agent, in this panel and in the Agents band: its story, what it does, how long (#960). The idle line "<n> stories are ready to start". Without the key the buttons are greyed with the "can only look" line.
6. Checks row and panel. Part icons (check, spinner, empty circle), a ✓ mark on passed lines in the log tail, "Before this one" rows with the story name and a timeline, "usually" only when there are enough runs (else no time). On the page: a run is named by its story title (not a branch or commit), a finished run says "not run" for parts that did not run, an empty log says "No log was kept", failure lines show the test name and expected/actual where the log has them, else the line itself.
7. Board bits. A card shows its pictures as a cover strip (#959; a story with no pictures shows none); the story window shows Done when, Last check and History for a done story; the Look window shows its question, "Yes, build it / Change something" and its pictures (checked once with the key).
8. Safety limits. Every read is open (as today); every write needs the key and a same-origin request. The report text and every document are shown as escaped text, never run. No new third-party code, no new port, no write from a GET. The short-title fill runs from the CLI, not the page.
9. Wording and links (targets `dash-30` to `dash-34`). Document chips: Hand-off, Night report, Spec, Review, Pictures; a row's title is only its subject, never the chip word again. Headings: the goal sentence (a quiet "Goal"), "Steps · <n> left", "Latest", "Tracks", under an open track "Notes and specs", the bottom table "All reports". Counts say what they count ("6 of 10 done", "11 of 13 steps done"); step states are Done, Building (with "PR <n> (<short title>)") and Waiting. Dates are relative first ("today 09:40", "yesterday", "3 days ago"), "8 Dec" after a week, the exact date on hover. On the Plan the goal shows its latest hand-off and night report (2), a track at most 3 documents with "All <n> documents", the table the last 5 with "Show all <n>" (opens the full list in a window, 20 at a time, with kind filters). A story shows its short title as plain text and its number after it as the link: a small neutral chip that opens the story window, accent only on hover and focus, a visible focus ring, a copy icon on hover; the PR number is its own link. Links never use the browser's standard blue.
10. Performance and lazy loading. The Board's first paint needs only the needs list, the Plan row, the Checks and Agents rows and the first cards; the payload of `/api/state` does not grow with this round (no document list, no track stories, no goal steps beyond the row's counts). Each section loads when it opens, by its own read, with its own skeleton (`dash-34`) and its own failure line "Could not load the <section> · Try again" so one failing section never blanks the page: the Plan's body (goal, steps, track stories, `GET /api/plan`), the document lists and "All reports" (paged, 20 rows, `GET /api/reports` listing), the Agents panel body, the Checks panel body. No section scans folders or reads files on every poll: the document listing is cached by the folders' mtimes, first headings are read once per file (4 KB cap) and cached by mtime, track stories are capped at 12. Budget, tested on a fixture of 800 stories and 500 documents: the Board's state read no slower than today, each lazy read under 200 ms, no more than one request per section per open. Lists beyond 20 rows load by page, never all at once.

## Touches

Part A, titles: `scripts/story/short.js`, `cli.js` (`story short --list`, `--set-file`), `dashboard-src/shared/title.js` (new), the Card, NeedRow, Done, Inbox List, Window and Checks List components. Part B, Plan: `scripts/dashboard/status-band.js`, `state-cache.js`, `dashboard-src/board/PlanStrip` and new `Plan*` parts. Part C, documents: `scripts/dashboard/reports.js` (`reportSources`, the listing), `routes.js` (the paged read), a `DocWindow`, the Plan's document lists. Part D, the report: `scripts/story/report.js` (new), `cli.js`, the Plan's "Report now". Part E, Agents: `scripts/dashboard/agents.js`, `routes.js` (Collect, Hide), `dashboard-src/board/AgentsStrip*`, `story/Codex`. Part F, Checks: `dashboard-src/checks/*`, `board/ChecksStrip`. Part G, Board bits: `story/*`, the card cover strip (the Needs list and the empty state moved to #965, `docs/specs/board-stages-rest.md`). `trickster.config.json` lane entries for the new tests, `docs/specs/new-dashboard.md` Status, `docs/changes/965-dashboard-complete.md`.

## Alternatives and non-goals

- Rejected: separate stories, a new document route or reader, a Stop button for agents, rendering documents as markup.
- Out: Group by (#968), narrow widths, keyboard maps.

## Design probe

Uncovered: a project with no goal, no tracks or no reports; a story list where none has a short title; a document list of hundreds of files
General form: a screen shows what the stored state holds, in the owner's words, and one fixed list of folders feeds every document the owner can read; a new document kind is one entry in that list
Wins: the owner opens any report or spec from the Plan without leaving the dashboard; one title rule for every screen
Cost: one data shape (`plan.docs`) cached by folder mtimes and the short-title fill to keep current
Changeability: a new kind of document is one `reportSources` entry; a new panel part is one component

## Rollout

Ships with the dashboard in the plugin; a project gets it through `trickster update`. Each part merges alone, in the order A to G; nothing is hidden behind a switch. The short-title fill (Part A) runs once, by an agent, one batch at a time with a log line per batch.

## Contract

State format: stories gain the optional field `short` (already used by `short.js`; older stories stay valid). The plan data gains `goal`, `steps`, `startedAt`, `next` and per-track `stories`; the dashboard reads them with defaults, so an older band still renders. No `scripts/lib/migrations.js` step is needed because every field is optional.

## Test plan

Journey new-plan-full (`test/journeys/new-plan-full.test.js`): the Plan row and open panel; no goal, no documents.
Journey new-plan-docs (`test/journeys/new-plan-docs.test.js`): documents per goal, track and date (value 3), opened and closed.
Journey new-plan-docs-guards (`test/journeys/new-plan-docs-guards.test.js`): fixed sources, links, size cap, escaping, swapped or deleted file.
Journey new-plan-lazy (`test/journeys/new-plan-lazy.test.js`): one read and skeleton per section, a failing section, cache and budget (value 10).
Journey new-agents-full (`test/journeys/new-agents-full.test.js`): model, steps, the Codex job listed like an agent and its card, the idle line (value 5).
Journey new-agents-guards (`test/journeys/new-agents-guards.test.js`): Collect and Hide without the key or cross-site; greyed when look-only.
Journey new-titles (`test/journeys/new-titles.test.js`): short titles, the word cut, the second line, the list and set-file round trip.
Journey new-checks-rows (`test/journeys/new-checks-rows.test.js`): value 6.
Journey new-board-bits (`test/journeys/new-board-bits.test.js`): value 7.
Rules: the plan data carries goal, steps, started, next and at most 12 stories per track; the report command prints plan status, hand-off and night hand-off (`test/story-report.test.js`).
Pictures: the Plan panel with reports (new, drawn in the Q&A, one target); `dash-4`, `dash-5`, `dash-14`, `dash-20` re-compared after each part. All tests use literal timeouts and temp folders with spaces and non-ASCII letters.

## Compare list

- Pictures 30-34: take the target (the owner, 15-12); texts and numbers in them are samples
- Part A (short titles) adds no layout: every title follows Spec value 1 on the screens of `dash-1..29`

## Status

Part C implemented on 16-12 (#980; tests first: 32adc635): the open Plan shows the goal's latest hand-off and night report, each track's "Notes and specs" (3, then all) and the "All reports" table (last 5, "Show all" with kind filters, 20 at a time). A document opens as escaped text in a read-only window. New read `GET /api/reports` (`scripts/dashboard/documents.js`); the text opens through the existing reader (`?text` returns it as written).
Differences from the Spec values, which are not edited: owner decisions 16-12, a story with target or after screenshots gets one "Pictures" row that opens the images (value 3 said picture folders), and a spec belongs to the story that names it, else "Whole goal". Value 3: a review is a hand-off file of a `-reviewer` role; the listing keeps only each file's heading by its time and size and re-reads the folders at each section open, not by folder time (an edited file keeps its true date); root `plan-*.md` files are not listed (no chip for them). Value 10: the Latest pair comes in the same read as the table.

Part B implemented on 16-12 (#974; tests first: efb5e980): the Plan row names its step counts, relative start date and next story. Opening it reads `GET /api/plan` once, with its own skeleton and retry line, and shows the goal and folded steps beside tracks with their stories. Steps show Done / Building / Waiting and separate story and PR links. Track reads and pages contain at most 12 stories; Show adds the next page under the stories already shown. An open panel reads again, without a skeleton, when its row changes. The state payload adds only `startedAt` and `next`. Empty plans and older row data keep their fallback. Covered by `test/journeys/new-plan-full.test.js`, `test/journeys/new-plan-lazy.test.js`, the updated `test/journeys/new-board-view.test.js` and `test/dashboard/new-data-fields.test.js`. The open panel and an opened track were pictured in a real browser with sample data against `dash-4`, `dash-30` and `dash-34`; documents, reports and "Report now" come with parts C and D.

Part A implemented on 16-12: one short-title rule on every dashboard screen, full titles on hover, no repeated title in card details, and the atomic `story short --list` / `--set-file` batch commands. Covered by `test/journeys/new-titles.test.js`, `test/story-short-batch.test.js` and the updated `test/journeys/new-story-window.test.js`. The old-story fill remains a separate job; Parts C–G remain open. Drafted 15-12 from the gap report and the owner's answers; the critic's 8 findings taken (see Critique).
Open: the Group by defaults live in #968. The owner's already-filed dashboard stories #960 (a running Codex job listed like an agent, folded into Part E, value 5 and the Agents band) and #959 (pictures as a cover strip on cards, folded into Part G, value 7) join this round (owner 15-12: "it was already filed"). #844 (the generated report) stays as Part D.

## Critique

Critic's 8 findings, with the owner's answers:
- Stop has no pid to check (agents are subagents): owner answer, no Stop at all (decision 6); Collect and Hide stay.
- `/api/doc` duplicates `/api/reports`: taken, value 3 reuses `readReport` and `reportSources`, one cap of 200 KB, no new route.
- `short.js` already exists and the fallback rule conflicts: owner answer, the title cut at a word (decision 7); `story short --list` and `--set-file` are the additions.
- Parts B and D are too big: taken, seven parts (the report command, Checks and Board bits split; Group by moved out).
- The contract names the wrong data shape: taken, exact field names in value 2, `docs` computed outside the cached plan with a folder-mtime signature, 12 stories per track, first-heading read capped at 4 KB.
- The Stop and write routes are not covered by the same-origin guard: taken, Collect and Hide require `sec-fetch-site: same-origin` with an Origin, keyed entries in `routes.js`, a cross-site test.
- No threat model and values without tests: taken, the Threat model line and a test per value.
- The document list exposes text to any local read: owner answer, fine, the folders hold nothing private (decision 8); the list is cached and paged.
Owner: agreed 15-12, values c28bb110, main 28fa6acce
