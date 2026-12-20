<!-- template: spec v4 -->
# Inbox page look (#1017)

**Replaced** by `docs/specs/no-inbox-page.md` (#1021): the Inbox page is gone.

Goal: the Inbox reads at a glance: whole titles, what kind each idea is and how old it is, count chips on the tabs, and an idea pane
whose actions look like actions, in the dashboard's panel style (`docs/rules/dashboard-look.md`, "Panel style" and the components
list). Dashboard track. A change inside one existing page: the short UX way (draw, critique, improve); targets by the
`trickster:ux-reviewer`, redrawn in the panel style, confirmed by the owner 19-12 without "Life of the story".
Not included: what the keys write (`docs/specs/new-dashboard.md` value 7 stays), the Board's own drawer, a new filter; the side bar
stays as built (icons, accent dot, amber Board count) and is no target.
Threat model: UI only, escaping only; no new write path (a row's Same as writes the existing triage address).
Targets: `docs/specs/pictures/inbox-look-1.png@61fd9c9`, `-2.png@67cf715` (owner confirmed)
Pictures: -1 the New tab with an idea open and three similar stories, -2 the Old tab in a read-only browser.

## Problem
Before pictures: `docs/pictures/1017/before-inbox-1440.png`, `before-inbox-old-1440.png` (this repo's dashboard, 19-12, 100 ideas,
a read-only browser).
- Titles end mid-word ("a Codex job is Light's secon…"): the row is one `nowrap` line with a CSS ellipsis (`inbox.css:20`), and the
  idea pane's heading the same. `short` is already at most 60 characters (`scripts/story/short.js`) and `cutTitle` cuts at a word.
- Every row's second line is only the source ("Your idea"); the kind (`feature`, `fix`, `docs`, `chore`, `other`) is not shown.
- The date ("19 Dec") repeats on every row; age, what matters for sorting, has to be worked out.
- The tab counts are plain numbers in the tabs; the page is two bare columns, not the dashboard's bordered panels.
- The four actions read as greyed boxes in the pictures: that is the read-only state (no key). With a key they are plain buttons with
  no lead action; "Looks like #910 …" lines are long links with no state and no way to act on them in place.

## Use cases
- The owner sorts 20 new ideas in one sitting and must see each one's whole subject → Spec value 1
- The owner picks the fixes first → Spec value 2
- The owner spots what has waited longest → Spec value 3
- The owner sees how many ideas wait in each tab → Spec value 4
- An idea is the same as a story it is shown next to, and that story's stage matters → Spec value 6
- The pane repeats the title as its body → Spec value 8
- Sorting by source (yours, an agent's, the audit's) → Not included

## User journeys
First and daily:
- open `/inbox`: the list panel's header counts the tab; each row has its kind icon, a two-line title, kind, number and source, an
  age chip over the date; the tabs carry count chips. → test: inbox-look
- open an idea: its head line, the whole title, four buttons with their keys, "Looks like" rows with stage and Same as. → test: inbox-look
Failure and recovery:
- read-only browser (no key): the buttons and every Same as are off and the one `[data-why]` line says why. → test: inbox-look
- a kind the page does not know, or none, draws the idea icon; a bad `addedAt` shows no age chip. → test: inbox-look
Another person or machine:
- a project with other kinds in its config sees its own word with the idea icon. → test: inbox-look
Leaving and off:
- Undo after a row's Same as brings the idea back. → test: inbox-look

## Spec values
1. Titles: a row shows the story's `short`, else the whole `row.title` (owner 20-12; no 60-character cut) on up to two lines with a CSS line clamp (class `inbox-clamp`), never a `nowrap`
   ellipsis; a word longer than the row breaks anywhere inside the clamp. Today's `title` tooltips stay on the row title and the Home
   chips. The idea pane's heading shows the whole `row.title`, wrapped; a word longer than the pane breaks anywhere.
2. Kind icon: each row starts with `ideaKind(row)`'s icon in a small bordered tile (the selected row's tile tinted), from one map in
   `inbox/data.js`:

   | Kind | Drawing | From |
   |---|---|---|
   | `other` (word "Idea") | light bulb | `Icon.jsx` `OWN` |
   | `feature` | star | `Icon.jsx` `OWN` |
   | `fix` | wrench | sprite `wrench` |
   | `docs` | page | sprite `file` |
   | `chore` | checked box | `Icon.jsx` `OWN` |
   | retro: title starting `[Retro]` or `Weekly retro` (by title, owner 19-12; no new kind; word "Retro") | circular arrow | `Icon.jsx` `OWN` |
   | anything else (`list`, `session-problems`, a project's kind, none) | light bulb (the map's fallback) | `Icon.jsx` `OWN` |

   The kind word is the capitalised kind, a project's own kind as written (`spike`). An icon, not the `kinds.json` kind chip: a
   fixed-width tile keeps the titles aligned. The icon is `aria-hidden`; the row's icon carries `[data-kind="<kind>"]`.
3. Second line: `<kind word> · #<id> · <source>`, the source always shown ("Your idea", "Found while working", "From the audit", as
   `sourceName` today). The Old tab adds the home as a chip ("Home: <title>" or "Home: None") and the "small, can go at once" green
   chip, wrapping under the line. At the row's right: an age chip (`Label`, `[data-age]`) over the date (`dayOf`, muted).
   The date is from `addedAt || touchedAt` too; an unreadable one shows no date, never "Invalid Date" (row and pane head).
   `ageOf(row, state.now)` from `addedAt || touchedAt`: `today` under 24 h, `<n>d` under 14 days, `<n>w` from 14 days; an invalid or
   future time shows no chip. Tone `amber` from 7 days (owner, 19-12), else `muted`. The Filter keeps its words.
4. List panel: a bordered panel with a section header (tinted inbox icon tile, the tab's title "Ideas to sort", "Ideas for later" or
   "Old ideas", the tab's count big at the right, amber). Under it the tabs with count chips (`Label`, `[data-tab-count]` kept), the
   pressed tab's chip `accent`, the others `muted`; Filter at the right. Rows have a hairline between them and scroll inside the panel;
   "Show more <n>" is the panel's foot.
5. Idea pane: a bordered panel. Head line: the kind icon tile, the kind word, the story number chip `#<id>`; at the right
   `<source> · <date>` and the age chip. Then the heading (value 1), in the Old tab the home and quick-win chips, then the body
   (value 8). Sections with a header each (icon and title, hairline above): "What happens with it?" with the key hint at the right;
   "Looks like" with a count chip (value 6); "Add to a bigger story" with the chosen home at the right (as today).
   Actions (a design choice): To do is the `primary` `Button` with its sub-label (`under <home>` or "pick a bigger story"), the others
   `plain`, each with its key in a `kbd` at its right end. Same as… shows `aria-pressed` while its picker is open: `Button` gains a
   `pressed` prop (it passes no aria state today). Off states stay.
6. Looks like: the `similar` list as rows (`[data-similar="<id>"]` with `[data-why-similar]` kept), each a step row as
   `dashboard-look.md` lists it: the story's stage circle (`Glyph`), the story number chip, the `titleOf` title (a link to
   `/story/<id>`), the reason muted under it; at the right a stage chip (`Label` tone `stage-<stage>`, the Board's stage word) and a
   small (32px high) "Same as" button, control `idea-same-card` (`POST /api/inbox/<id>/triage`, key), writing the same `duplicate`
   triage as key 3's picker. It is off while a write for this idea is pending. The rows hide while the picker is open; the whole
   Looks like section hides when the list is empty.
7. Every text a row or panel shows is a JSX text node (escaped); no new `dangerouslySetInnerHTML`; no first-project words; each file
   under 260 lines.
8. Pane body: the body (`details`, else `about`) shows only when it differs from the title (trimmed, a trailing "…" or "..."
   ignored); else the "No more detail was written down yet." line.
9. Kept, inside the panels: the loading skeleton, the empty and no-match texts, the held ghost row, the failure line, the read-only
   and lost-connection lines, the Undo toast, the Same as picker and the bigger-story list; each keeps its behaviour and hooks.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Row: tile, clamp, lines, age | 4 |
| B | List panel: header, tabs, foot | 3 |
| C | Idea pane: head, sections, buttons, Looks like | 4 |
| D | Words and docs | 3 |

Build items. A: `ideaKind` and `ageOf` in `inbox/data.js`; four kind drawings (bulb, star, checked box, circular arrow) in
`shared/Icon.jsx` `OWN`; the row in `inbox/List.jsx`; its CSS in `inbox.css` (tile, clamp, chips). B: the panel's section header with
the tab title and big count; tab count chips; the "Show more" foot. C: the head line, heading, Old chips and body rule (value 8) in
`Detail.jsx`; section headers use `shared/Head.jsx` (do not edit it), laid out by `inbox.css`, the big amber count in `action` with `boxed="amber"`; new icons only `inbox`, `link`, `flag`; `primary` To do, `kbd` hints and `Button`'s
`pressed`; the Looks like rows and the `idea-same-card` row in `shared/controls.json`. D: `new-dashboard.md` value 7 note;
`docs/rules/dashboard-look.md` (the kind tile, the age chip and the section header, where they now live in code); the CHANGELOG line.

## Touches
**Files:** `dashboard-src/inbox/List.jsx`, `Detail.jsx`, `data.js`, `inbox.css`; `dashboard-src/shared/Icon.jsx`, `Button.jsx`
(`pressed`), `controls.json`; `docs/rules/dashboard-look.md` (components list); the built `scripts/dashboard/assets/app.js` (`npm run build` in `dashboard-src/`, never edited by hand).
Reuse: `shared/Head.jsx`, `Label`, `Icon`/`Glyph`, `Button`, `titleOf`/`cutTitle`, `sourceName`, `dayOf`; the step row and section header of
`dashboard-look.md`. **Old tests:** `test/journeys/new-inbox.test.js` (hooks `[data-idea]`, `[data-similar]`, `[data-why-similar]`,
`[data-tab-count]`, `[data-inbox-filter="mine"]` kept), `test/journeys/new-inbox-edges.test.js`, `test/unit/dashboard-build-rules.test.js`
(controls.json rows). **Lanes:** dashboard; normal route.

## Alternatives and non-goals
Fix `by` where hooks and scripts file ideas, so the source tells the truth: out of scope. A word cut in `titleOf`: not needed, `short`
is capped and `cutTitle` already cuts at a word. The kind chip instead of an icon: value 2. Similar stories as cards: redrawn as step
rows (owner 19-12). "Life of the story" in the pane: dropped by the owner (19-12). One-line titles with a tooltip: the problem itself.
A list virtualiser: not needed, Show more stays. Non-goals: new kinds, triage rules, the Board's drawer; old hook-filed titles already
stored cut with "..." or "…" stay cut (no data repair).

## Design probe
Uncovered: a project's own kind has no icon (value 2: the bulb, its own word); titles in scripts without spaces clamp by the browser.
General form: one kind-to-icon map and one age rule in `data.js`; a new kind is one row.
Wins: the list is read without opening each idea; the similar story's stage is seen and acted on in place.
Cost: eight small drawings, one control row, one `Button` prop, CSS; no server or data change.
Changeability: the map, the amber threshold (a constant beside `DAY`).

## Rollout
One PR, parts A to D in order. No config or state format change; no migration.

## Contract
Hooks kept: every `data-` name in `new-inbox.test.js`'s header. New: `[data-kind="<kind>"]` on a row's icon, `[data-age]` on the age
chip, class `inbox-clamp`, control `idea-same-card`, `Button`'s `pressed`.

## Test plan
Journey inbox-look (`test/journeys/inbox-look.test.js`), the `new-board-sample` helper (a real server, the page built by `npm run build`
in `dashboard-src/` before the test, temp folders with spaces and non-ASCII letters); it reads hooks only:
- a 90-character title: the row's title has class `inbox-clamp`, the pane heading holds the full text; an RTL title and a CJK title
  with no spaces render whole;
- rows of kind `feature`, `fix`, `other`, `list`, an empty kind and a `[Retro]` title carry `[data-kind]` per the map; the same in
  the Old tab, with the Home and quick-win chips;
- `[data-age]` reads `today`, `3d`, `3w`, its tone `amber` from 7 days; an invalid `addedAt` has no `[data-age]`; the date stays;
- a `by: "you"` row says "Your idea", a `claude` row "Found while working"; Filter and search still filter;
- the panel header's count equals the tab's `[data-tab-count]`; keys 1 to 4 still sort; Same as… has `aria-pressed="true"` with its
  picker open and the Looks like rows hidden;
- a Looks like row shows its stage chip; its Same as writes one `duplicate` triage, is off while it is pending, and Undo takes it back;
- read-only (the Old tab): buttons and every Same as off, one `[data-why]`; a title with `<b>` shows as text;
- an idea whose `about` equals its title (with a trailing "…") shows the no-detail line, one with other `details` shows them;
- a row title of one 120-letter word stays inside the clamp; the row title and Home chips keep their `title`; an unreadable
  `addedAt` and `touchedAt` show no date and no "Invalid Date" anywhere; an idea with no similar stories has no Looks like section;
- kept inside the panels: the skeleton while loading, the empty and no-match texts, a held ghost row, a refusal's `[data-reason]`,
  the read-only `[data-why]`, the Undo toast, the Same as picker and the bigger-story list.
Rules (`test/unit/inbox-look-rules.test.js`): `ideaKind` for each kind, an unknown kind, none and both retro titles; `ageOf` at
0 h, 23 h, 6, 7, 13 and 14 days, an invalid and a future time, `touchedAt` when `addedAt` is missing.

## Critique
Critic at dc5f657f, 8 findings:
- 1 taken: no `titleOf` change; the cause is the `nowrap` ellipsis (value 1, Touches, rules test). Changed by the owner 20-12: the row drops `titleOf` (value 1).
- 2 taken: the pinned tools row already holds; value 4 is the list panel and its count chips.
- 3 taken: greyed buttons are the read-only state (Problem); primary and `kbd` are a design choice; `Button.jsx` gains `pressed`.
- 4 taken: icon table with its fallback, `ideaKind`, why an icon, `ageOf` defined, `list` and `session-problems` draw the idea icon.
- 5 taken, then changed by the owner's target (94aa552a): the source is always shown and the Filter keeps its words; the `by` fix
  stays out of scope.
- 6 taken: Old tab chips kept, clamp proved by class, the similar rows hide with the picker and keep `[data-similar]`, off while
  pending, no cap, `idea-same-card` has the `<id>` address; cards became step rows in the confirmed target.
- 7 taken: tests read hooks only; search, filter, Old tab, keys, Undo, empty kind, invalid `addedAt`, RTL and CJK added; build
  before the test; threat model line.
- 8 decided by the owner (19-12): amber from 7 days.
Draft read: ux-reviewer 19-12 at f2d3c787, approved with 5 fixes, all taken: side bar no target; long words break in the clamp and the
tooltips stay (value 1); the date never "Invalid Date" (value 3); the keep-list (value 9) and Looks like hidden when empty (value 6);
`dashboard-look.md` in Touches and part D.
Owner: agreed 19-12, values e8ec5195, main 220c13354

## Status
19-12: draft, before pictures taken; critic's 8 findings answered (7 taken, 1 owner question). Owner Q&A 19-12: age chip amber from
7 days; retro rows by title (`[Retro]…`, `Weekly retro`). First target (11499b2e) rejected; redrawn in the panel style, confirmed
without "Life of the story" at 94aa552a; the spec values follow those pictures. 19-12 tests first: this commit.
20-12 part B (#1083) tests first: this commit (header through `shared/Head.jsx`, "Show more" outside the scrolling rows).
