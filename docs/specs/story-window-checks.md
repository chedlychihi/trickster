<!-- template: spec v3 -->
# Story window and Checks page (#1186)

Feature: the story window says what it waits for, once, and reads as formatted text; the Checks page shows this PC and GitHub, red first.
Targets: docs/specs/pictures/story-window-checks-part-top.png@d93a14c, docs/specs/pictures/story-window-checks-part-text.png@17a3c85, docs/specs/pictures/story-window-checks-part-lists.png@2f9aa00, docs/specs/pictures/story-window-checks-part-documents.png@2011ba3, docs/specs/pictures/story-window-checks-part-checks.png@d4ae296, docs/specs/pictures/story-window-checks-part-story.png@43cd96b (owner confirmed)
Way: long
States: full docs/specs/pictures/story-window-checks-part-checks.png; empty docs/specs/pictures/story-window-checks-part-documents.png; narrow docs/specs/pictures/story-window-checks-part-top.png
Components: top docs/specs/pictures/story-window-checks-part-top.png@d93a14c; text docs/specs/pictures/story-window-checks-part-text.png@17a3c85; lists docs/specs/pictures/story-window-checks-part-lists.png@2f9aa00; documents docs/specs/pictures/story-window-checks-part-documents.png@2011ba3; checks docs/specs/pictures/story-window-checks-part-checks.png@d4ae296; story docs/specs/pictures/story-window-checks-part-story.png@43cd96b
Threat model: a sloppy agent, never a hostile one. Bug classes: "nothing to do" while the user is waited for, red shown as grey or green, old GitHub data shown as now, a text run as markup, a page that waits for GitHub.
Family: the accepted board (#965, `board-sections.md` on its branch), parts unchanged; words and data of #1191, #1192. Folded in: #1018, #1132, #1133, #989.
Parts file: `story-window-checks-parts.md`: problems, references, layout, content, a table per sheet (numbers 1-45).
Reuse: `needsList`, `redChecks`, `createPrs`, `ciOf`, `ghAsync`, `readChecks`, `logPiece`, `readReport`, `openChecked`, `allDocuments`, `storyData`, `rerun`, `writeJson`; of #965: `agents[]`, `prChecks` and its failed-line read, its section, list, lines-view, picture and Needs-you parts.
Not included: the forms the sheets leave as today (Add, Edit, Move to…, the full log window); a light look; making the report (`dashboard-complete.md` Part D, #844): the reader shows report files; any new write from the page.

## Screen brief

The builder joins the accepted sheets. The four questions and three offers: parts file, "Screen brief".

## Content

Counts and sample values: parts file, "Content". Longest: title 120, details 2539 and a history text 2000 characters, 202 history entries, 34 checklist lines, 36 parts of a check.

## Spec values

Words and layout of each block: the sheets. A number in brackets is a numbered piece there.

### Story window

1. **Head** (1-4): whole title in up to two lines; number, track, pull request, one word of risk; the project's stages with their names (the board's columns without Ideas, To do and Done); who works on it, only while someone does. An idea or a finished story has no bar.
2. **What waits** (5, 6, 44): one block, from the same list as the board (`needsList`), the first case that fits.

   | Case | Shows |
   |---|---|
   | merge, or Codex change | why, and the command with Copy |
   | question, blocker, round cap, look | why, and today's answer controls, with Undo |
   | red check | "n of m checks failed", "Open the check" |
   | proposal | its whole sentence; no button (the page has no write for it) |
   | on hold | what ends it (`after`, `until` or `ask`) and since when; grey bar, one pause sign |
   | not started | the start text with Copy |
   | done | pull request and time, or why it closed without one |
   | none | no block |

   - "Nothing to do" and "It merges by itself" are gone.
   - Look only: the bottom bar holds one sentence with `trickster dashboard --link` instead of buttons.
3. **Tabs** (7): Story, Documents, History, with counts. The head down to the tabs and the bottom bar stay; only the tab body scrolls.
4. **Formatted text** (8-11): headings, lists, tables, bold, code, `https:` links, for details, documents and long history texts. Page nodes, never an HTML string: HTML stays text; template comments are left out. Details close at 264 px with "Show all".
5. **Story tab**, in this order, each left out without data:
   - Details.
   - Pictures (41): one large, back and on, "1 of 8", Full size.
   - From other stories (12): each checklist line with `from`, opens that story's text.
   - Checklist.
   - Last check (45): one row, opens it on Checks.
   - Codex change (42): files with counts, a file opens its lines; the states of the sheet.
   - Note (43): the latest.
6. **One checklist** (13-17), no "Done when" and "Steps":
   - "n of m done", "the merge waits for n"; open lines first, many done ones in one line.
   - A ticked line shows its commit, or "ticked by you"; a line in work its agent; a moved line where to.
   - A tick by hand has Undo. No spec: "Comes with the spec."
7. **History** (18-22): grouped by day.
   - A switch above all days, "n main points of m", starts on **Main points**: your decisions and answers (stronger, "You decided"), stage changes, verdicts, holds.
   - Everything adds the rest and each agent run with time and tokens (its report line, else "no words kept"). On Main points a day's agent runs are one line that opens.
   - The same text in a row on a day is one line, "n times since hh:mm".
   - All entries are read, not the newest 50.
8. **Documents** (23, 24): spec, reviews, hand-offs as titles with state and time; branch (Copy) and pull request. No paths, no job card command.
9. **Reader** (26-30): the window turns to the document, the arrow goes back; Copy text.
   - A spec is read from this checkout, else from the story's branch, local then `origin/`; else "This spec is not on main yet" with "Open on GitHub". Unreadable: "Try again".
   - A report opened from the board is the same window without a story; `#<id>` of a known story opens it.

### Checks page

10. **GitHub's finished runs are kept** in `<state>/github-runs.json`, a cache of the dashboard; the story store does not change.

    | Point | Value |
    |---|---|
    | holds | the repository, `readAt`, and per run: id, attempt, branch, commit, workflow, result, times, address, parts (name, result, seconds); per red part the first failing test with its lines, at most 20 lines of 200 characters |
    | how many | the newest 500 runs, none older than `state.retentionDays` (30) |
    | when | with the open-PR read: at server start, then each 60 s while a page is open; never inside a page's request |
    | calls | one `gh run list --status completed --limit 100`; for a run not held, one read of its jobs, at most 20 runs a round; the failed lines once a red part |
    | parts that count | as `ciOf` today |
    | broken file, other repository | started again empty |

    - A page open reads the file only.
    - A run older than the last 100 at the first read is not fetched.
11. **GitHub cannot be read** (no `gh`, not signed in, offline): kept rows stay, "GitHub not read", "last read <time>"; "All green" is not said. No github.com origin: this PC only, no note.
12. **Now** (32, 33): what runs or is red, this PC and GitHub, main first ("red since <time>"), each once. Nothing: one line, "All green".
13. **Earlier** (34-37):
    - Groups "Night to <day>" (18:00-08:00) and "<day>" (08:00-18:00), this PC's clock. A story, else a branch, stands once, in the group of its newest try; tries less than 8 hours apart stay together.
    - A try is one check record of this PC, or all GitHub runs of one commit. The result is the newest try of both sources; a red part wins over "stopped". A cancelled GitHub run is stopped.
    - Red first, then newest; 5 rows, then "n more". The head counts stories that passed in the end. 4 groups are read, "Older days" reads 4 more.
    - What is red or runs stands in Now only, and the group line says so.
    - Last line (35): the part that fails most on this PC, among parts with 10 runs or more, over their last 100; it opens the list.
14. **Open row** (39, 40): one at a time, on the last try, failed parts first, "n passed" in one line.
    - The failing test's own lines, with Copy and Full log ("Open on GitHub" for GitHub). Stop asks once, this PC only.
    - One part: reason and command take the width.
15. **Reasons in words**: `unapproved` "waits for your yes" with `trickster approve <part>`; `timeout` "Ran out of time after n min" with the rerun command; `reused green of <sha>` "This code passed before"; none "failed and kept no reason".
16. **Kept**: All or Failed, search, `?run=<id>` opens that row, live lines. The list beside the detail and the tiles go.

## Parts

| Part | One concern | Build items |
|---|---|---|
| A | Top of the window | 3 |
| B | Formatted text and the Story tab | 3 |
| C | Checklist and History | 3 |
| D | Documents and reader | 3 |
| E | Checks page with GitHub | 4 |

Split: suggested, one PR a part

Each part works alone; the items: parts file, "Build items".

Order: A, B, C, D one after the other (`Story.jsx`); E beside them. B's "From other stories" and C need #1192.

## Touches

Read on origin/main `ef23761e`. Read again after #965 and #1192 merge.

| Part | Files |
|---|---|
| A | `dashboard-src/story/Story.jsx`, `dashboard-src/story/Now.jsx`, `dashboard-src/story/Stage.jsx`, `dashboard-src/story/Actions.jsx`, `dashboard-src/story/story.css`, `scripts/dashboard/story-data.js` |
| B | new `dashboard-src/shared/Markdown.jsx`; `scripts/dashboard/markdown.js` (its block reader shared), `dashboard-src/story/Contents.jsx`, `dashboard-src/story/Pictures.jsx`, `dashboard-src/story/Codex.jsx` |
| C | `dashboard-src/story/Contents.jsx`, `dashboard-src/story/Runs.jsx` (goes), `scripts/dashboard/story-data.js` |
| D | `dashboard-src/story/Docs.jsx`, `scripts/dashboard/documents.js`, `scripts/dashboard/reports.js`, `scripts/dashboard/routes.js`, `scripts/dashboard/server.js` |
| E | new `scripts/dashboard/github-runs.js`, new `scripts/dashboard/check-days.js`; `scripts/dashboard/prs.js`, `scripts/dashboard/routes.js`, `scripts/dashboard/server.js`, `scripts/dashboard/state-cache.js` (the new file in the signature), `scripts/lib/gh.js`, `scripts/lib/failing-tests.js`, `dashboard-src/checks/Checks.jsx`, `dashboard-src/checks/List.jsx`, `dashboard-src/checks/Detail.jsx`, `dashboard-src/checks/Often.jsx`, `dashboard-src/checks/data.js`, `dashboard-src/checks/checks.css` |
| all | built `scripts/dashboard/assets/app.js`, `scripts/dashboard/assets/app.css`; new `docs/changes/1186-story-window-checks.md` |

- `scripts/dashboard/server.js` has 258 lines of 260: new reads go in the new files.
- **Old tests** in `test/dashboard/`: `new-story-window`, `new-story-window-review`, `new-story-window-codex`, `new-story-actions`, `new-story-data`, `story-window-look`, `story-spec-text`, `what-changed`, `picture-diff`, `new-checks`, `new-checks-edge`, `check-log-address`, `dashboard-check-log`. Each changes in the part that changes its code.
- **Lanes**: dashboard. **Build items**: 16.
- **In flight**: #965 (same page and `prs.js`; lands first), #1187 (how screens are built; first), #1192 (story fields; before C).

## Alternatives and non-goals

- Read GitHub when the Checks page opens: rejected, the page would wait for it and show nothing offline.
- GitHub runs in the story store: rejected, a cache that can be fetched again is no story data.
- HTML strings from the server markdown: rejected, the pages take none.

## Design probe
Uncovered: a forge other than GitHub; CI history before the first read → Not included
General form: one "what waits" list for board and window; one formatted-text node for every text; a check is a try with parts, whatever ran it.
Wins: red is never hidden; reports and specs read in place; history of GitHub runs is there for later numbers.
Cost: one more `gh` call a minute while a page is open, one more for each new run.
Changeability: a new check source writes the same try shape; a new waiting case is one row of value 2.

## Rollout
- No config, no migration. Without the runs file the page fills it at the next read; an older version ignores it.
- A page open over the update keeps its old code until reload.

## Contract

| New or changed | Shape |
|---|---|
| `GET /api/checks?from=<n>` | read, no key: `now`, `groups` (4), `often`, `github: { readAt, failed }` or none |
| `GET /api/state/story/<id>` | adds what values 2, 6, 7, 8 name; `facts` no longer cut at 50 |
| the reader's spec read | read, no key; only `docs/specs/<name>.md` of the story's own branch |
| `<state>/github-runs.json` | value 10 |
| addresses `/checks?run=`, `/runs/<id>`, `/story/<id>` | kept |

- Safety: GitHub's names and lines are text; an address is a link only when it starts with `https://github.com/`; git and `gh` get argument arrays; reads are capped at 200 KB.

## Test plan

Few and strong. `gh` is a fake node script.

Journey window-waits (`test/dashboard/window-waits.test.js`):
  1. A green open PR, a question, a hold with `--until`, a red check, a proposal → each window shows its one block; none says "nothing to do"; board and window name the same wait
  2. A look-only browser → no button that changes anything
Journey window-read (`test/dashboard/window-read.test.js`):
  1. Details with a table, code, `<script>` and a `javascript:` link → a table; the rest is text, no link
  2. A spec only on the branch → its text; on no branch → "not on main yet"; a name outside `docs/specs/` → 404
Journey window-lists (`test/dashboard/window-lists.test.js`):
  1. Open, ticked, moved and `from` lines → open first, "the merge waits for n"; a tick by hand and its Undo
  2. 60 entries with five equal holds and one decision → Main points shows the decision and "5 times"; Everything shows all with the agent runs
Journey checks-history (`test/dashboard/checks-history.test.js`):
  1. A read, then a new server with `gh` failing → the same rows, "GitHub not read", no "All green"; no github origin → this PC only
  2. A `gh` that never answers → the page and `/api/checks` still answer
  3. 600 runs, one older than 30 days → 500 kept, the old one gone; a broken file → started again
Journey checks-days (`test/dashboard/checks-days.test.js`):
  1. Red then green tries of one story across midnight → one row in "Night to", passed, two squares
  2. Main red, a story red on one of two workflows of a commit → both in Now, not among the rows; the failing test's lines, no passed line
  3. `unapproved` and `timeout` → the words and commands of value 15
Screens: the built window and page are compared with the six sheets (rule `feature-spec`, "Screen comparison"), at 440 px and 720 px too.
Test files: `test/dashboard/window-waits.test.js`, `test/dashboard/window-read.test.js`, `test/dashboard/window-lists.test.js`, `test/dashboard/checks-history.test.js`, `test/dashboard/checks-days.test.js`

## Decided by the user, 23-12

Yes to the six sheets, and: GitHub checks on the Checks page from the same source as the board; Runs moves into History (three tabs); History opens on decisions and stages, agent reports folded; no light look on any page. No full page is drawn.

## Next

Critic, then tests after #1187 and #965 have merged.

## Critique

Draft read 1, 23-12, at `f5c8f212`, by an agent that did not draw: 12 findings and 6 small ones, all taken.

| # | Finding | Answer |
|---|---|---|
| 1 | a passed story stood red, midnight cut the night | nights and days, newest try of both sources, tries as squares |
| 2 | counts did not say what they count, a read limit stood as a sum | stories are counted; the rows add up to their line |
| 3 | features of today had no place | part 6, start text (44), tick by hand (17); the rest under "Given up" |
| 4 | pause sign and "On hold" twice | once; the stage sign stays, the bar turns grey |
| 5 | the stage three times, five without a name | six names under the bar, the word left the number line |
| 6 | empty half with one part | no list; reason and command take the width |
| 7 | many not drawn, no order, no page head | red first, then newest, 5 rows and "n more"; Failed chosen is drawn |
| 8 | "fails most" looked like part of the header | last line of Earlier with an arrow |
| 9 | an open check stood on an older try | opens on the last try; an arrow without a target is dimmed |
| 10 | the blue line touched one edge | the same distance on both sides |
| 11 | the History switch belonged to one day | one line above all days, with the count |
| 12 | names in the report led nowhere | links; the report's window is described |
| a-f | flag, builder's colour, double line, centring, wording, one count | the board's flag, blue, one line, centred, "red since 00:17", 3 and 3 |

## Status

- 23-12: written for the test-writer and the builder. No critic has read the values yet; no draft read of the sheets as they are now; nothing is built.
