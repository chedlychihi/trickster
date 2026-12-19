<!-- template: spec v4 -->
# Inbox page look (#1017)

Goal: the Inbox reads at a glance: whole titles, what kind each idea is and how old it is, a header that stays, and an idea pane whose
actions look like actions. Dashboard track. A change inside one existing page: the short UX way (draw, critique, improve); the target
comes from the `trickster:ux-reviewer` (rule `ux-references`, sections List and Dashboard page) before any test or build.
Not included: what the keys write (`docs/specs/new-dashboard.md` value 7 stays), the Board's own drawer, a new filter.

## Problem
Before pictures: `docs/pictures/1017/before-inbox-1440.png`, `before-inbox-old-1440.png` (this repo's dashboard, 19-12, 100 ideas).
- Titles end mid-word ("a Codex job is Light's secon…"): the row is one `nowrap` line with a CSS ellipsis, and `titleOf` cuts a
  `short` title at 60 characters with `slice`, not at a word (`dashboard-src/shared/title.js`). The idea pane's heading is cut too.
- Every row's second line says "Your idea": `sourceName` reads `row.by`, and stories filed by hooks and scripts carry `by: "you"`
  (113 Inbox rows here: 109 `you`, 4 `claude`). The line tells nothing; the kind (`feature`, `fix`, `docs`, `chore`, `other`) is not shown.
- The date ("19 Dec") repeats on every row; age, what matters for sorting, has to be worked out.
- The tab counts are plain numbers in the tabs; nothing marks how many wait.
- The four actions read as greyed text boxes; "Looks like #910 …" lines are long links with no way to act on them in place.

## Use cases
- The owner sorts 20 new ideas in one sitting and must see each one's whole subject → Spec value 1
- The owner picks the fixes first → Spec value 2
- The owner spots what has waited longest → Spec value 3
- The owner scrolls far down the list and still switches tab → Spec value 4
- An idea is the same as a story it is shown next to → Spec value 6
- Sorting by source (yours, an agent's, the audit's) → Not included

## User journeys
First and daily:
- open `/inbox`: each row has its kind icon, a two-line title cut at a word, an age pill; the tabs carry count pills. → test: inbox-look
- open an idea: the whole title, four buttons with their keys, similar stories as small cards; "Same as" on a card sorts it. → test: inbox-look
Failure and recovery:
- read-only browser (no key): the buttons and "Same as" are off and the one `[data-why]` line says why. → test: inbox-look
- a kind the page does not know draws the idea icon, never an error. → test: inbox-look
Another person or machine:
- a project with other kinds in `kinds` config sees its own word with the idea icon. → test: inbox-look
Leaving and off:
- the list scrolled to its end: the header and tabs stay in place. → test: inbox-look

## Spec values
1. Titles: a row shows `titleOf(row)` on up to two lines (CSS line clamp), never a CSS ellipsis mid-word. `titleOf` cuts a long
   `short` at a word too (through `cutTitle`), for every page. The idea pane's heading shows the whole `row.title`, wrapped.
2. Kind icon: each row starts with one icon per kind: idea (`other`), feature, fix, docs, chore, retro (title starting `[Retro]` or
   `Weekly retro`, the two titles trickster files). A kind not in the list draws the idea icon. The icon is `aria-hidden`; the kind word
   is in the row's second line.
3. Second line: `<kind word> · #<id>`; the source is added only when it is not the owner's ("found while working", "from the audit").
   The date gives way to an age pill (`Label`): `today`, `<n>d`, `<n>w`; tone `amber` from 7 days; the full date is its `title`.
4. Pinned header: the tools row (tabs, Filter) stays at the top of the list; only the rows scroll. Tab counts are pills (`Label`),
   the New pill `accent` when above 0, the others `muted`.
5. Actions: the four controls stay `Button`s with their `controls.json` rows; To do is `primary`, the others `plain`, each with its key
   in a `kbd` at its right end; Same as… shows `aria-pressed` while its picker is open. Off states stay as today.
6. Similar stories: at most 3 small cards under the actions, each the story's kind icon, `#id`, `cutTitle` title (a link to
   `/story/<id>`), the reason in muted text and a small "Same as" button (new control `idea-same-card`, needs the key) that writes
   the same `duplicate` triage as key 3's picker.
7. Every text a row or card shows is a JSX text node (escaped); no new `dangerouslySetInnerHTML`; no first-project words; each file under
   260 lines.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Row: title, kind, age | 4 |
| B | Header: pinned tools, count pills | 2 |
| C | Idea pane: heading, buttons, similar cards | 4 |
| D | Words and docs | 2 |

Build items. A: `titleOf` word cut (`shared/title.js`); `kindOf(row)` and `ageOf(at, now)` in `inbox/data.js`; two drawn icons
(feature, retro) in `shared/Icon.jsx` `OWN`; the row in `inbox/List.jsx` with its CSS. B: tab pills in `List.jsx`; the sticky tools row
in `inbox.css` (`.inbox-rows` already scrolls inside). C: the whole heading in `Detail.jsx`; `primary` To do and `kbd` hints; the
similar cards; the `idea-same-card` row in `shared/controls.json`. D: `new-dashboard.md` value 7 note; the CHANGELOG line.

## Touches
**Files:** `dashboard-src/inbox/List.jsx`, `Detail.jsx`, `data.js`, `inbox.css`; `dashboard-src/shared/title.js`, `Icon.jsx`,
`controls.json`; the built `scripts/dashboard/assets/app.js` (`npm run build` in `dashboard-src/`, never edited by hand). **Callers of `titleOf`/`cutTitle`:**
every new page (Board cards, story window, Checks) gets the word cut; `scripts/story/short.js` is the rule it matches (Part A of #965).
**Old tests:** `test/journeys/new-inbox.test.js` (hooks `[data-idea]`, `[data-similar]`, `[data-why-similar]` kept),
`test/journeys/new-inbox-edges.test.js`, `test/unit/dashboard-build-rules.test.js` (controls.json rows). **Lanes:** dashboard; normal route.

## Alternatives and non-goals
Fix `by` where hooks file ideas, so the source line tells the truth: a separate fix (owner question 2), not a look change. A kind chip
(coloured word) instead of an icon: wider rows, the story asks for icons. One line titles with a tooltip: the problem itself. A list
virtualiser for 100+ rows: not needed, Show more stays. Non-goals: new kinds, triage rules, the Board's Inbox drawer.

## Design probe
Uncovered: a kind added by a project's config has no icon (value 2: idea icon, its own word); titles in other scripts than Latin cut
at a space they may lack (`cutTitle` falls back to a hard cut).
General form: one kind-to-icon map and one age rule in `data.js`; a new kind is one row.
Wins: the list is read without opening each idea; the similar story is acted on in place.
Cost: two drawn icons, one control row, CSS; no server or data change.
Changeability: the map, the 7-day amber threshold (a constant beside `DAY`).

## Rollout
One PR, parts A to D in order. No config or state format change; no migration.

## Contract
Hooks kept: every `data-` name in `new-inbox.test.js`'s header. New: `[data-kind="<kind>"]` on a row's icon, `[data-age]` on the age pill,
`[data-tab-count]` stays on the pill, `[data-similar-card="<id>"]`, control `idea-same-card`.

## Test plan
Journey inbox-look (`test/journeys/inbox-look.test.js`), the `new-board-sample` helper (a real server, the built page, temp folders with
spaces and non-ASCII letters): a 90-character title cut at a word on two lines, its whole text in the pane heading; rows of kind
`feature`, `fix`, `other` and a `[Retro]` title draw their icons; the age pill reads `today`, `3d`, `3w` and is `amber` from 7 days;
a hook-filed row shows no "Your idea"; tab pills count; the tools row sits outside the scrolling `.inbox-rows` box; a row of an unknown kind (`spike`) draws the idea icon and
its own word;
a similar card's Same as writes one `duplicate` triage and Undo takes it back; read-only: buttons and cards off, one `[data-why]`;
a title with `<b>` shows as text.
Rules (`test/unit/inbox-look-rules.test.js`): `titleOf` word cut for a long `short`, for a word longer than 60; `kindOf` for each kind,
an unknown kind and both retro titles; `ageOf` at 0, 6, 7, 13 and 14 days.

## Critique
(the critic's findings go here, each taken, declined with its reason, or an owner question)

## Status
19-12: draft, before pictures taken. Next: critic, ux-reviewer target, owner Q&A.
