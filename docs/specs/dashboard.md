<!-- template: spec -->
# Dashboard: the reference dashboard's core screens and behaviour, in five parts (story #31, owner re-spec 24-11)

Feature: the dashboard looks and behaves like the reference dashboard (the first project's, live, read only), project
neutral, dark only (the owner dropped the light theme on 24-11).

Changed by #342 (`docs/specs/board-redesign.md`, part 1): the Running now strip, the pipeline line and the Needs you
strip give way to the In flight band (running checks, ships and trains: graph and live console), the rail (agents and
last runs, Waiting first use), the stage bar with its legend and the header's needs-you popover; Flat is the default.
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
  Reference first (owner 25-11): before each part's spec, every reference screen and part it covers is screenshotted and its
  code read. Trickster keeps its cleaner overall look (spacing, calm layout); the reference's visual elements and
  features are ported by default: its colouring, icons, columns, rows, structured Checks, the coloured labels and the
  label kinds on stories. Where trickster's own element may be better, the owner decides side by side, one part at a
  time; a builder never keeps trickster's version on its own.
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

## Spec values

### Part 1

### Colour tokens

Names and values below are the dark palette of the reference. `tokens.js` exports `TOKENS` (names without
`--`), the one place a colour lives: `rootCss()` writes each as `--<name>:<value>` in the `:root` the shell inlines
(#365 part 2; no sheet defines a token), and the tests and the theme check read it. The existing names and values stay.

| Group | Tokens |
|---|---|
| Surface | `bg #0f1011`, `panel #151617`, `card #1b1c1e`, `card-h #222326`, `line #26272a`, `line2 #2e3034` |
| Text | `text #e6e6e8`, `muted #8a8f98`, `faint #5c616b` |
| Signals | `accent #7b8cff`, `you #f2994a`, `green #4cb782`, `red #eb5757`, `amber #f2c94c`, `blue #5e9bf5`, `violet #a78bfa` |
| Status soft / line / ink | `green-soft #13261c`, `green-line #1f4a30`, `green-ink #a7e3c4`; `yellow-soft #2a2412`, `yellow-line #5b4b19`, `yellow-ink #f5dc8f`; `red-soft #33191a`, `red-line #5e2629`, `red-ink #f6b4b4`; `accent-soft #1e2236`, `accent-line #3a4270`, `accent-ink #d6dbff` |
| Type | `mono` = `"JetBrains Mono", ui-monospace, "Cascadia Mono", Consolas, monospace` |
| Space, shape | `s1 4px`, `s2 8px`, `s3 12px`, `s4 16px`, `s5 24px`, `s6 32px`; `radius 10px` |
| Stage | `stage-<id>`, `stage-<id>-soft`, `stage-<id>-ink` for every core stage (next section), from `STAGE_MARKS` |

Dark only: `rootCss()` sets `color-scheme:dark`; `look.css` and has no `data-theme="light"` rule and no `prefers-color-scheme: light`.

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
- Project theme: `dashboard.theme` in `trickster.config.json` is a map of token name to value; the shell's
  `<style data-theme>` after the stylesheet links holds `rootCss(theme)`: the tokens, then `:root{--accent:#ff0000}`, so a project theme overrides any token
  (stage tokens too). `tokens.js` exports `themeCss(theme)`: only known token names with safe values (letters, digits,
  `# % . , ( ) " '`, space and `-`, up to 200 characters; never `;`, braces, `<`, `>`, `\` or `/`), else nothing for that
  entry. The config check refuses an unknown name or an unsafe value, naming `dashboard.theme.<name>`. No theme: the
  generated `:root` alone.

### Part 2: data layer and live layer, story #70, owner Q&A 25-11

Touches (part 2): `scripts/dashboard/server.js` (`/api/events`, `/api/part/<id>`, the move answer and Undo), new
  `scripts/dashboard/parts.js` (part ids, `drawBody(path)` shared by pages, panel and part route, the hash snapshot),
  `board.js`, `shell.js` (`data-part` wrappers, banner, hint, toast host, sidebar counts),
  `scripts/story/typed-set.js` and `stories.js` (`expect` passed on inside the lock), new `assets/live.js` (live client
  and toasts, in `ASSETS` and a shell script tag), `assets/client.js` (no reload, no alert), `assets/look.css`.
  Reference: `dashboard-app.js` (`toast`, `undoable`, `live`, `events`, the `preserved` guards), `server.js:402-427`.

- Parts: every part is an always-present `<div data-part="<id>">`; `GET /api/part/<id>` answers that element's
  outerHTML, drawn by the page's own code. Ids: `card-<digits>` (a card's content), `col-<stage>` (a Board column with
  its count: named when its set of ids changes, so a move, an add or a removal redraws both columns), `head` (the head
  line, pipeline, red pill, agent count), `needs-you` (present even when empty), `running`, `nav-counts` (every page),
  `panel-<digits>` (an open story panel; owner 25-11: it updates too), `main?path=<page>` (the main area of any page
  but the Board). Ids are looked up by own key; anything else (`card-0`, `card-1e3`, `__proto__`) is 404. A 404 for
  a part on the page (a removed story) removes its node. A drawer that throws (an extension page) answers 500: the old
  HTML stays, the stream lives.
- Sidebar counts (owner 25-11), each hidden at 0: a badge on Board = the Needs-you rows; a red dot on Checks = the last
  check has a red lane; a count on Codex = jobs running or waiting for collect. The amber "running" dot is not in part 2.
- Events: `GET /api/events` (`text/event-stream`; HEAD does not subscribe; Host and Origin checked, else 403). It sends
  `event: hello` with `{"version","boot"}` first. One shared timer (every `tickMs`, default 1000) runs only while a
  stream is open, `unref`ed, cleared on the last close and in `close()`. Each tick it draws every part once and
  compares a hash per part with the last snapshot; `event: changed` with `{"parts":[…],"version"}` names the parts
  whose HTML differs. Ages in the HTML use one `now` per tick (tests inject it). A `: ping` every `pingMs` (default
  15000). At most 20 streams; the 21st is 503. `streams()` returns the open count (for tests). The signature is
  data.js `versionOf` only; "M checks running" stays 0 until the running-check record of #5 exists.
- The page's `<body>` carries `data-version` and `data-boot`. A `boot` that differs from the page's (the dashboard
  restarted: its start token changed) makes the one full reload part 2 allows. Otherwise never a reload: `client.js`
  drops `location.reload()` (Idea, Move) and `window.alert`.
- Fallback: without an open stream for 30 s, the client fetches `/api/version` every 30 s; a new version refreshes
  every part on the page.
- While busy (a dialog open; focus in an input, textarea or select; or a control in `main` whose value differs from its
  default, such as the to-do form): nothing moves. The head shows `changed: refresh` (`[data-refresh]`, a button).
  Clicking redraws the changed parts now; on `close` (capture) and `focusout` they redraw by themselves. The panel's
  scroll position is kept.
- Connection: the live dot keeps `data-state` on/off and reads `live` or `reconnecting`. After 5 s without the stream,
  the banner under the head reads `Connection lost: reconnecting…`; the browser's retry reconnects; on reconnect every
  part on the page is fetched once and the banner goes.
- Toasts: one host (`#toast-host`, bottom right, `role="status"`), one toast at a time, one button at most, the newest
  replaces the last, text set with `textContent`. Undo toast 8 s; plain toast 6 s. Idea added: `Added #<id>`. An
  error: the server's message.
- Undo, a stage move only: the move POST sends `{stage, expect}` with `expect` = the story's `updatedAt` (the existing
  rule); `typedSet` passes `expect` to `setStory`, checked inside the lock. The answer returns `{from, updatedAt}`.
  The toast reads `#<id> moved to <stage>` with `Undo`; Undo posts `{stage: from, expect: updatedAt}`. A story changed
  since: 409 with `code: "changed"`, toast `Not undone: #<id> changed since`; the fact-decided gate's 409 keeps its own
  `code` and text; a removed story: 404, toast `#<id> is gone`; a bad stage: 400. An Undo puts the card at the end of
  its column and is a second logged move by you. Other actions get Undo in part 4.
- Not included (part 2): the JSON state API and page cache, Undo on other actions, drag to rank, the error box with
  Retry, the amber running dot. Note: browsers allow about 6 connections per origin, one stream per tab.

### Part 3: Board head, cards and filters, story #74, owner side by side 25-11

In `docs/specs/dashboard-part3.md` (its spec values, test plan, status and target pictures; this file would pass 260 lines).
Colour pass and Board interaction rest (#237, #238): `docs/specs/dashboard-colour-pass.md`.

### Part 4

In `docs/specs/dashboard-part4.md` and `dashboard-part4-routes.md` (story #75: the story panel, its actions and Undo).

## Test plan

Unit and page tests in `test/dashboard-part1.test.js` (each fails today for the missing behaviour):
1. Tokens: `tokens.js` `TOKENS` holds every value in the table; `rootCss()` defines every `TOKENS` entry with the same
   value (#365 part 2); no light theme in `look.css`.
2. Stages: every core stage (`scripts/story/stages.js` ids) has a mark (hex colour, one-character glyph, soft, ink) with
   the table's values for Building, Tests and Done; `stageGlyph` is a `stage-glyph` SVG, safe for a hostile name;
   `colourOf` agrees with the marks, an extension stage keeps `#38bdf8`; `rootCss()` defines each `--stage-<id>`.
3. Icons: `ICON_NAMES` is the 44 names; `icon(name)` is an SVG with drawing elements for each; a hostile name or size
   (`constructor`, `"><script>`, `"><b>`) writes none of it into the output.
4. Shell, through the server: the main group holds Board and To-do list and not Today or Checks; `/today` is 404; the More group holds Checks and
   Runs; `/checks` lights its entry inside More; the head line shows "2 agents working · 0 checks running" for two
   agents; `look.css` has the phone rule.
5. Theme: a config `dashboard.theme` token appears in `<style data-theme>` after the stylesheet links and overrides a
   core token and a stage token; no theme, the generated `:root` alone; `themeCss` drops unknown names and unsafe values; the config
   check refuses both, naming the key.
6. Neutrality: every file part 1 adds or changes carries no first-project word and no personal path.
7. The existing dashboard, config and neutrality tests stay green unchanged.
Not testable here: how it looks (the builder looks at the page and its phone width as pictures, side by side with the
reference).

Part 2, in `test/dashboard-part2.test.js` (a server the test starts and stops on port 0, in a temp project):
1. Events (small `tickMs`/`pingMs`, injected `now`): `hello` first with version and boot; a move sends one `changed`
   naming both `col-<stage>` and `head`; a title edit names `card-<id>` only; an add and a removal name their columns;
   a ping comes; closing the client leaves `streams()` 0 and no timer; HEAD does not subscribe; the 21st stream is 503;
   a foreign Host or Origin is 403.
2. Parts: each id returns the same outerHTML as that element of the full page; `needs-you` exists when empty;
   `main?path=/checks` is the Checks main area; `panel-<id>` is the panel; a removed story's `card-<id>`, `card-0`,
   `card-1e3` and `__proto__` are 404; a drawer that throws is 500 and the stream stays; a hostile title stays escaped;
   the sidebar counts show the three values and hide at 0.
3. Undo: a move answers `from` and `updatedAt`; its Undo puts the story back; an Undo after another change is 409
   `changed`, the story untouched; two Undos at once: one wins, the other 409; a removed story 404; a bad stage 400;
   without the start token 403.
4. Client (`assets/live.js` in a `vm` context with fake timers, `EventSource` and `fetch`): a `changed` while a dialog
   is open, or with typed text in the to-do form, shows the hint and swaps nothing; `close` swaps; a dropped stream shows
   the banner after 5 s and fetches every part once on reconnect; a new `boot` reloads once; advancing the clock 3 s
   makes no `/api/version` fetch; a hostile title in a toast shows as text.
5. The part 1, dashboard, story-panel and neutrality tests stay green unchanged; `client.js` has no `location.reload`
   or `alert` call.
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
Part 2 (story #70): tests first: `fe9a7c9` ("Tests first: dashboard part 2, live layer (#70)"). Built: shared page and
part drawers, per-part hashes and one shared SSE clock, stream limits and cleanup, body version/boot, sidebar counts,
busy-page refresh hint, panel scroll preservation, reconnect banner and 30 s fallback, text-only toasts, and stage
move Undo with the optimistic timestamp checked inside the story lock. Idea and Move no longer reload or alert.
The 22 part 2 tests and 97 dashboard, story and neutrality regression tests pass unchanged.
Chrome real run verified Move/Undo without a reload, dialog drafts, panel scroll, the reconnect banner and one reload
on a new boot. The reference sources were read without starting or restarting their dashboard.
