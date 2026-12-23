<!-- template: spec v4 -->
# Story window and Checks page (#1186)

Feature: the story window says once what it waits for, in formatted text; the Checks page shows this PC and GitHub, red first.
Targets: docs/specs/pictures/story-window-checks-part-top.png@d93a14c, docs/specs/pictures/story-window-checks-part-text.png@17a3c85, docs/specs/pictures/story-window-checks-part-lists.png@e1f3613, docs/specs/pictures/story-window-checks-part-documents.png@93d91d3, docs/specs/pictures/story-window-checks-part-checks.png@b456922, docs/specs/pictures/story-window-checks-part-story.png@779aab4 (owner confirmed)
Way: long
States: full docs/specs/pictures/story-window-checks-part-checks.png; empty docs/specs/pictures/story-window-checks-part-documents.png; narrow docs/specs/pictures/story-window-checks-part-top.png
Components: top docs/specs/pictures/story-window-checks-part-top.png@d93a14c; text docs/specs/pictures/story-window-checks-part-text.png@17a3c85; lists docs/specs/pictures/story-window-checks-part-lists.png@e1f3613; documents docs/specs/pictures/story-window-checks-part-documents.png@93d91d3; checks docs/specs/pictures/story-window-checks-part-checks.png@b456922; story docs/specs/pictures/story-window-checks-part-story.png@779aab4
Threat model: a sloppy agent, never a hostile one. Bug classes: "nothing to do" while the user is waited for, red shown as grey or green, old GitHub data as now, text run as markup, a page that waits for GitHub.
Family: the accepted board (#965, `board-sections.md` on its branch), parts unchanged; words and data of #1191, #1192. Folded in: #1018, #1132, #1133, #989.
Parts file: `story-window-checks-parts.md`: all else, by heading; pieces 1-45.
Reuse: `needsList`, `redChecks`, `createPrs`, `ciOf`, `ghAsync`, `readChecks`, `logPiece`, `readReport`, `openChecked`, `allDocuments`, `storyData`, `rerun`, `writeJson`; of #965: `agents[]`, `prChecks`, its shared parts.
Not included: the forms the sheets leave as today; a light look; making the report (`dashboard-complete.md` Part D, #844); any new write from the page.

## Screen brief

In the parts file.

## Content

In the parts file.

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

1. **Head** (1-4): whole title in up to two lines, three under 560 px; number, track, pull request, one word of risk; the named stages (the board's columns without Ideas, To do, Done); who works on it, if someone does.
2. **What waits** (5, 6, 44): one block, the first that fits, else none; down to proposal as the board (`needsList`). Drift shows no block here.

   | Case | Shows |
   |---|---|
   | blocker, round cap, question, look | why, and today's answer controls, with Undo |
   | merge, Codex change | why, and the command with Copy |
   | proposal | its whole sentence, no button |
   | red check: this PC or `prChecks`, also while an agent works | "n of m checks failed", "Open the check" |
   | on hold | what ends it (`after`, `until` or `ask`) and since when; grey bar, one pause sign |
   | not started | the start text with Copy |
   | done | pull request and time, or why it closed without one |

   - "Nothing to do" and "It merges by itself" are gone.
   - Look only: the bottom bar has one sentence with `trickster dashboard --link`, no buttons.
3. **Tabs** (7): Story, Documents, History, with counts.
4. **Formatted text** (8-11): headings, lists, tables, bold, code, `https:` links, for details, documents, long history texts. Page nodes, never an HTML string: HTML stays text; template comments are left out.
5. **Story tab**, in this order:
   - Details, then Pictures (41): one large, back and on, Full size.
   - From other stories (12): checklist lines with `from`; each opens that story's text.
   - Checklist, then Last check (45): one row, opens it on Checks.
   - Codex change (42): files with counts, a file opens its lines. Then Note (43): the latest.
6. **One checklist** (13-17), no "Done when" and "Steps":
   - "n of m done", "the merge waits for n"; in the list's own order while nothing is folded; once lines fold, open first; how many: parts file, "Limits".
   - A ticked line shows its commit, or "ticked by you"; a line in work its agent; a moved line where to.
   - Undo stands on a line ticked since the window opened.
7. **History** (18-22): grouped by day.
   - One switch, "n main points of m", starts on **Main points**: your decisions and answers (stronger, "You decided"), stage changes, verdicts, holds.
   - Everything adds the rest and each agent run with time, tokens and words: `line`, the report's first non-empty line, at most 200 characters, checked on read. Runs from before this version say "no words kept".
   - The same text in a row on a day is one line, "n times since hh:mm". All entries are read, not the newest 50.
8. **Documents** (23, 24): spec, reviews, hand-offs as titles with state and time; branch (Copy) and pull request. State: spec from its agreed fact, review from its verdict, hand-off its first line; else no state.
9. **Reader** (26-30): the document fills the window.
   - A spec is read from this checkout, else from the story's branch, local then `origin/`; else "This spec is not on main yet" with "Open on GitHub". Unreadable: "Try again".
   - A report opened from the board is the same window without a story; `#<id>` of a known story opens it.

### Checks page

10. **GitHub's finished runs are kept** in `<state>/github-runs.json`, a cache; the story store does not change.
    - Read with the open-PR read: at server start, then each 60 s while a page is open. A page request only reads the file.
    - One `gh run list --limit 100`. Running ones are shown, not kept. For a finished run whose id and attempt are not held, one read of its jobs, at most 20 runs a round; the failed lines once a red part.
    - What is kept and which jobs are parts: parts file, "Data rules".
11. **GitHub cannot be read** (no `gh`, not signed in, offline): kept rows stay, "GitHub not read", "last read <time>"; "All green" is not said. No github.com origin: this PC only, no note.
12. **Now** (32, 33): what runs or is red now, this PC and GitHub, main first ("red since <time>"), only here; the group line in Earlier says so. Nothing: one line, "All green".
    - Red now: main, the branch of a story that is not done, or a branch with an open pull request. Any other red row stays in Earlier.
13. **Earlier** (34-37):
    - Groups "Night to <day>" (18:00-08:00) and "<day>" (08:00-18:00), this PC's clock. A story, else a branch, is one row per group; tries less than 8 hours apart stay in one row, in the group of the newest.
    - A try is one check record of this PC, or all GitHub runs of one commit. A cancelled GitHub run is stopped; red wins over "stopped".
    - **The result counts per part**: a part has the result of the newest try, of either source, that ran it to an end. Skipped, reused, stopped or not run is no newer result. One red part makes the row red; a red run always has one. Systems: "Data rules".
    - Red first, then newest; 5 rows, then "n more". 4 groups are read, "Older days" reads 4 more; the header, "n of m passed since <day>", sums all groups read, and grows with Older days.
    - Last line (35): the part that fails most on this PC, among parts with 10 runs or more, over their last 100; it opens the list.
14. **Open row** (39, 40): one at a time, on the last try, failed parts first, "n passed" in one line.
    - The failing test's own lines, with Copy and Full log; a GitHub row has "Open on GitHub" instead. Stop asks once, this PC only.
15. **Reasons in words**: `unapproved` "waits for your yes" with `trickster approve <part>`; `timeout` "Ran out of time after n min" with the rerun command and Full log; `reused green of <sha>` "This code passed before"; none "failed and kept no reason".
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
| E | Checks page with GitHub | 4 |

Split: suggested, one PR a part

Items: parts file. Order: E, A, B, C, D, one by one. A and B use E's `?run=`, B's last check E's kept runs. B's "From other stories" and C need #1192.

## Touches

Read at `ef23761e`; again after #965, #1192 merge.

| Part | Files |
|---|---|
| A | in `dashboard-src/story/`: `Story.jsx`, `Now.jsx`, `Stage.jsx`, `Actions.jsx`, `story.css`; `scripts/dashboard/story-data.js` |
| B | new `dashboard-src/shared/Markdown.jsx`; `scripts/dashboard/markdown.js` (its block reader shared), `dashboard-src/story/Contents.jsx`, `dashboard-src/story/Pictures.jsx`, `dashboard-src/story/Codex.jsx` |
| C | `dashboard-src/story/Contents.jsx`, `dashboard-src/story/Runs.jsx` (goes), `scripts/dashboard/story-data.js`, `scripts/lib/agent-runs.js` (`appendAgentRun` keeps `line`) |
| D | `dashboard-src/story/Docs.jsx`, `scripts/dashboard/documents.js`, `scripts/dashboard/reports.js`, `scripts/dashboard/routes.js`, `scripts/dashboard/server.js` |
| E | in `scripts/dashboard/`: new `github-runs.js`, new `check-days.js`, `prs.js`, `routes.js`, `server.js`, `state-cache.js` (the new file in the signature); `scripts/lib/gh.js`, `scripts/lib/failing-tests.js`, `dashboard-src/checks/` (not Log.jsx, use-log.js) |
| all | built `scripts/dashboard/assets/app.js`, `scripts/dashboard/assets/app.css`; new `docs/changes/1186-story-window-checks.md` |

- `server.js` has 258 of 260 lines: new reads go elsewhere.
- **Old tests** in `test/dashboard/`: `new-story-window` (also `-review`, `-codex`), `new-story-actions`, `new-story-data`, `story-window-look`, `story-spec-text`, `what-changed`, `picture-diff`, `new-checks` (also `-edge`), `check-log-address`, `dashboard-check-log`.
- **Lanes**: dashboard; C and E also lib. **Build items**: 16.
- **In flight**: #965 (same page, `prs.js`) and #1187 (how screens are built) first; #1192 (story fields).

## Alternatives and non-goals

Rejected:

- Read GitHub when the page opens: it waits, and shows nothing offline.
- GitHub runs in the story store: a cache is no story data.
- HTML strings from the server markdown: the pages take none.

## Design probe
Uncovered: other forges; CI history before the first read → Not included
General form: one "what waits" list for board and window; one text node; a check is a try with parts.
Wins: red is never hidden; documents read in place.
Cost: one `gh` call a minute with a page open, one a new run.
Changeability: a new check source writes the same try; a new case is one row of value 2.

## Rollout
No config or migration; older versions ignore the runs file.

## Contract

| New or changed | Shape |
|---|---|
| `GET /api/checks?from=<n>` | read, no key: `now`, `groups` (4), `often`, `github: { readAt, failed }` or none |
| `GET /api/state/story/<id>` | adds what values 2, 6, 7, 8 name; `facts` no longer cut at 50 |
| the spec read | read, no key; only `docs/specs/<name>.md` of the story's branch |
| `/checks?run=` | takes a PC check id or `gh-<run id>`; opens the row that holds it, reading older groups when needed |
| agent row of `<state>/runs.jsonl` | gains `line` |
| addresses `/runs/<id>`, `/story/<id>` | kept |

- Safety: GitHub's names and lines are text; only `https://github.com/` addresses are links; git and `gh` get argument arrays; reads are capped at 200 KB.

## Test plan

`gh` is faked in node.

Journey window-waits (`test/dashboard/window-waits.test.js`):
  1. A green open PR, a question, a hold with `--until`, a red check, a proposal → its one block, never "nothing to do"; the board names the same wait
  2. A look-only browser → no button that changes anything
  3. Red on GitHub only, an agent at work → the red block; a question and a red check → the question
Journey window-read (`test/dashboard/window-read.test.js`):
  1. Details with a table, `<script>`, a `javascript:` link → a table; the rest is text, no link
  2. A spec only on the branch → its text; on no branch → "not on main yet"; a name outside `docs/specs/` → 404
  3. A report from the board → no story head, the arrow closes; `#<id>` opens a known story, an unknown one is text
Journey window-lists (`test/dashboard/window-lists.test.js`):
  1. Open, ticked, moved and `from` lines → the list's own order, open first once lines fold; "the merge waits for n"; a tick by hand and its Undo
  2. 60 entries, five equal holds, one decision → Main points shows the decision and "5 times"; Everything all, with the agent runs
  3. A run with a `line` and an old one without → its words, "no words kept"
Journey checks-history (`test/dashboard/checks-history.test.js`):
  1. A read, a new server, `gh` failing → the same rows, "GitHub not read", no "All green"; no github origin → this PC only
  2. A `gh` that never answers → the page and `/api/checks` still answer
  3. 600 runs, one over 30 days old → 500 kept, that one gone; a broken file → started again
  4. A rerun of a held run → its new result; a job read that fails → read again; a running push on main → in Now
Journey checks-days (`test/dashboard/checks-days.test.js`):
  1. Red then green tries of one story across midnight → one row in "Night to", passed, "2 tries, 1 failed"
  2. Main red, a story red on one of a commit's two workflows → both in Now, not in Earlier; the failing test's lines, no passed line
  3. `unapproved` and `timeout` → the words and commands of value 15
  4. A story red on GitHub, then a PC check that ran only docs green → still red; the story green on this PC → passed
  5. A red branch without story or open pull request → in Earlier, not in Now
  6. 7 stories in a night → 5 rows and "2 more"; tries 7 and 9 hours apart across 18:00 → one group, two groups; a part with 9 runs → never "fails most"
  7. `?run=` of a PC check and of a GitHub run → that row open; Failed leaves out a story that passed in the end; Stop only on this PC, after one question
  8. Only `plan` red, every lane skipped → red, `plan` is its red part
Screens: against the six sheets (rule `feature-spec`), also at 440 and 720 px.

## Critique

Draft read 1 (23-12, at `f5c8f212`, 12 findings and 6 small ones, all taken): parts file, "Draft read 1".

Critic: spec-reviewer 2026-12-23 at a57e9fe8, 8 findings, all taken

- 1: the result counts per part, a red part stays red until a newer try runs it (value 13); systems in "Data rules"; test checks-days 4
- 2: "red now" is defined, any other red row stays in Earlier (value 12); test checks-days 5
- 3: one order for the block, red check after the board's cases, also while an agent works, no drift (value 2); test window-waits 3
- 4: order E, A, B, C, D; `?run=` takes both kinds of id (Contract)
- 5: the agent run keeps `line` (value 7, Touches C); where a document's state comes from (value 8); test window-lists 3
- 6: one run list, a rerun is read again, running ones are not kept (value 10); which jobs are parts ("Data rules"); test checks-history 4
- 7: "Limits" in the parts file; tests checks-days 6 and 7, window-read 3
- 8: mark spec v4, Use cases, User journeys, Compare list

Draft read: ux-reviewer 23-12 at 1a6979ad, no findings (the read before, at e91ffb74: 4, all taken)
Owner: recommended answers, unattended 23-12, values 76dc2103, main fdd08889a

## Status

- 23-12, decided by the user: yes to the six sheets; GitHub checks from the board's source; Runs moves into History (three tabs); History opens on decisions and stages, agent reports folded; no light look on any page; no full page is drawn.
- 23-12: the 8 findings of the critic and the 4 of the second drawing read are taken. After the user's yes, corrections changed four sheets (lists, documents, checks, story); the user said yes to those four too. Nothing is built.
- Next: tests after #1187 and #965 have merged.
