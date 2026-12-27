<!-- template: spec -->
# Motion on the dashboard (value 9 of the board follow-ups)

Concept: motion design with micro-interactions. One small set for the whole dashboard, each movement says what changed.
The user, 24-12: "it lacks a bit of extra touches like smooth dynamics, light animations"; "Yes, before release"; on the page to try: "ok for the motions", a story opens the panel at the right, the window in the middle is for pictures only, pictures need a carousel motion.

## Spec values

Value 9 of `board-follow-ups.md`: the set and the rules below.

## The set

| Name | When | What moves | Time |
|---|---|---|---|
| Open | a row, track, section or card part opens or closes | the height; the rows below move along; the arrow turns; a late read sets its height | `t-open` (160 ms) |
| Place | a story reaches another stage, a row or track changes its place | the card or row glides from the old place to the new one | 200 ms |
| Mark | with Place, and on a new row | a soft light behind it: on while it glides, then it fades | 900 ms, colour only |
| Done | a stage, check or story finishes while the page is open | its check mark grows from 40 % to full size, once | 160 ms |
| Value | a bar or a count changes, never a time | the bar grows to its new length; the number fades to the new one | 200 ms |
| Panel | a click on a story, anywhere | the story's panel slides in from the right edge; out the same way | 200 ms; `t-open` to close |
| Slide | next or previous picture: on a card, in the quick look, in the story's panel, in the picture window | a carousel: the picture leaves to one side while the next comes in from the other; it follows a finger, let go past a third, or after a quick flick, it goes on, else back | 200 ms |
| Window | the quick look, the picture window or a menu opens | fades in and rises 6 px; closing fades | `t-open`; `t-fast` to close |

## Rules

1. Nothing waits for a movement: a click, a key or a live change counts at once; a second change goes on from where the first one stands.
2. The first drawing of the page moves nothing; neither do changes that came while the tab was hidden.
3. More than 6 cards or rows change place at once: they change without gliding, only Mark shows.
4. A card whose old or new place is out of view does not glide across the board: Mark only.
5. Only `transform`, `opacity` and colour move, and the height and margin of what opens. A gliding card travels in a layer above the columns; its old column keeps its height until it has left. Nothing under the pointer or with the focus is taken away.
6. "Motion" in the board's View menu: on or off, kept in this browser. Until the user sets it, the system decides (Windows: "Animation effects"). Off: the state is shown at once, nothing is replayed later. Today `base.css` stops everything when the system says so; the user's PC does.
7. The times and the one easing are names in `scripts/dashboard/tokens.js`. No list, window or section has a movement of its own. No new dependency.
8. What opens where: a story opens the panel at the right, never a window in the middle. The window in the middle is for pictures only, from a card, the quick look or the panel; closing it leaves what is behind it open.
9. Slide: at the first and last picture the strip gives way a little and comes back, it never runs in a circle. The arrow at an end stays, dimmed, so a fast extra press never opens the picture. A fast second press goes to the next picture at once. A card's frame keeps its size, whatever the picture's shape; the middle window has one frame size for all pictures of a story.
10. Loading blocks stay still (`docs/rules/dashboard-look.md`).
11. What leaves is gone at once. Its way out (Panel, Window) and a card's glide are played by one helper in `motion.js` on a copy: `inert`, `aria-hidden`, no pointer events, without ids and without `data-card`, `data-idea`, `data-done-card`, `data-line` (the other `data-` names stay, the styles use them), removed at the end or by the next change. `Window.jsx` and the quick look call it when they are removed; `router.jsx` stays as it is.
12. A list gives `motion.js` its keys in order (a column: its story numbers). Same keys as at the last drawing: nothing is measured. Changed keys: positions are read once before and once after the drawing, only for keys whose place changed, and not at all above 6. No timer and no observer runs while nothing moves.

Limits: nothing over 200 ms except Mark, which changes no place and no size. Nothing moves without a change (a pulse on working agents was dropped: with six agents it never rests). Up and down in the quick look change its content without a fade. The comment in `dashboard-src/shared/base.css` and its test say the same.

## Build

- New `dashboard-src/shared/motion.js` (Open, Place, Done, Value, Slide) and `dashboard-src/shared/motion.css` (Mark, Panel, Window); `scripts/dashboard/tokens.js`, `dashboard-src/shared/base.css`, `dashboard-src/shared/Fold.jsx`, `dashboard-src/shared/Window.jsx`, `dashboard-src/shared/Bar.jsx`, `dashboard-src/shared/Dot.jsx`; the switch in `dashboard-src/board/tools/Tools.jsx`.
- The rows of "The set" go into `docs/rules/dashboard-look.md`, so later screens use them. `dashboard-src/shared/PictureStrip.jsx` has Slide, so the story's panel (#1186) gets it with the strip; it also uses Open, Window and Mark.
- Old test: `test/unit/dashboard-new-look.test.js`, update (the limit and its exception), part D.
- Part D builds the helper, the sheet, the switch and the shared parts, with test 3 and the first case of test 4 on a check. Each later part connects its own places and adds its tests: A tracks, rows and checks (test 1), B columns and cards (tests 2, 4), C quick look and pictures (tests 5, 6).

## Test plan

Journey board-motion, new `test/dashboard/board-motion.test.js`.


1. Open a track, close it half way → it ends closed, the click counted at once
2. A story reaches Review → its card stands there, moved once and is marked; seven at once → no glide; ten redraws with the same stories read no card's position
3. First drawing, a return to a hidden tab, Motion off → nothing moves, the state is right; the system says less motion and the switch is on → it moves
4. A story finishes → its check mark appears once; a redraw does not repeat it
5. Next, next, back on a card's pictures → the third press counts, the right picture stands, the story stays closed; Motion off → the picture changes at once
6. A click on a story's title on a card, a Plan line and a check → the panel at the right; a click on a picture → the window in the middle, Esc closes only that

## Before the look is agreed

A page the user can try (a picture cannot show movement): each row of the set with a button that plays it, on real board sections.

## Status

With `board-follow-ups.md`.
