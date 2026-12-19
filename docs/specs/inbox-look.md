<!-- template: spec v4 -->
# Inbox page look (#1017)

Goal: the Inbox reads at a glance: whole titles, what kind each idea is and how old it is, count chips on the tabs, and an idea pane
whose actions look like actions. Dashboard track. A change inside one existing page: the short UX way (draw, critique, improve); the
target comes from the `trickster:ux-reviewer` (rule `ux-references`, sections List and Dashboard page) before any test or build.
Not included: what the keys write (`docs/specs/new-dashboard.md` value 7 stays), the Board's own drawer, a new filter.
Threat model: UI only, escaping only; no new write path (the card's Same as writes the existing triage address).
Targets: `docs/specs/pictures/inbox-look-1.png` (list and idea pane) and `inbox-look-2.png` (Same as picker open), ux-reviewer at 11499b2e.

## Problem
Before pictures: `docs/pictures/1017/before-inbox-1440.png`, `before-inbox-old-1440.png` (this repo's dashboard, 19-12, 100 ideas,
a read-only browser).
- Titles end mid-word ("a Codex job is Light's secon…"): the row is one `nowrap` line with a CSS ellipsis (`inbox.css:20`), and the
  idea pane's heading the same. `short` is already at most 60 characters (`scripts/story/short.js`) and `cutTitle` cuts at a word.
- Every row's second line says "Your idea": `sourceName` reads `row.by`, and stories filed by hooks and scripts carry `by: "you"`
  (113 Inbox rows here: 109 `you`, 4 `claude`). The line tells nothing; the kind (`feature`, `fix`, `docs`, `chore`, `other`) is not shown.
- The date ("19 Dec") repeats on every row; age, what matters for sorting, has to be worked out.
- The tab counts are plain numbers in the tabs; nothing marks how many wait.
- The four actions read as greyed boxes in the pictures: that is the read-only state (no key). With a key they are plain buttons with
  no lead action; "Looks like #910 …" lines are long links with no way to act on them in place.

## Use cases
- The owner sorts 20 new ideas in one sitting and must see each one's whole subject → Spec value 1
- The owner picks the fixes first → Spec value 2
- The owner spots what has waited longest → Spec value 3
- The owner sees how many ideas wait in each tab → Spec value 4
- An idea is the same as a story it is shown next to → Spec value 6
- The pane repeats the title as its body → Spec value 8
- Sorting by source (yours, an agent's, the audit's) → Not included

## User journeys
First and daily:
- open `/inbox`: each row has its kind icon, a two-line title, an age chip; the tabs carry count chips. → test: inbox-look
- open an idea: the whole title, four buttons with their keys, similar stories as small cards; "Same as" on a card sorts it. → test: inbox-look
Failure and recovery:
- read-only browser (no key): the buttons and "Same as" are off and the one `[data-why]` line says why. → test: inbox-look
- a kind the page does not know, or none, draws the idea icon; a bad `addedAt` shows no age chip. → test: inbox-look
Another person or machine:
- a project with other kinds in its config sees its own word with the idea icon. → test: inbox-look
Leaving and off:
- Undo after a card's Same as brings the idea back. → test: inbox-look

## Spec values
1. Titles: a row shows `titleOf(row)` (unchanged) on up to two lines with a CSS line clamp (class `inbox-clamp`), never a `nowrap`
   ellipsis. The idea pane's heading shows the whole `row.title`, wrapped.
2. Kind icon: each row starts with `ideaKind(row)`'s icon, from one map in `inbox/data.js`:

   | Kind | Icon |
   |---|---|
   | `other` (idea) | `spark` (sprite) |
   | `fix` | `wrench` (sprite) |
   | `docs` | `file` (sprite) |
   | `chore` | `dots` (sprite) |
   | `feature` | drawn in `Icon.jsx` `OWN` |
   | retro: title starting `[Retro]` or `Weekly retro` (by title, owner 19-12; no new kind) | drawn in `Icon.jsx` `OWN` |
   | anything else (`list`, `session-problems`, a project's kind, none) | `spark` (the map's fallback) |

   An icon, not the `kinds.json` kind chip: a fixed-width mark keeps the titles aligned and the row short; the word is on line two.
   The icon is `aria-hidden`; the row's icon carries `[data-kind="<kind>"]`.
3. Second line: `<kind word> · #<id>`, then the source only when `by` is neither `you` nor `owner` ("found while working", "from the
   audit"). The Old tab keeps ". Home: …" and the "small, can go at once" chip on that line. The Filter's "Your ideas" reads
   "Yours or unknown". The date gives way to an age chip (`Label`, 4px radius as every chip, `[data-age]`): `ageOf(row, state.now)` from `addedAt || touchedAt`:
   `today` under 24 h, `<n>d` under 14 days, `<n>w` from 14 days; an invalid or future time shows no chip. Tone `amber` from 7 days
   (owner, 19-12), else `muted`; the full date is its `title`. The idea pane's meta line reads `#id · kind · age`.
4. Count chips: the tab counts become `Label`s (`[data-tab-count]` kept), New `accent` when above 0, the others `muted`. The tools row
   already stays while the rows scroll (`inbox.css:5,17`); unchanged.
5. Actions (a design choice): To do is the `primary` `Button`, the others `plain`, each with its key in a `kbd` at its right end; To do keeps its sub-label (`under <home>` or "pick a bigger story"). Same
   as… shows `aria-pressed` while its picker is open: `Button` gains a `pressed` prop (it passes no aria state today). Off states stay.
6. Similar stories: the `similar` list as small cards (`[data-similar="<id>"]` with `[data-why-similar]` kept, plus
   `[data-similar-card]`): the story's kind icon, `#id`, `titleOf` title (a link to `/story/<id>`), the reason muted, and a small (32px high) "Same
   as" button, control `idea-same-card` (`POST /api/inbox/<id>/triage`, key), writing the same `duplicate` triage as key 3's picker.
   It is off while a write for this idea is pending. The cards hide while the picker is open.
7. Every text a row or card shows is a JSX text node (escaped); no new `dangerouslySetInnerHTML`; no first-project words; each file under
   260 lines.
8. Pane body: the idea pane shows the body (`details`, else `about`) only when it differs from the title (trimmed, a trailing "…" or
   "..." ignored); else the "No more detail was written down yet." line.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Row: clamp, kind, age | 4 |
| B | Tab count chips | 1 |
| C | Idea pane: heading, buttons, similar cards | 4 |
| D | Words and docs | 2 |

Build items. A: `ideaKind` and `ageOf` in `inbox/data.js`; two drawn icons (feature, retro) in `shared/Icon.jsx` `OWN`; the row and the
Filter word in `inbox/List.jsx`; the clamp in `inbox.css`. B: tab chips in `List.jsx`. C: the whole heading, meta line and body rule (value 8) in
`Detail.jsx`; `primary` To do, `kbd` hints and `Button`'s `pressed`; the similar cards; the `idea-same-card` row in
`shared/controls.json`. D: `new-dashboard.md` value 7 note; the CHANGELOG line.

## Touches
**Files:** `dashboard-src/inbox/List.jsx`, `Detail.jsx`, `data.js`, `inbox.css`; `dashboard-src/shared/Icon.jsx`, `Button.jsx`
(`pressed`), `controls.json`; the built `scripts/dashboard/assets/app.js` (`npm run build` in `dashboard-src/`, never edited by hand).
**Old tests:** `test/journeys/new-inbox.test.js` (hooks `[data-idea]`, `[data-similar]`, `[data-why-similar]`, `[data-tab-count]`,
`[data-inbox-filter="mine"]` kept), `test/journeys/new-inbox-edges.test.js`, `test/unit/dashboard-build-rules.test.js` (controls.json
rows). **Lanes:** dashboard; normal route.

## Alternatives and non-goals
Fix `by` where hooks and scripts file ideas, so the source tells the truth: out of scope, a non-goal here. A word cut in `titleOf`: not
needed, `short` is capped and `cutTitle` already cuts at a word. The kind chip instead of an icon: value 2. One-line titles with a
tooltip: the problem itself. A list virtualiser: not needed, Show more stays. Non-goals: new kinds, triage rules, the Board's drawer; old hook-filed
titles already stored cut with "..." or "…" stay cut (no data repair).

## Design probe
Uncovered: a project's own kind has no icon (value 2: the idea icon, its own word); titles in scripts without spaces clamp by the
browser, not cut by us.
General form: one kind-to-icon map and one age rule in `data.js`; a new kind is one row.
Wins: the list is read without opening each idea; the similar story is acted on in place.
Cost: two drawn icons, one control row, one `Button` prop, CSS; no server or data change.
Changeability: the map, the amber threshold (a constant beside `DAY`).

## Rollout
One PR, parts A to D in order. No config or state format change; no migration.

## Contract
Hooks kept: every `data-` name in `new-inbox.test.js`'s header. New: `[data-kind="<kind>"]` on a row's icon, `[data-age]` on the age chip,
`[data-similar-card]`, class `inbox-clamp`, control `idea-same-card`, `Button`'s `pressed`.

## Test plan
Journey inbox-look (`test/journeys/inbox-look.test.js`), the `new-board-sample` helper (a real server, the page built by `npm run build`
in `dashboard-src/` before the test, temp folders with spaces and non-ASCII letters); it reads hooks only:
- a 90-character title: the row's title has class `inbox-clamp`, the pane heading holds the full text; an RTL title and a CJK title
  with no spaces render whole;
- rows of kind `feature`, `fix`, `other`, `list`, an empty kind and a `[Retro]` title carry `[data-kind]` per the map; the same in
  the Old tab, with ". Home: …" and the quick-win chip kept;
- `[data-age]` reads `today`, `3d`, `3w`, its tone `amber` from 7 days; an invalid `addedAt` has no `[data-age]`;
- a `by: "you"` row has no source words; a `claude` row says "found while working"; Filter "Yours or unknown" and search still filter;
- tab chips count; keys 1 to 4 still sort; Same as… has `aria-pressed="true"` with its picker open and the cards hidden;
- a card's Same as writes one `duplicate` triage, is off while it is pending, and Undo takes it back;
- read-only: buttons and cards off, one `[data-why]`; a title with `<b>` shows as text;
- an idea whose `about` equals its title (with a trailing "…") shows the no-detail line, one with other `details` shows them.
Rules (`test/unit/inbox-look-rules.test.js`): `ideaKind` for each kind, an unknown kind, none and both retro titles; `ageOf` at
0 h, 23 h, 6, 7, 13 and 14 days, an invalid and a future time, `touchedAt` when `addedAt` is missing.

## Critique
Critic at dc5f657f, 8 findings:
- 1 taken: no `titleOf` change; the cause is the `nowrap` ellipsis (value 1, Touches, rules test).
- 2 taken: the pinned tools row already holds; value 4 is the count chips only.
- 3 taken: greyed buttons are the read-only state (Problem); primary and `kbd` are a design choice; `Button.jsx` gains `pressed`.
- 4 taken: icon table with its fallback, `ideaKind`, why an icon, `ageOf` defined, `list` and `session-problems` draw the idea icon.
- 5 taken: no source for `you`/`owner`, Filter "Yours or unknown", pane meta `#id · kind · age`; the `by` fix is a non-goal.
- 6 taken: Old tab line kept, clamp proved by class, cards hide with the picker and keep `[data-similar]`, off while pending, no cap,
  `idea-same-card` has the `<id>` address.
- 7 taken: tests read hooks only; search, filter, Old tab, keys, Undo, empty kind, invalid `addedAt`, RTL and CJK added; build
  before the test; threat model line.
- 8 decided by the owner (19-12): amber from 7 days.

## Status
19-12: draft, before pictures taken; critic's 8 findings answered (7 taken, 1 owner question).
Target pictures `docs/specs/pictures/inbox-look-1.png`, `-2.png` (ux-reviewer, 11499b2e). Owner Q&A 19-12: age chip amber from
7 days; retro rows by title (`[Retro]…`, `Weekly retro`). Target notes folded in: chip wording, 32px card button, To do sub-label,
value 8 (body only when it differs from the title), old cut titles a non-goal. Next: spec-ready, tests first.
