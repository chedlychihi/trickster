<!-- template: spec -->
# Dashboard: the story panel over the Board (fix, issue #44, story #4)

Feature: the story opens in a right-side panel over the Board
Goal: clicking a card keeps the Board in view; today the story page replaces the whole view and the Board disappears.
Who: the owner, many times a day, from the Board.
Flow:
  1. Owner clicks a card on the Board → the Board stays; a fixed panel about 420px wide opens on the right with the
     story (stepper, chips, steps, stage log, Move form); the URL is `/story/<id>`.
  2. Owner presses Esc or clicks Close → the panel closes, the URL is `/`, the page is not reloaded.
  3. Owner opens `/story/<id>` directly (a shared link, a reload) → the server draws the Board with the panel open.
  4. Browser Back/Forward → the panel opens or closes with the URL.
Who can do what: unchanged: the same read-only page and the same Move POST with the start token.
Created / changed: nothing stored. The server draws Board + `<aside class="story-panel" data-story-panel="<id>">`
  holding the story's panel and a Close link (`href="/"`, `data-panel-close`, works without script).
Ends / cleanup: Esc, Close or Back removes the panel; the live reload keeps the URL, so it redraws with the panel.
Settings: none.
Notifications: none.
Touches: `scripts/dashboard/board.js` (card, storyPage), `server.js` (the `/story/<id>` route draws Board + panel;
  unknown id stays 404), `assets/client.js` (card click, Esc, popstate), `assets/look.css` (panel). Esc already closes
  the Idea and palette dialogs: an open dialog is closed first. The Ctrl K palette's story jumps keep their links.
Reuse: `boardPage` and `storyPage` as they are, composed in the route (server.js); the card keeps its
  `href="/story/<id>"` (the no-script and new-tab path); the client's existing keydown handler gets the Esc case.
Not included: pixel copy of any other tool; colour tokens (the panel needs none, issue #7 stays separate); resizing
  the panel; a panel on pages other than the Board.
Open questions: none.

## Spec values

- Panel: fixed right side, 420px wide (`width:420px`), over the Board; Close and Esc go to `/` with no reload.
- URL `/story/<id>`; `/story/<unknown>` stays 404.

## Card pictures (story #75, owner 27-11: built as the first project's target shots attached to #75)

Since #483 a Board card draws no cover, thumbnail or count (its in-place peek holds the thumbnails); the To-do list's cards do.

A story's `pictures` (`{ path, by, label? }`, the panel's, `dashboard-part4.md` "Pictures") shown on its cards. Every
picture is an `img` from the existing `GET /api/pictures/<basename of path>` (never a file path), `loading="lazy"`,
`object-fit:cover`, border `--line2`; its name escaped like every text. The name comes from the label (#892 value 10, `screenName` in `board-card.js`): a label starting `Before` or `After` (any case) gives that name, one ending `: final` gives `Agreed`, another label stays as it is; no label: the first is Before, the others After. A card shows the first Before and the newest After; a missing one: the first or the last picture stands in.

- Count: `▣ n` (n = the story's pictures) right after the `☑ d/t` steps count, same 11px `--muted` line (alone when
  the story has no steps); 0 pictures: no count. On every board card (lanes, Flat, On hold).
- Before/After cover on a Your look card (shot 1, #725): under the title and its chips, above the counts; two
  thumbnails side by side filling the card's width (gap 4px), each with its label under it (`Before`, `After`, 11px
  `--muted`, centred); one picture: one thumbnail, labelled `Before`. `alt` = the label. Other columns: the count only
  (to confirm; Recommended: Your look only, as `docs/parity.md` "Before/After cover on Your-look cards" and the shot,
  where #658 with a picture in the Inbox shows only `▣ 1`).
- After merge card (shot 2, #606, a stage-extension column): small thumbnails at the card's right, the label above
  each (`Before`, `After`, shown uppercase through CSS, 10px `--faint`); one picture: one, `Before`.
- Done card (shot 2, #707, Done · last 7 days): one thumbnail at the card's right, no label, `alt="After"`: the last
  picture (to confirm; Recommended: the last, it shows the result).
- Sizes (to confirm; Recommended, measured on the shots at 100%): cover thumbnails 16:10 at half the card's width;
  After merge thumbnails 40×44px; Done thumbnail 84×48px; radius 6px.
- The panel names every picture (Before, Agreed, After, or its own label); the cards keep Before/After as above.

## Test plan

Journey (test/phase6-dashboard.test.js, "story panel over the Board"), effects not wording:
1. `/story/3` is 200 and holds the Board (all 8 `data-col` columns, cards) and an `<aside class="story-panel"
   data-story-panel="3">` containing the story's `data-panel="3"`; `/` has no `story-panel` aside.
2. The aside holds a Close link `href="/"` with `data-panel-close`; `/story/99` and `/story/abc` stay 404.
3. A Board card keeps `href="/story/<id>"` and `data-story` (shareable, usable without script).
4. `look.css` has a `.story-panel` rule: `position:fixed`, right side, `width:420px`.
5. `client.js` handles Escape and `[data-panel-close]` by `history.pushState`/`replaceState` to `/` and handles
   `popstate`, with no `location.reload()` on that path.
6. The existing story-panel, escaping and Board tests stay unchanged and green.
Card pictures (test/dashboard-part4-cards.test.js, board3 fixture with 0, 1 and 2+ pictures): the count; the cover on
a Your look card (2+ and 1 picture), none elsewhere; the After merge thumbnails with labels above; the Done thumbnail
(the last picture); src through /api/pictures/ only, served there; a hostile file name escaped.
Not testable here: the click/Esc behaviour in a real browser (no DOM in the suite); the builder looks at the screen.

## Status

tests first: the branch's first commit ("Tests first: the story panel over the Board (failing)")
built: server.js (route draws Board + panel), client.js (card click, Close, Esc, popstate, delegated Move), look.css
(`.story-panel`). Looked at in headless Chrome: click opens, Esc/Close/Back work with no reload, `/story/2` opens
with the panel.
