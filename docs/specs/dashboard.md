<!-- template: spec -->
# Dashboard: the reference dashboard's core screens and behaviour, in five parts (story #31, owner re-spec 24-11)

Feature: the dashboard looks and behaves like the reference dashboard (the first project's, live, read only), project
neutral, dark only (the owner dropped the light theme on 24-11).
Goal: the dashboard was never ported (the reference: about 119 files; trickster's: 15). Port its modules and CSS in five
shared-first parts, each with its own spec values, tests-first commit and side-by-side real run before merge.
Who: the owner and collaborators, all day, from the Board.
Flow: five PRs, in this order (each part's section below holds its exact values when its card starts):
  1. Tokens, icons, shell, dark only (story #59): the spec values below.
  2. Data layer and live layer: server-sent events swap only the changed parts; the open dialog is kept; a reconnect
     banner; toasts with Undo.
  3. Board head, cards, filters (story #5's branch 96b14f9 is its input).
  4. Story panel actions.
  5. Checks and Runs pages.
Approach: port the reference's modules and CSS (docs/parity.md "Port order"), project words removed, adapted to pages
  the server draws (escaping in one place, no build, no dependency) plus server-sent events. Project-only parts
  (release, games, chat service, coverage) are extension pages, never core.
Who can do what: unchanged; every POST keeps the start token, Host and Origin checks.
Created / changed: part 1 stores nothing; it adds `dashboard.theme` to the config (a map).
Ends / cleanup: none.
Settings: `dashboard.theme` (part 1); part 3 adds the card options of story #16.
Notifications: toasts with Undo (part 2).
Touches (part 1): `scripts/dashboard/tokens.js` (new), `scripts/dashboard/stages.js` (new), `scripts/dashboard/html.js`
  (icons, `colourOf`), `scripts/dashboard/shell.js`, `scripts/dashboard/assets/look.css`, `scripts/lib/config.js` (the
  `dashboard.theme` schema), `README.md` (the config key), the spec's `## Status`.
Reuse: `esc`, `icon`, `colourOf` in html.js and `shell()` stay the one place pages are drawn; `lookup`-style own-key
  checks as in `scripts/story/stages.js`; the config schema's `map` type (as `runtime.docsMap`); `plural` for the head line.
Not included (part 1): a light theme (dropped, not postponed); the Board head, cards and filters; live updates; panel
  actions; Checks and Runs pages; the reference's project-only icons and pages.
Open questions: none.

## The whole agreed spec (owner Q&A, 3 rounds, 24-11)

- Board: Needs you rows with Open and Answer inline. Running now as the reference: a row per check (story chip, stage
  graph, time against the usual, Stop with one confirm), the agents and the Codex jobs with a role colour, and the head
  line "N agents working, M checks running". The last 5 runs (story chip and title, check dots, status, duration,
  age, Log). The reference cards: stage id pill and glyph, kind chip, coloured tags, parent chip, sub-story bar, task
  bar, "you" badge and edge, PR and check dots, a Before/After thumbnail. Head: filters All / Mine / Codex, Area,
  Batch, group by main story, counts, the keyboard shortcuts.
- Story panel: answer, tick tasks and steps, note (with Undo); an Edit dialog; move stage (with Undo); parent and
  sub-stories; labelled Before/After pictures; the Codex card and job state; the last check.
- Checks: the running strip and "Start a check", the ship queue in merge order, a per-PR gates/lanes graph with
  Re-run, tabs (open branches, branches, history, problems). Runs: by day, tabs by kind, a run's lanes with Log.
- Look: the reference palette, status colours, stage glyphs, its icons, the phone top bar; every token overridable
  by a project theme. Dark only.
- Live: the server builds the HTML; server-sent events swap only the changed parts (a card, the Running now strip);
  the open dialog and the typed text survive; a banner when the connection drops; toasts with Undo.
- The Today page goes: its content moves into the head (the hand-off and plan as folded head lines; Done today is
  dropped). The Blocker: prefix stays.
- Each card names the reference files to port and carries its "after" picture; each build gets a side-by-side real run
  against the reference before merge.

## Spec values (part 1)

### Colour tokens

Names and values below are the dark palette of the reference. `look.css` defines each one in `:root` as
`--<name>:<value>` (so the stylesheet is the one place a colour lives); `tokens.js` exports `TOKENS`, the same map
(names without `--`), which the tests and the theme check read. The existing names and values stay.

| Group | Tokens |
|---|---|
| Surface | `bg #0f1011`, `panel #151617`, `card #1b1c1e`, `card-h #222326`, `line #26272a`, `line2 #2e3034` |
| Text | `text #e6e6e8`, `muted #8a8f98`, `faint #5c616b` |
| Signals | `accent #7b8cff`, `you #f2994a`, `green #4cb782`, `red #eb5757`, `amber #f2c94c`, `blue #5e9bf5`, `violet #a78bfa` |
| Status soft / line / ink | `green-soft #13261c`, `green-line #1f4a30`, `green-ink #a7e3c4`; `yellow-soft #2a2412`, `yellow-line #5b4b19`, `yellow-ink #f5dc8f`; `red-soft #33191a`, `red-line #5e2629`, `red-ink #f6b4b4`; `accent-soft #1e2236`, `accent-line #3a4270`, `accent-ink #d6dbff` |
| Type | `mono` = `"JetBrains Mono", ui-monospace, "Cascadia Mono", Consolas, monospace` |
| Space, shape | `s1 4px`, `s2 8px`, `s3 12px`, `s4 16px`, `s5 24px`, `s6 32px`; `radius 10px` |
| Stage | `stage-<id>`, `stage-<id>-soft`, `stage-<id>-ink` for every core stage (next section), from `STAGE_MARKS` |

Dark only: `look.css` keeps `color-scheme:dark` and has no `data-theme="light"` rule and no `prefers-color-scheme: light`.

### Stage marks and glyphs

`stages.js` exports `STAGE_MARKS` (stage id: `{ colour, glyph, soft, ink }`), `stageMark(stage)` (an unknown stage: the
extension colour `#38bdf8`, glyph `◍`, soft `#16303d`, ink `#8fd3f5`) and `stageGlyph(stage)` (a 16 px inline SVG,
class `stage-glyph`, `aria-hidden`; nothing user-given is written into it). `html.js` `colourOf` reads
`stageMark(stage).colour`, so the Board, stepper and pipeline take the reference colours (Tests now has Building's
blue, Done the reference grey). Values (colour, glyph, soft, ink):

| Stage | Colour | Glyph | Soft | Ink |
|---|---|---|---|---|
| inbox | `#8a8f98` | ◌ | `#232427` | `#a3a8b0` |
| todo | `#b4bac4` | ○ | `#2a2c31` | `#c9ced6` |
| spec | `#a78bfa` | ◔ | `#2b2545` | `#c4b5fd` |
| tests | `#5e9bf5` | ◑ | `#1d2b40` | `#9cc2ff` |
| building | `#5e9bf5` | ◑ | `#1d2b40` | `#9cc2ff` |
| checks | `#e5b84a` | ◕ | `#3a3220` | `#f2d98c` |
| look | `#f2994a` | ◉ | `#3d2a1a` | `#f8b67a` |
| merge | `#2dd4bf` | ● | `#173532` | `#7ee8d9` |
| hold | `#5c616b` | Ⅱ | `#1f2022` | `#7d828b` |
| done | `#8a8f98` | ✔ | `#1f2022` | `#7d828b` |

### Icons

`html.js` exports `ICON_NAMES` (the list below) and `icon(name, size = 16)`: a 24 px line icon (stroke 2, round ends)
in the text's colour. The name is looked up by own key only (`constructor`, `__proto__` draw an empty box, like any
unknown name); the size is used only when it is a finite number from 8 to 64, else 16; neither is written into the
page as given. The names: the 16 trickster has (`board list sun shield clock play file alert user pr branch search
plus check x layers`) and 28 ported with the reference's drawings: `flag book route refresh stop down right arrow out
merge spark question repeat undo copy cal up dn eye eyeoff pencil terminal pointer menu square checked moon stopc`.
The reference's project-only icons (trophy, music, gavel, cart, wallet, rocket, game, phone, ticket, key, server, star,
users, mega, home, monitor) are not ported.

### The shell

- Sidebar, two groups. Main: Board `/`, To-do list `/todo`, Running now `/running` (it leaves when its content moves into
  the head in part 3), then the Codex inbox when Codex is on. More: a
  `<details class="more" open><summary>More</summary>` holding Checks `/checks`, Runs `/runs`, then the extension
  pages. The page being shown is `class="nav on"`, in whichever group. There is no Today page: `/today` answers 404 (its
  hand-off and plan become folded head lines in part 3).
- The head: the title, the project, the owner line, then `<span data-head-line>` reading "N agents working · M checks
  running" (`plural`; both counts always shown, M is 0 until part 2 reads running checks), then `+ Idea`.
- A phone (`@media (max-width:640px)`): `.side` becomes one scrolling row with `flex-direction:row`, the brand and every
  entry in it, the search box and the More heading hidden, the More group's entries flattened into the row.
- Project theme: `dashboard.theme` in `trickster.config.json` is a map of token name to value; the shell writes
  `<style data-theme>:root{--accent:#ff0000}</style>` after the stylesheet link, so a project theme overrides any token
  (stage tokens too). `tokens.js` exports `themeCss(theme)`: only known token names with safe values (letters, digits,
  `# % . , ( ) " '`, space and `-`, up to 200 characters; never `;`, braces, `<`, `>`, `\` or `/`), else nothing for that
  entry. The config check refuses an unknown name or an unsafe value, naming `dashboard.theme.<name>`. No theme: no
  `<style data-theme>`.

## Spec values (part 2: data layer and live layer, story #70, owner Q&A 25-11)

Touches (part 2): `scripts/dashboard/server.js` (`GET /api/events`, `GET /api/part/<name>`, the stage-move undo),
  `scripts/dashboard/data.js` (the signature), new `scripts/dashboard/parts.js` (each part's id and drawer),
  `scripts/dashboard/board.js` and `shell.js` (`data-part` on each part), `scripts/dashboard/assets/client.js` (the
  live client, toast host), `assets/look.css` (banner, hint, toast). Reference files: `dashboard-app.js` (`toast`,
  `undoable`, `live`, `events`, the `preserved` guards), `server.js:402-427` (`events`/`push`/`tick`).

- Events: `GET /api/events` is a `text/event-stream`. The server checks the signature (data.js `versionOf` plus the
  running-check file) every 1 s and sends `event: changed` with `data: {"parts":["<id>",…],"version":"<v>"}` naming
  only the parts whose data changed; a `: ping` comment every 15 s. The 3 s poll of `/api/version` is removed.
- Fallback: without an open event stream for 30 s, the client fetches `/api/version` every 30 s and acts the same way.
- Parts that swap by themselves: on the Board each card (`card-<id>`), the Running now strip (`running`), the Needs-you
  rows (`needs-you`); on every page the sidebar counts (`nav-counts`). `GET /api/part/<id>` returns that part's HTML,
  drawn by the same code as the page (escaping in one place). A part id that does not exist is 404. Other pages redraw
  their main area (`main`) as one part. Never a full page reload.
- While busy (a dialog open, or focus in an input, textarea or select): nothing moves. The head shows the hint
  `changed: refresh` (a button). Clicking it redraws the changed parts now; when the dialog closes or the focus leaves,
  they redraw by themselves. An open story panel and its scroll position are kept across a swap.
- Connection: the head's live dot reads `live` (on) or `reconnecting` (off). After 5 s without the stream, a banner
  under the head reads `Connection lost: reconnecting…`; the browser's own retry reconnects; on reconnect the client
  fetches the current state once (every part on the page), and the banner goes.
- Toast: one host (`#toast-host`, bottom right, `role="status"`), one toast at a time, one button at most; the newest
  replaces the last. An Undo toast lasts 8 s.
- Undo in part 2: a stage move only. After a move, the toast reads `#<id> moved to <stage>` with `Undo`; Undo posts
  `POST /api/stories/<id>/stage` with the previous stage and `expect` = the stage it was moved to; if the story moved
  again since, the server answers 409 and the toast reads `Not undone: #<id> changed since`. Every POST keeps the
  start token, Host and Origin checks. Other actions get Undo in part 4.
- Not included (part 2): the JSON state API and page cache (parts 3 to 5 use the part routes), Undo on other actions,
  drag to rank, the error box with Retry.

## Test plan

Unit and page tests in `test/dashboard-part1.test.js` (each fails today for the missing behaviour):
1. Tokens: `tokens.js` `TOKENS` holds every value in the table; `look.css` `:root` defines every `TOKENS` entry with the
   same value; no light theme in `look.css`.
2. Stages: every core stage (`scripts/story/stages.js` ids) has a mark (hex colour, one-character glyph, soft, ink) with
   the table's values for Building, Tests and Done; `stageGlyph` is a `stage-glyph` SVG, safe for a hostile name;
   `colourOf` agrees with the marks, an extension stage keeps `#38bdf8`; `look.css` defines each `--stage-<id>`.
3. Icons: `ICON_NAMES` is the 44 names; `icon(name)` is an SVG with drawing elements for each; a hostile name or size
   (`constructor`, `"><script>`, `"><b>`) writes none of it into the output.
4. Shell, through the server: the main group holds Board and To-do list and not Today or Checks; `/today` is 404; the More group holds Checks and
   Runs; `/checks` lights its entry inside More; the head line shows "2 agents working · 0 checks running" for two
   agents; `look.css` has the phone rule.
5. Theme: a config `dashboard.theme` token appears in `<style data-theme>` after the stylesheet link and overrides a
   core token and a stage token; no theme, no style tag; `themeCss` drops unknown names and unsafe values; the config
   check refuses both, naming the key.
6. Neutrality: every file part 1 adds or changes carries no first-project word and no personal path.
7. The existing dashboard, config and neutrality tests stay green unchanged.
Not testable here: how it looks (the builder looks at the page and its phone width as pictures, side by side with the
reference).

Part 2, in `test/dashboard-part2.test.js` (a server the test starts and stops on port 0, in a temp project):
1. Events: `/api/events` answers `text/event-stream`; a story's stage change sends one `changed` naming `card-<id>` and
   `needs-you` or `running` only when their data changed; a ping comes; closing the client ends the stream on the server
   (no timer left).
2. Parts: `/api/part/card-<id>`, `running`, `needs-you`, `nav-counts`, `main` return the same HTML as that piece of the
   full page; an unknown part is 404; a hostile story title stays escaped in a part.
3. Undo: a stage move then its Undo puts the story back; an Undo after another move is 409 with the story untouched; an
   Undo without the start token is 403.
4. Client (`client.js` read as text and run against a minimal DOM stub): a `changed` while a dialog is open shows
   `changed: refresh` and swaps nothing; closing the dialog swaps; a dropped stream shows the banner after 5 s and
   fetches every part once on reconnect; the poll of `/api/version` every 3 s is gone.
5. The part 1, dashboard, story-panel and neutrality tests stay green unchanged.
Not testable here: the feel of the swap and the toast (the real run: side by side with the reference, a move with Undo,
the stream dropped by stopping and restarting the dashboard).

## Status

tests first: the branch's first commit ("Tests first: dashboard part 1 (failing)"); built: part 1's dark tokens,
stage marks and glyphs, 44 icons, main + More sidebar groups, head line, phone top bar and project theme overrides.
`/today` returns 404. Wide screen (1280 px) and phone (390 px) rendering and theme colours verified in a browser;
comparison against the story's reference picture remains to be verified.
Reference files part 1 ports: `look.css` (the `:root` tokens, `.stage-glyph`), `more-look.css` (status triples, space
scale, radius, mono), `dashboard-colours.js` (stage marks and glyph), `icons.js` (the icon paths), `shell.js` and
`layout.js` (the sidebar groups), `shell-look.css` (the phone top bar).
Part 2 (story #70): specced 25-11 with the owner (one Q&A round: Board parts and the sidebar counts swap, Undo on a
stage move only, a busy page shows a hint and redraws itself after). Not built: spec review, then tests first.
