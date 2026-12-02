# Dashboard parts 1 and 2: the test plan (story #59 and #70)

Moved from `docs/specs/dashboard.md` (01-12, #404) to keep that file under the line limit.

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

