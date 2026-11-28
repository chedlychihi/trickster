<!-- template: spec -->
# Dashboard part 4: the story panel and its actions (story #75, owner side by side 25-11)

Part 4 of five in `docs/specs/dashboard.md` (story #31). Pictures (`docs/specs/pictures/dashboard-part4-<n>.png`,
the panel zoomed 1.6× in 2 to 6): 1 the panel open over the Board; 2 head, chips, stepper, Done when, Steps, then Move
log and Log; 3 the Answer box and a To-do story without Done when; 4 the Edit dialog; 5 PR + last check, hand-off
cards, pictures, note, Estimate folded; 6 a Move, then its log row, `Undo last move` and the Undo toast.
The POST routes (step, note, edit, picture; Answer and Move reused), who acts and the Undo rules:
`docs/specs/dashboard-part4-routes.md`.

Feature: the story panel as the reference draws it (head, stepper, Next line, Answer box, chips, move log with Undo,
  hand-off cards, PR and last check, pictures, note, Edit dialog), filled with the story system's values (#22: Done
  when, steps as to-dos, the log, resolutions) and trickster's own parts the owner kept.
Goal: one panel answers "where is this story, what does it wait on, what was decided" and lets the owner act on it
  (answer, tick, note, edit, move) without a terminal; every action but the answer has a way back.
Who: the owner and collaborators, many times a day, from a Board card or a Needs-you row.
Flow:
  1. The owner opens a card: the panel (`/story/<id>`, PR #50's panel, 420px) shows the head, title, chips, stepper,
     Next line, Answer box (when the story needs you), Done when, Steps, Details, Move log, Log, PR and last check,
     Hand-off, Pictures, Your note, Estimate (folded), Technical details (folded).
  2. The owner acts inside it: answers, ticks or adds a step, saves or clears the note, adds a picture, moves the
     story (or undoes the last move), copies a hand-off card or its start command; `Edit` opens the Edit dialog.
  3. Each action answers with a toast (Undo where the Undo rules give one); the live layer (part 2) redraws the panel
     part and the card; an open dialog or typed text is never lost (part 2's busy rule).
Approach: port `story-panel.js` (head, `nextLine`, `answerBox`, `moveLog`, `cards`, `pictures`, `note`, `editHtml`),
  `lifecycle-pieces.js` (`stepper` look, `chips`, `groupSteps`, `decorate`), `linked-ui.js` (parent line) and their CSS
  from `lifecycle.css`, `look.css`, `linked-look.css`; drawn on the server, escaped in one place, no build, no
  dependency; the reference's project words out.
Who can do what: reading: anyone who can open the dashboard. Every POST acts as `you` (routes file, "Who acts"):
  gated fields (a fact-decided stage or PR, a card-fixed kind) are refused as on the command line, never forced.
Created / changed: five POST routes (steps, steps/<n>, note, edit, pictures) and one GET (routes file); a log entry
  per answer (part 3's route); `extras.clearNote`; the resolved-step guard in #22's `changeStep` (CLI too); `{ path,
  by: "you" }` added to a story's pictures, as the CLI stores them. No new stored format.
Ends / cleanup: a picture refused or a failed save writes nothing; a picture file stays with its story (#22: nothing
  is deleted). The Undo toast's data lives in the page only (gone on reload).
Settings: none new. Read: `stories.doneWhenMax`, `stories.caps.openPerMain`, `dashboard.stageHints` (part 3), the
  registry's stages and kinds.
Notifications: part 2's toasts (one at a time; Undo 8 s, plain 6 s).
Touches: `scripts/dashboard/board.js` (`storyPage` moves out); new `panel-head.js` (head, title, chips, stepper, Next,
  Answer), `panel.js` (the body sections), `panel-log.js` (Move log, Log groups), `panel-handoff.js` (hand-off card,
  PR and last check), `edit-dialog.js`; `lifecycle.js` (stepper look); new `actions-panel.js` (the five handlers;
  part 3's `actions.js` keeps its own; `server.js` only routes); `server.js` (`POST_ROUTES`, the picture body cap,
  `GET /api/pictures/<name>` with a binary send); new assets `panel.js` (tick, add, note, Copy, Start, Undo, keys,
  `data-updated`) and `panel-edit.js` (Edit dialog, picture paste and base64), both in `ASSETS`, beside `client.js`
  (Move keeps its handler); `assets/look.css` or a new `panel.css` (in `ASSETS`); `scripts/story/extras.js`
  (`clearNote`), `scripts/story/steps.js` (the guard); `README.md`, the spec's `## Status`. Every file under 260 lines.
Reuse: `esc`, `icon`, `part`, `took`, `day`, `stageGlyph`, `stageMark`; `stepper`, `chips`; `typedSet` (Edit, Move);
  #22's `changeStep` (`stepStory`), `logEntry`, `doneWhen` rule, resolutions; `extras.saveNote`; `pictures.savePicture`
  and `checkPicture`; `cards.readCard`, `handoffs.readHandoff`, `codex/jobs.readJob`; `storyEstimate`; part 3's
  Answer route, stage hints, PR link, role colours, running record and main-story menu builder (Edit); part 2's
  toasts and `expect`.
After: #74 (part 3, its `actions.js` and Answer route); #22 PR 1 (FORMAT 2: `doneWhen`, steps with ids, `log`,
  `resolution`, `touchedAt`).
Not included: Re-run and Start a check (part 5); deleting a story or a step (#22: an item ends with a resolution, see
  "Not on the page"); sub-story rows, Add, Link existing and rolled-up PRs (a later part); the branch log
  fold; Codex "Needs refresh"; Edit design; the picture's who-added border (owner 26-11);
  a step's ⋯ menu; the palette's story actions (with part 5). The Idea dialog stays trickster's single
  box (owner round 4).
Comparable tools: Linear (an issue panel beside the list, properties as chips, Undo toast for every change), Jira
  (the issue view's activity log, a transition with its history), GitHub Projects (a side panel with editable fields,
  a checklist ticked in place). All taken; drag-and-drop editing is not.
Open questions: none (owner confirmed 26-11).

## Spec values

### Panel, top to bottom (part `panel-<id>`, PR #50's 420px aside, scrolls inside)

Head (sticky) · title · chips · stepper · Next line · Answer box · Done when · Steps · Details · Move log (with Undo
last move and Move) · Log · PR + last check · Hand-off · Pictures · Your note · Estimate (folded) · Technical details
(folded). A section with nothing to show is not drawn, except Steps and Your note (their add boxes). Sections follow
the reference's look: a 1px `--line` rule above each `h3` (13px, 600, `--muted`), 14px between sections, no boxes;
Details keeps trickster's block (owner round 4).

### Head and title

- `div.panel-head` (sticky, bg `--panel`, 1px `--line` under): the id pill (stage glyph and `#id`, mono 600 11px,
  `--stage-<s>-soft` / `--stage-<s>-ink`), the kind (`--muted`), ` · <size>`; right: `Edit` (`data-story-edit`),
  `Copy link` (`data-copy-link`: copies `location.origin + "/story/<id>"`, toast `Link copied`), `Esc` (the Close link,
  `href="/"`, `data-panel-close`, kept). Keys in the panel: `e` Edit, `Esc` close (never while typing).
- Title `h2` (16px, 600, line-height 1.3), whole; `changed by you` (`--you`, 11px) after it when `changedByYou`.

### Chips (one row, wraps; `.pchip`: 12px, border `--line2`, radius 10px, padding 1px 8px)

In order, each only with a value: the estimate `~<total> min` (title `Estimate <low>-<high> min`, plus `; few runs:
defaults`), the branch (mono), `● PR #n` (dot by the last check: `--green` passed, `--red` failed, `--amber` running,
`--faint` none; a link when `originRepo` names github.com), the milestone (`--accent-ink`, border `--accent-line`), the
work tag, the agent `<role> · <doing>` (avatar dot in the role colour, part 3), `Sub-story of #<p> <title>` (a link to
`/story/<p>`), the stalled chip `No change for 24 h` / `Over its estimate` (`--amber`, part 3's rule).

### Stepper (owner round 3: the reference's look, trickster's configured stages)

- Stages: today's `stepper` (`lifecycle.js`): the registry's stages without Todo and On hold, extensions in place,
  Tests and Waiting merge kept; times as today (`took`), the current one `now`.
- Look (the reference's): a 22px circle per stage on a 2px `--line2` connector; done: filled in the stage colour with
  `✓` in `--bg`; now: a 2px ring in the stage colour around an 8px dot, the label and `now` in the stage colour, bold;
  to come: `--bg` fill, 2px `--line2` border, label `--faint`. Label 11px; time 10px under it (`--faint`; done: the
  stage colour at 70%). On hold: every reached circle done and an `On hold · since <day>` line in `--amber` under it.

### Next line and Answer box

- `p.next[data-panel-next]` (`--muted`, 12px): `Next: you · <needs, first line>` when it needs you; else `Next:
  <agent> · <doing>` with an agent; else `Next: <the stage's hint>` (part 3's hints); Done: `Done <day>` and the
  resolved trail (part 3's texts). Never empty.
- Answer box (when `needs` is set): `div.asking[data-asking]`: bg `--you-soft`, border `--you-line`, radius 8px, padding
  12px; the needs text in `--you` (whole, links clickable); `Your answer` label; a textarea (4 rows, placeholder `Your
  answer`, maxlength 2000); a full-width `Send answer` with `Ctrl Enter`. Part 3's route and toasts; after 200 the box
  goes at the next redraw.

### Done when (#22)

`section[data-done-when]`: `h3` `Done when`; each line a row with a `□` mark in `--faint` (never ticked: the review
judges them). None: in To do: `No Done when yet: it can't leave To do without one.` (`--amber`) and `Add` (opens Edit
with the focus in Done when); elsewhere the section is not drawn.

### Steps (#22: the to-dos to build it)

- `section[data-steps]`: `h3` `Steps · <d>/<t>` (t: steps with no resolution or `done`; d: the done ones). Rows in id
  order: `label.step-row[data-step=<n>]`: a checkbox (`data-step-tick`), the text (one line, ellipsis, whole in
  `title`; `details` folded under `more`), done: muted, `done by <who> · <dd-mm>` (`--faint`). A step resolved
  `moved`, `duplicate`, `wont-do` or `parked`: no checkbox, out of d/t, its trail faint (`moved to #n`, `duplicate of
  #n`, `won't do`, `parked until <date>`).
- The guard is #22's `changeStep`'s (CLI and dashboard): ticking or unticking such a step is refused 409 `Step <n> is
  resolved <kind>: it has no tick` (today a tick overwrites its resolution with `done`).
- Add: an input (placeholder `Add a step`, maxlength 120) and `Add`; Enter adds. 30 open steps: the input disabled with
  title `A story keeps at most 30 open steps`.

### Details (owner round 4: trickster's block)

Today's `Details` block (`section.card`, mono `pre`), unchanged; links in it clickable (`linked`, escapes first). None:
not drawn.

### Move log (owner round 3: trickster's in-panel Move plus the reference's log with Undo)

- `section[data-move-log]`: `h3` `Move log`; a row per `stageLog` entry, oldest first: `<From> → <To>` (the first:
  `Created → <To>`; labels from the registry) · the `by` (`--muted`) · `<d Mon, HH:MM>` (`--faint`); under it the `why`
  (`--muted`; none: no line). From = the previous entry's stage.
- Under the rows: `Undo last move` (`data-stage-undo`, routes file "Undo last move" for when it shows) and trickster's
  Move form (`Move to <select> Move`, kept; its route and Undo toast are part 2's).

### Log (#22, in the reference's step-group look)

- `section[data-log]`: `h3` `Log · n`. Entries grouped by the stage the story was in at `at` (from `stageLog`);
  `details.log-group` per stage, newest group first, the current stage's open: summary `<glyph> <Stage> · n entries ·
  <dd-mm of the newest>` (` · now` on the current; bg `--card`, border `--line`, radius 8px). An entry belongs to the
  last `stageLog` entry whose `at` is at or before its own (equal: that stage); before the first: the first stage.
- A row: the kind badge (`decision` `--accent-ink`, `report` `--muted`, `note` `--you`, `later` `--amber`, `moved-in`
  `--violet`; 10px, border in its colour), the date (`dd-mm`, mono, `--faint`), the first line bold, the rest folded
  (`more`), ` · <by>` faint. Text chips (the reference's `decorate`): a URL, `PR #n`, `#n` (a story link) and a branch
  name (with a configured branch prefix) become links or code. None: `Nothing logged yet`.

### PR + last check (read only; Re-run is part 5)

`section[data-pr-check]`: `PR #n` (link as above) and its state (`open`, `merged`, `closed`); `Last check · passed ·
4 min` (`failed`, `running now`, `stopped`) from the story's newest running record (part 3), its lane cells (part 3's
`lcell`), `Log` (to `/runs/<run id>`). A PR but no check: `No check yet`. Neither: not drawn.

### Hand-off (owner round 3: the reference's cards, trickster's test count)

- The story's one card (`readCard`, `cards/<id>.json`): `section.handoff[data-handoff=<id>]`: `h3` `Hand-off card`,
  `· for a builder` / `for Codex` / `for Codex or a builder` (`--faint`) and the state pill: `Available` (no job, no
  hand-off), `With Codex` (a Codex job running, `--violet`), `Submitted` (a builder's hand-off or a collected job,
  `--accent-ink`), `Shipped` (the story merged, `.pill.green`).
- The result line (2px `--line2` left edge, `--muted`): trickster's hand-off line `<STATUS> · <branch> · tests <n>/<t>
  · <dd-mm HH:MM>` (STATUS: `DONE` `--green`, `DONE_WITH_CONCERNS` `--amber`, `BLOCKED` `--red`); none: `No result yet:
  copy the card to start it`.
- `Show prompt` (`details`, the card's text in a `pre`); `Copy` (the card's text; toast `Card copied`); `Start` (a
  Codex or either card only: copies `trickster codex run <id>`, toast `Copied: trickster codex run <id>. Run it in a
  terminal`). The page never starts a process.

### Pictures

`section[data-pictures]`: `h3` `Pictures · n`; a 2-column grid; a cell per entry `{ path, by, label? }`: its `label`,
else `Before` (the first) or `After` (11px, `--muted`, centred); the picture from `/api/pictures/<basename of path>`
(16:10, `object-fit:cover`, border `--line2`, radius 8px) as a button opening `<dialog data-picture-dialog>` (full
size, max 90vw × 85vh, its label as title, `Close Esc`). `Add a picture` (a file input: png, jpg, gif, webp) and paste
(Ctrl V) while the panel has focus; toast `Picture added to #<id>`. None: `No pictures yet`.

### Your note

`section[data-note]` as the reference: no note (or editing): a textarea (placeholder `A note for the agent on this
story`, maxlength 2000) and `Save note`; saved: `Your note · saved <d Mon, HH:MM>`, the text (links clickable), `Edit`,
`Clear`. Routes file for the toasts and Undo.

### Estimate (owner round 4: the chip on top and this section folded)

`details[data-estimate]` (folded): summary `Estimate · <total> min`; inside today's line `<total> min (<low>-<high>)`
and `few runs: defaults` (faint). `storyEstimate` once per draw, shared with the chip.

### Technical details

`details[data-technical]` (folded): `pre` of `{ link, stageLog, factsDecided, touchedAt, resolution }` as JSON.

### Edit dialog (`<dialog data-edit>`, 560px, over the Board; the reference's fields minus the panel's own)

- Title `Edit #<id>`; fields in order: `Title` (input, maxlength 120), `Details` (textarea, 4 rows), `Done when`
  (textarea, 3 rows, a line each, hint `1-5 lines, each up to 120 characters`; the max from `stories.doneWhenMax`), `Needs you
  (empty: nothing)` (textarea, 2 rows; its lines kept), `Kind` (select: the registry's kinds), `Size` (select: none, S, M, L), `Milestone` (input
  with a datalist of the existing ones; empty: none), `Main story` (select: none and each main story `#<id> <name>`
  with `o/c open`; a full one disabled, `full`: part 3's menu builder), `PR number`, `Branch`.
- A field a fact decided (the PR) or a card fixed (the kind) is disabled with title `Follows from <fact>` / the
  card's refusal text. No Stage (Move does it), no steps (the panel does), no Delete.
- `Save` (primary, `Ctrl Enter`), `Cancel` (and `Esc`). The client trims each Done-when line and drops blank ones,
  then sends only the changed fields with `expect`; a refusal
  keeps the dialog open with the text under the field it names (else above the buttons). Routes file.
- Live: an open dialog keeps its typed values across redraws (part 2); the head's `changed: refresh` shows meanwhile.

### Live (owner round 4: kept)

The `changed: refresh` hint and the reconnect banner stay as part 2 built them; while the panel has typed text (the
answer, a step, the note), it is busy and is redrawn on focus out. The panel keeps its scroll on a redraw. After each
200 the client sets `data-updated` on the panel's aside and the story's card to the answer's `updatedAt`, so the next
action's `expect` holds while the busy panel is not redrawn.

## Test plan

Journey (`test/dashboard-part4.test.js`, a server the test starts and stops on port 0, a temp project with a fixture:
a story in Build with needs text, 3 Done when lines, 5 steps (2 done, 1 `wont-do`, 1 `parked`), details with a URL,
6 stage log entries (the last by `you`), 7 log entries of each kind over 3 stages (one at a stage's own `at`), a
builder card with a `DONE` hand-off, a running check record with its PR, 2 pictures (one with a `label`), a note; a
second story with a Codex card and a running job; a story in To do without Done when; one on hold; a Done one):
1. `/story/<id>` draws, in order, the head, title, chips, stepper, Next line, Answer box, Done when, Steps, Details,
   Move log, Log, PR + last check, Hand-off, Pictures, Your note, Estimate (folded), Technical details (folded).
2. Head: the id pill colours, kind and size, `Edit`, `Copy link`, the Close link `href="/"`; `changed by you`.
3. Chips in order with the estimate first and its title; `Sub-story of #p` links `/story/<p>`; a missing value drawn
   as no chip.
4. Stepper: every configured stage (an extension stage in place), done / now / to-come states, times, the hold line.
5. Next line for each case (needs, agent, hint, Done with its trail). Answer box only with needs text.
6. Done when: the lines; the To-do story's amber line with `Add`; none drawn elsewhere.
7. Steps: `2/3`, `wont-do` and `parked` (`parked until`) without a box, `done by`, the add input; 30 open: disabled.
8. Move log: `Created → To do` first, From/To labels, `why` lines; `Undo last move` only when its rule holds (routes).
9. Log: groups by stage, newest first, current open, each kind's badge, the folded rest, text chips (a URL, `PR #n`,
   `#n`, a branch).
10. Hand-off: `Submitted` with `DONE · <branch> · tests 163/163`, no `Start`; the second story's Codex card `With
   Codex` with `Start`; `Show prompt` holds the card text.
11. PR + last check: the state, lane cells, `Log` link; `No check yet`.
12. Pictures: `Before`, the `label`, `src="/api/pictures/<name>"`, the dialog; `No pictures yet`. Note: both states.
13. Edit dialog markup: each field with its value, the disabled PR (a fact decided it), the main-story menu's `full`.
Abuse: a title, needs text, step, log text, note, card text, branch and picture name with `<script>` and `"><b>` come
back escaped in each section and in the dialog; a `javascript:` URL in details or the log is not a link.
Rules (unit, `test/dashboard-part4-rules.test.js`): the Next line; a log entry's stage (the tie); the log groups'
order; `decorate` (each chip kind, an escaped input); the hand-off state per case; the `Undo last move` rule; the
section order and the empty rules; the Edit dialog's changed-fields diff (Done-when lines trimmed, blanks dropped).
Client (`test/dashboard-part4-client.test.js`, `assets/panel.js` in a `vm` context with a fake `fetch`): tick posts
`{ done, expect }` and keeps the box until the answer; Enter adds a step; Ctrl Enter sends the answer and saves the
Edit dialog; Save sends only the changed fields; Copy link, Copy and Start write the clipboard with their toasts; `e`
opens Edit and no key acts while typing; each Undo toast posts its route with the answer's `updatedAt`; a paste adds a
picture; two steps added and two ticks in a row each send the previous answer's `updatedAt` (`data-updated` set on the
aside and the card).
Routes: their own plan (routes file).
Kept green: parts 1-3, the story-panel (#44), dashboard and neutrality tests (rewritten only where `storyPage` moves).
Not testable here: the look (the real run, side by side with the pictures and the reference).
Test files: `test/dashboard-part4.test.js`, `test/dashboard-part4-rules.test.js`, `test/dashboard-part4-client.test.js`

## Status

Specced 26-11 from the owner's side-by-side rounds 3-4 on #75 (stepper, Move, hand-off, estimate, story words, Idea
dialog, live hint). Target pictures `dashboard-part4-1.png` to `-6.png` drawn. Owner confirmed 26-11: the values
above, every guess as drafted, and the pictures. Spec review 26-11 (5 gaps, 8 smaller items) applied. Built 27-11 (panel.js, panel-head, panel-log, panel-handoff, edit-dialog).
Tests first: commit "Tests first: #75 dashboard part 4" (39 failing: the panel 14, routes 12, rules 4, client 8, phase6's move log; the
client's DOM hooks in its header; rules without a named function held by the journeys).
