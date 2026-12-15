<!-- template: spec v4 -->
# The new dashboard, complete (#965)

Feature: close the gap between the merged new dashboard (0.1.4-dev.309) and its confirmed targets (`docs/specs/pictures/dash-1..29.png`, plan `docs/specs/new-dashboard.md`), found by the all-targets compare of 15-12 (marked pictures in the story). The owner expected a complete dashboard after the finish (#943) and found missing sections and missing design. One round, built in four parts, each its own PR merged in order.
Today: the Plan panel shows only the 8 track bars; the Agents panel has no model, steps, Stop or Codex job card; titles are long technical sentences cut with "…"; the Checks row and panel lack part icons and story names; the Plan panel links no hand-off, report or spec.

## Use cases

- The owner opens the Plan and sees the goal, its steps with state and PR, when it started and what is next, with the tracks and their stories beside it → Spec value 2
- The owner reads a night report, a hand-off, a spec or a reviewer report from the Plan, per goal and per track, without opening a folder → Spec value 3
- Every title on every screen is a short human title, never a cut technical sentence → Spec value 1
- The owner sees which agent works on what (model, steps with times), stops one, and collects a finished Codex job from the Agents panel → Spec value 5
- The Checks row and page show a part's state by icon, name the run by its story, and say "not run" for a part that did not run → Spec value 6

## User journeys

First and daily:
- 1. the owner opens the Board 2. the Plan row says "<n> of <m> done, started <date>" and "Next: <story>" 3. they open it: goal and steps left, tracks with stories right → test: new-plan-full
- 1. in the open Plan they click the goal's night report 2. a window shows its text, read-only 3. closing it returns to the Plan → test: new-plan-docs
- 1. an agent builds a story 2. the Agents panel shows its model and steps with times 3. the owner presses Stop (key present) 4. the agent stops and the row says so → test: new-agents-full
Failure and recovery:
- 1. a story has no short title 2. its screen shows the first words of its details cut at a word, never the technical sentence 3. after the one-time fill the short title shows → test: new-titles
- 1. a document in the list was deleted or is not under the fixed folders 2. the row is left out or says "not found", nothing else breaks → test: new-plan-docs-guards
- 1. Stop is pressed without the key, or for an agent this clone did not start 2. nothing stops, the page says why → test: new-agents-guards
Another person or machine:
- 1. a browser without the key (look only) 2. every read shows (plan, documents, agents); Stop, Collect and Hide are greyed with the "can only look" line → test: new-agents-guards
Leaving and off:
- 1. no goal is set, or no documents exist 2. the Plan shows the tracks as today and the document list says "No reports yet" → test: new-plan-full

## Spec values

Owner decisions (15-12, not asked again): (1) one round for everything the gap report found; (2) the Plan links every document kind: hand-offs, night and session reports, specs (also reviewer reports and pictures); (3) shown per goal and per track plus one list by date; (4) #844 (the generated owner report) joins the Plan panel; (5) Group by stays as built, with a labelled heading (#968).

1. Short titles. A title on screen is the story's `short` field (`new-dashboard.md` value 8); where a story has none, the first sentence of its details cut at a word, with the full title on hover. The second line of a card is the first sentence of the details, never the title again. About 770 stories lack `short`: one agent job writes them in batches (`trickster story short --list` prints a batch, `--set <id> "<title>"` writes one, an owner-visible log line each).
2. Plan panel in full. `scripts/dashboard/status-band.js` sends the goal title and sentence, its steps (state, PR), `startedAt`, `next` (story id and short title), and per track its stories (id, short title, stage). The open panel is two columns: goal and steps on the left, tracks with their stories (and a "Show" link to the Board filtered to the track) on the right, as `dash-4`. The row line says "<n> of <m> done started <date>" and "Next: <title>".
3. Plan documents. One list `plan.docs`, built from fixed folders only: hand-offs (`.trickster/handoffs/*.md` and `session-reports/*-handoff*.md`), reports (`session-reports/*.md`), specs (`docs/specs/<name>.md` of a story), reviewer reports (`.trickster/handoffs/<id>-*.md`), pictures (`docs/specs/pictures/*`, as links to the existing picture view). Each row: a kind chip, the file's first heading, the date. The goal shows its latest hand-off and latest night report; a track shows the documents of its stories; the "Reports" list shows all by date, 20 at a time with "Show more". A document opens in a read-only window. Safety: `GET /api/doc/<id>` takes an id from the list, never a path; the server resolves it only to a file in the fixed folders, refuses links, caps the size (256 KB), and the page escapes the text.
4. The generated report (#844). `trickster story report [--since <time>]` prints plan status, hand-off and night hand-off built from stored data (tracks, goal steps, needs you, merged since, causes of red runs). The Plan's "Report now" link shows the same text (read-only).
5. Agents panel in full. Per agent: the model (and the story), the step list (done and now, each with a time), Stop. The Codex job card: files changed, "Collect the change", "Hide the change". An idle line: "<n> stories are ready to start". Stop is `POST /api/agent/stop` with the key, only for an agent this clone started (its pid is in the agent record, checked as a live process of this clone before any signal); Collect and Hide use the existing codex commands. Without the key they are greyed with the "can only look" line.
6. Checks row and panel. Part icons (check, spinner, empty circle), a ✓ mark on passed lines in the log tail, "Before this one" rows with the story name and a timeline, "usually" only when there are enough runs (else no time). On the page: a run is named by its story title (not a branch or commit), a finished run says "not run" for parts that did not run, an empty log says "No log was kept", failure lines show the test name and expected/actual where the log has them, else the line itself.
7. Board bits. The needs list shows 5 rows with "Show less"; the empty state uses the check icon; the story window shows Done when, Last check and History for a done story; the Look window shows its question, "Yes, build it / Change something" and its pictures (checked once with the key).
8. Group by (#968) stays as built: a labelled heading per bigger story with its count and a fold, stage columns unchanged. Folding starts open and is remembered per browser; stories with no bigger story are the last group "Single stories" (defaults, to confirm).
9. Safety limits. Every read is open (same as today); every write needs the key (Stop, Collect, Hide, the fill of short titles runs from the CLI, not the page). No new third-party code, no new port, no write from a GET. The document window shows text only (no HTML from a file is run).

## Touches

Part A, titles: `scripts/story/short.js` (new), `dashboard-src/shared/title.js` (new), the Card, NeedRow, Done, Inbox List, Window and Checks List components. Part B, Plan: `scripts/dashboard/status-band.js`, `scripts/dashboard/docs.js` (new), `routes.js`, `scripts/story/report.js` (new), `dashboard-src/board/PlanStrip` and new `Plan*` parts, a `DocWindow`. Part C, Agents: `scripts/dashboard/agents.js`, `routes.js` (Stop), `dashboard-src/board/AgentsStrip*`, `story/Codex`. Part D, Checks and Board bits: `dashboard-src/checks/*`, `board/ChecksStrip`, `Needs`, empty state, `story/*`. `trickster.config.json` lane entries for the new tests, `docs/specs/new-dashboard.md` Status, `docs/changes/965-dashboard-complete.md`.

## Alternatives and non-goals

- Splitting into separate stories: rejected by the owner (decision 1).
- Serving any path under the repo for documents: rejected, a fixed folder list and ids only (value 3).
- Rendering a document's HTML or markdown as markup: not now, text only (value 9).
- A left label column for Group by: dropped by the owner; the labelled heading stays (decision 5).
- Narrow widths and keyboard maps: out of scope, as in the plan.

## Design probe

Uncovered: a project with no goal, no tracks or no reports; a story list where none has a short title; an agent that ended while Stop is pressed
General form: a screen shows what the stored state holds, in the owner's words, and one fixed list of folders feeds every document the owner can read; a new document kind is one entry in that list
Wins: the owner opens any report or spec from the Plan without leaving the dashboard; one title rule for every screen
Cost: one more read address (`/api/doc`), one data shape (`plan.docs`) and the short-title fill to keep current
Changeability: a new kind of document or a new panel part is one entry in the fixed list or one component

## Rollout

Ships with the dashboard in the plugin; a project gets it through `trickster update`. Each part merges alone, in the order A, B, C, D; nothing is hidden behind a switch. The short-title fill (Part A) runs once, by an agent, with a log line per batch.

## Contract

State format: stories gain the optional field `short` (already planned by the new dashboard; older stories stay valid). `status-band` data gains `goal`, `steps`, `startedAt`, `next` and per-track stories; the dashboard reads them with defaults, so an older band still renders. No `scripts/lib/migrations.js` step is needed because every field is optional.

## Test plan

Journey new-plan-full (`test/journeys/new-plan-full.test.js`): the Plan row and the open panel (goal sentence, steps with state and PR, started, next, tracks with their stories) against a temp project; no goal and no documents.
Journey new-plan-docs (`test/journeys/new-plan-docs.test.js`): the document list per goal, per track and by date (20 at a time), a document opened read-only and closed.
Journey new-plan-docs-guards (`test/journeys/new-plan-docs-guards.test.js`): ids only, fixed folders only, links refused, size cap, escaped text, a deleted file left out.
Journey new-agents-full (`test/journeys/new-agents-full.test.js`): model, steps with times, Stop with the key, the Codex job card (Collect, Hide), the idle line.
Journey new-agents-guards (`test/journeys/new-agents-guards.test.js`): Stop without the key, for an agent of another clone, for a dead pid; the look-only browser greys Stop, Collect and Hide.
Journey new-titles (`test/journeys/new-titles.test.js`): the short title on every screen, the fallback cut at a word, the card second line is never the title, the short-title list and set round trip.
Journey new-checks-rows (`test/journeys/new-checks-rows.test.js`): part icons, "not run", runs named by story, the empty log message, the "usually" rule.
Journey new-board-bits (`test/journeys/new-board-bits.test.js`): five need rows with Show less, the empty-state icon, the window of a done story, the Look window.
Rules: the status band carries goal, steps, started, next and track stories; `docs.js` lists only the fixed folders; the report command prints plan status, hand-off and night hand-off.
Pictures: the Plan panel with reports (new, drawn in the Q&A, one target); `dash-4`, `dash-5`, `dash-14`, `dash-20` re-compared after each part. All tests use literal timeouts and temp folders with spaces and non-ASCII letters.

## Status

Drafted 15-12 from the gap report and the owner's answers. Next: the critic, then the Q&A rounds (the Plan reports drawing, the Agents Stop rule, the order of the four parts), then `spec-ready --agreed`, then tests first for Part A.
Open: confirm the Group by defaults (value 8); the surprise story is taken as #844 (the owner may correct it).

## Critique

(empty until the critic runs)
