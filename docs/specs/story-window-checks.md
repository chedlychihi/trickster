<!-- template: spec v4 -->
# Story window and Checks page (#1186)

Feature: the story window says once what it waits for, in formatted text; the Checks page shows this PC and GitHub, red first.
Targets: docs/specs/pictures/story-window-checks-part-top.png@d93a14c, docs/specs/pictures/story-window-checks-part-text.png@17a3c85, docs/specs/pictures/story-window-checks-part-lists.png@e1f3613, docs/specs/pictures/story-window-checks-part-documents.png@93d91d3, docs/specs/pictures/story-window-checks-part-checks.png@b456922, docs/specs/pictures/story-window-checks-part-story.png@779aab4 (owner confirmed)
Way: long
Shared look: `board-cards-1` to `-5` and `board-sections-*` of #965; where they differ, board-cards. No other dashboard spec or picture is a target, and nothing of the old look stays for its own sake.
States: full docs/specs/pictures/story-window-checks-part-checks.png; empty docs/specs/pictures/story-window-checks-part-documents.png; narrow docs/specs/pictures/story-window-checks-part-top.png
Components: variant top docs/specs/pictures/story-window-checks-part-top.png@d93a14c (the Now card, says once what the story waits for); new text docs/specs/pictures/story-window-checks-part-text.png@17a3c85 (nearest the reader of a document: a whole window, not a part of the Story tab); variant lists docs/specs/pictures/story-window-checks-part-lists.png@e1f3613 (checklist and history of today's window, open lines first, days as heads); variant documents docs/specs/pictures/story-window-checks-part-documents.png@93d91d3 (today's documents and reader, one list with where the work is); variant checks docs/specs/pictures/story-window-checks-part-checks.png@b456922 (the board's check row and lines view, with days and GitHub's runs); variant story docs/specs/pictures/story-window-checks-part-story.png@779aab4 (today's groups of the Story tab: pictures, last check, Codex change, note)
Threat model: a sloppy agent, never a hostile one: data file.
Who: the user, many times a day. Settings, notifications: none.
Family: the accepted board (#965), its parts unchanged. Built after it and after the Done section (#1194).

| File | Holds |
|---|---|
| `story-window-checks-parts.md` | problems, layout, references, sheets piece by piece (1-45), build items, old tests |
| `story-window-checks-data.md` | "data file": sources, what no data gives, what opens and closes, contract, rules, limits, test steps |

Reuse: the sources in the data file; `ghAsync`, `readChecks`, `logPiece`, `readReport`, `detailOf`, `rerun`, `writeJson`; of #965 `prChecks` with its failing-lines read, `Section`, `Group`, `ListFoot`, `Lines`.
Not included: a light look; making the report (#844); the recap line in the window (Done shows it, #1194); any new write from the page.

## Screen brief

In the parts file.

## Content

In the parts file.

## Layout note
`story-window-checks-parts.md`, "Layout note for the builder".

## Use cases

- User wants to merge from the window when a story waits → Spec value 2
- User wants to know why a story is on hold when nothing moves → Spec value 2
- User wants to see what is red and what passed the morning after a night run → Spec value 13
- User wants the last known checks when GitHub is offline → Spec value 11
- A browser that can only look wants to know what waits → Spec value 2
- A second clone wants GitHub's checks when it kept none yet → Spec value 10

## User journeys

First and daily:
- 1. Opens a waiting story. 2. Reads why. 3. Answers, or copies the command → test: window-waits
- 1. Opens Checks after a night. 2. Reads Now, then the night. 3. Opens a red row → test: checks-days
Failure and recovery:
- 1. GitHub cannot be read. 2. The kept rows stay, with the time → test: checks-history
Another person or machine:
- 1. A look-only browser opens a story. 2. Reads what waits, without buttons → test: window-waits
Leaving and off: none: no switch, the runs file is a cache

## Spec values

Words, layout: the sheets; (n) is a piece.

### Story window

1. **Head** (1-4): whole title in up to two lines, three under 560 px; number, track, pull request, "security" on the risky route; the board's columns from Spec to Merge as named stages, a project's own ones too; who works on it, if someone does.
2. **What waits** (5, 6, 44): one block, the first row that fits, else none. Rows 1 to 3 are the story's entry in `needsList`, as on the board; drift shows no block.

   | Case | Shows |
   |---|---|
   | blocker, round cap, question, look | why, and the board's answer controls, with Undo |
   | merge (its check not red, no line open), Codex change | why, and the command with Copy. "Passed" only when the record's check passed |
   | proposal | each open one whole, since when, "Answer in the chat: /questions"; no button |
   | merge queued or running | "Merge is queued", no command |
   | red check, also while an agent works | the record's words ("1 of 18 failed: story"), "Open the check" |
   | checklist lines open at the merge | "n lines still open", after "Checks passed" when they did; no command |
   | on hold | what ends it (`after`, `until` or `ask`) and since which day; grey bar, one pause sign |
   | not started | the start text with Copy |
   | ended | pull request and time, or how it ended: answered, dropped with its reason, put into #n |

   - Look only: the bottom bar has one sentence with `trickster dashboard --link`, no buttons.
   - The bottom bar's forms take the board's parts; the field "Bigger story" goes, and "Not doing" names no old command: with open lines it names `trickster story end <id> dropped --why "<text>"`.
3. **Tabs** (7): Story, Documents, History, with counts.
4. **Formatted text** (8-11): headings, lists, tables, bold, code, `https:` links, for details, documents, long history texts. Page nodes, never an HTML string: HTML stays text; template comments are left out.
5. **Story tab**, in this order:
   - Details, then Pictures (41): one large, back and on, Full size.
   - From other stories (12): the stories put into this one; each opens its text in place.
   - Checklist, then Last check (45): one row, opens it on Checks.
   - Codex change (42): while it waits its files with counts, a file opens its lines, then the collect command with its warning. Then Note (43): the latest from "Add note".
6. **One checklist** (13-17), no "Done when" and "Steps":
   - It holds the task lines of the story; questions and reports are none. "n of m done"; at the merge also "the merge waits for n".
   - Order and folding: "Limits", data file.
   - A ticked line shows its commit, or "ticked by you"; with neither, nothing. A line in work shows its agent, when the job card names its part; a moved line where to. A dropped line leaves the list and stands in History.
   - Undo stands on a line ticked since the window opened.
7. **History** (18-22): grouped by day.
   - One switch, "n main points of m", starts on **Main points**: decisions, stage changes, verdicts, holds. Yours are stronger, "You decided".
   - Everything adds the rest and each agent run with time, tokens and words: `line`, the report's first line, at most 200 characters, checked on read. Runs from before this version say "no words kept".
   - The same text in a row on a day is one line, "n times since hh:mm". All entries are read, not the newest 50.
8. **Documents** (23, 24): spec, reviews, hand-offs as titles with state and time; the tab counts these. Then branch (Copy) and pull request.
9. **Reader** (26-30): the document fills the window.
   - The spec of an open story is read from its branch, local then `origin/`, then from this checkout; of an ended one from this checkout. Nowhere: "This spec is not on main yet" with "Open on GitHub". Unreadable: "Try again".
   - A report opened from the board or from Done is the same window without a story; `#<id>` of a known story opens it. It takes the place of today's plain-text window.

### Checks page

10. **GitHub's finished runs are kept** in `<state>/github-runs.json`, a cache. The reader of main's runs that #1194 makes grows to all branches; Done's words about main come from the same kept list.
    - Read at server start, then each 60 s while a page is open. A page request only reads the file.
    - How it is read, what is kept, which jobs are parts: data file, "A run of GitHub".
11. **GitHub cannot be read** (no `gh`, not signed in, offline): kept rows stay, "GitHub not read", "last read <time>", also while a read hangs; "All green" is not said. A hole in the kept runs: "GitHub not read from <time> to <time>". No github.com origin: this PC only, no note.
12. **Now** (32, 33): what runs or is red now, this PC and GitHub, main first ("red since <time>"), only here; the group line in Earlier says so. Nothing: one line, "All green".
    - Red now: main, the branch of a story that is not done, or a branch with an open pull request. A red of this PC only while its commit is the branch's head. Any other red row stays in Earlier.
    - A red Windows part makes main red too: its system is named, with "not required for a merge" where the config says so. Main not read yet: never "All green".
13. **Earlier** (34-37):
    - Groups "Night to <day>" (18:00-08:00) and "<day>" (08:00-18:00), this PC's clock. A story, else a branch, is one row per group; tries less than 8 hours apart stay in one row, in the group of the newest.
    - **The result counts per part**: a part of this PC and one of GitHub count apart, and so does each system; each has the result of its newest try that ran it to an end. One red part makes the row red. More: data file, "A part".
    - Red first, then newest; 5 rows, then "n more". 4 groups are read, "Older days" reads 4 more.
    - Last line (35): the part that fails most on this PC, among parts with 10 runs or more, over their last 100, opens the list.
14. **Open row** (39, 40): one at a time, on the last try, failed parts first, "n passed" in one line.
    - The failing test's own lines, with Copy and Full log; a GitHub row has "Open on GitHub" instead. Stop asks once, this PC only.
15. **Reasons in words**: `unapproved` "waits for your yes" with `trickster approve <part>`; `timeout` "Ran out of time after n min" with the rerun command and Full log; `reused green of <sha>` "This code passed before"; none "failed and kept no reason"; any other as it is written.
16. **Kept**: All or Failed (stories red in the end), search, `?run=`, live lines.

## Compare list

- proposal buttons: target Take it, Leave it → none, text only (owner 23-12)

## Parts

| Part | One concern | Build items |
|---|---|---|
| A | Top of the window | 3 |
| B | Formatted text and the Story tab | 3 |
| C | Checklist and History | 3 |
| D | Documents and reader | 3 |
| E | Checks page: Now, Earlier, open row | 3 |
| F | GitHub's finished runs kept and shown | 2 |

Split: suggested, one PR a part

Items: parts file. Order: A, E, B, C, D, F, one by one: what puts a new section on the screen first, data work last.

- E stands on data that is there: this PC's checks, `prChecks` of #965, main's state from #1194. Until F, Earlier holds only this PC's checks, and a red GitHub check in the window opens its address on GitHub.
- C and D use the text of B.

## Touches

Read at main `09ea1d06`, #965's spec at `88b7ec35`, #1194's at `c3323fcb`; again once #965 and #1194 are merged.

| Part | Files |
|---|---|
| A | `dashboard-src/story/Story.jsx`, `dashboard-src/story/Now.jsx`, `dashboard-src/story/Stage.jsx`, `dashboard-src/story/Actions.jsx`, `dashboard-src/story/story.css`; `dashboard-src/shared/pipeline.js`, `dashboard-src/shared/Pipeline.jsx` (go once unread); `scripts/dashboard/story-data.js`, `scripts/dashboard/story-view.js` (of #965: `check.run`) |
| B | new `dashboard-src/shared/Markdown.jsx`, `dashboard-src/shared/markdown.js`; `dashboard-src/shared/parts.css`; `dashboard-src/story/Contents.jsx`, `dashboard-src/story/Pictures.jsx`, `dashboard-src/story/Codex.jsx`; `scripts/dashboard/story-data.js` |
| C | `dashboard-src/story/Contents.jsx`, `dashboard-src/story/Runs.jsx` (goes), `scripts/dashboard/story-data.js`, `scripts/lib/agent-runs.js`, `scripts/story/print.js` |
| D | `dashboard-src/story/Docs.jsx`, new `dashboard-src/shared/Reader.jsx`, `dashboard-src/board/plan/Docs.jsx` (`DocWindow` goes), `scripts/dashboard/documents.js`, `scripts/dashboard/reports.js`, `scripts/dashboard/server.js`, `scripts/dashboard/markdown.js` (goes) |
| E | new `scripts/dashboard/check-days.js`; `scripts/dashboard/numbers.js`, `scripts/dashboard/rows.js`, `scripts/dashboard/routes.js`, `scripts/dashboard/server.js`; `dashboard-src/checks/` (not Log.jsx, use-log.js), `dashboard-src/shared/store.js`, `dashboard-src/main.jsx` |
| F | `scripts/dashboard/github-runs.js` (extends #1194's), `scripts/dashboard/prs.js`, `scripts/dashboard/done.js`, `scripts/dashboard/check-days.js`, `scripts/dashboard/story-view.js`; `dashboard-src/checks/` |
| all | built `scripts/dashboard/assets/app.js`, `scripts/dashboard/assets/app.css`; `dashboard-src/shared/controls.json` for a new control; `docs/rules/dashboard-look.md`; new `docs/changes/1186-story-window-checks.md` |

**Outside the dashboard**, two files:

| File | Change | Why there |
|---|---|---|
| `scripts/lib/agent-runs.js` | `appendAgentRun` also saves `line`; its caller hands the text over already | the report's words are gone when the page asks |
| `scripts/story/print.js` | the line that reads the parts from a job card's title becomes an exported function | one rule for "who works on this line"; no output changes |

- `server.js` has 259 lines; #965 moves its asset table out. New reads still go elsewhere, one line each here.
- **Old tests**: parts file. **Lanes**: dashboard; C also lib, story. **Build items**: 17.
- **In flight**: #965 (same page, `prs.js`, `Story.jsx`), then #1194 (its report link opens the reader).

## Alternatives and non-goals

Rejected:

- Read GitHub when the page opens: it waits, and shows nothing offline.
- GitHub runs in the story store: a cache is no story data.
- HTML strings from the server markdown: the pages take none.
- The recap line under an ended story's title: not on the accepted sheet, and Done says it.

## Design probe
Uncovered: other forges; CI history before the first read → Not included
General form: one "what waits" list and one record a story for board and window; one text node; a check is a try with parts.
Wins: red is never hidden; documents read in place; Checks no longer loads every record.
Cost: two `gh` lists a minute with a page open; one read a finished run, one a red job: data file.
Changeability: a new check source writes the same try; a new case is one row of value 2.

## Rollout
- No config or migration; older versions ignore the runs file and `line`. Undo: revert, the file can stay.
- First start: GitHub's last 100 runs are read in up to five rounds.

## Contract

New: `/api/checks`, more fields of `/api/state/story/<id>`, `story=` for a spec's text, `check.run`, `line` of an agent run. Gone: `/api/state?checks=all`. Kept: `/checks?run=`, `/runs/<id>`, `/story/<id>`. Field by field: data file.

## Test plan

`gh` is faked in node. The steps of each journey: data file, "Test plan".

Journey window-waits (`test/dashboard/window-waits.test.js`, part A): each case of value 2, one block, the board says the same
Journey window-read (`test/dashboard/window-read.test.js`, parts B and D): formatted text, folded stories, documents, reader
Journey window-lists (`test/dashboard/window-lists.test.js`, part C): checklist, History, agent runs
Journey checks-days (`test/dashboard/checks-days.test.js`, part E; its GitHub steps 2, 4, 8, 9, 11 with F): Now, Earlier, open row, reasons
Journey checks-history (`test/dashboard/checks-history.test.js`, part F): GitHub's runs kept, not read, read again
Test files: the five above, `test/lib/switch-part-d-log.test.js` (`line`)
Screens: against the six sheets (rule `feature-spec`), also at 440 and 720 px.

## Critique

Draft read 1 (23-12, at `f5c8f212`, 12 findings and 6 small ones, all taken): parts file, "Draft read 1".

Critic: spec-reviewer 2026-12-23 at a57e9fe8, 8 findings, all taken

- 1: the result counts per part, a red part stays red until a newer try runs it (value 13); systems in "Data rules"; test checks-days 4
- 2: "red now" is defined, any other red row stays in Earlier (value 12); test checks-days 5
- 3: one order for the block, red check after the board's cases, also while an agent works, no drift (value 2); test window-waits 3
- 4: order E, A, B, C, D (since then: "Parts"); `?run=` takes both kinds of id (Contract)
- 5: the agent run keeps `line` (value 7, Touches C); where a document's state comes from (value 8); test window-lists 3
- 6: one run list, a rerun is read again, running ones are not kept (value 10); which jobs are parts ("Data rules"); test checks-history 4
- 7: "Limits" in the parts file; tests checks-days 6 and 7, window-read 3
- 8: mark spec v4, Use cases, User journeys, Compare list

Critic: spec-reviewer 2026-12-23 at 38b38724, 8 findings, all taken

- 1: the merge command only when the check is not red and no line is open; a row for open lines (value 2); no `waitsFor`
- 2: E has main's state from #1194's reader; unread is never "All green" (value 12); test checks-days 10
- 3: F extends #1194's `github-runs.js`, one kept list for Done and Checks, main's 50 always in it (value 10); `done.js` in Touches
- 4: this PC clears only its own parts, GitHub only its own on the same system (value 13); nothing of the "fixed" rule of `redChecks`; test checks-days 4 turned around
- 5: Windows parts are kept, shown and count, with "not required for a merge" (value 12); tests checks-days 10, 11
- 6: a decision is the user's unless it names the orchestrator (data file); test window-lists 2
- 7: 500 runs once after a long pause, a hole is said (value 11); log reads shared and capped; tests checks-history 6, 7
- 8: each test step shows something only its part gives; window-waits 2, checks-history 1, 2, 5

Draft read: ux-reviewer 23-12 at 1a6979ad, no findings (the read before, at e91ffb74: 4, all taken)
Owner: agreed 23-12, values 258d52dc, main 2a57f4e5c

## Status

- 23-12, decided by the user: yes to the six sheets; GitHub checks from the board's source; Runs moves into History (three tabs); History opens on decisions and stages, agent reports folded; no light look on any page; no full page is drawn.
- 23-12: the 8 findings of the critic and the 4 of the second drawing read are taken. After the user's yes, corrections changed four sheets (lists, documents, checks, story); the user said yes to those four too. Nothing is built.
- 23-12, the user: only these six sheets and the board's are targets; the parts in the order of what reaches the screen.
- 23-12: brought to main `09ea1d06`: one list and one record a story, the kinds of an ending, a queued merge; rules and data in `story-window-checks-data.md`. The sheets are unchanged. The spec values changed, so the yes above no longer covers them: `trickster story spec-ready 1186` records a new one.
- 23-12: the critic's eight findings at `38b38724` are in; read against the board's spec at `88b7ec35` and Done's at `c3323fcb`.
- 23-12: a red of this PC leaves Now with the next commit, as on the board (value 12); test checks-days 4b.
- Next: the yes, then tests, after #965 and #1194 have merged.
