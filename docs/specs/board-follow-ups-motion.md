<!-- template: spec -->
# Motion on the dashboard (value 9 of the board follow-ups, #1271)

Concept: motion design with micro-interactions. One small set for the whole dashboard, each movement says what changed.
The user, 24-12: "it lacks a bit of extra touches like smooth dynamics, light animations"; "Yes, before release".

## The set

| Name | When | What moves | Time |
|---|---|---|---|
| Open | a row, track, section or card part opens or closes | the height; the rows below move along; the arrow turns | `t-open` (160 ms) |
| Place | a story reaches another stage, a row or track changes its place | the card or row glides from the old place to the new one | 200 ms |
| Mark | with Place, and on a new row | a soft light behind it: on while it glides, then it fades | 900 ms, colour only |
| Done | a stage, check or story finishes while the page is open | its check mark grows from 40 % to full size, once | 160 ms |
| Value | a bar or a count changes, never a time | the bar grows to its new length; the number fades to the new one | 200 ms |
| Window | a window, the quick look, the picture window or a menu opens | fades in and rises 6 px; closing fades | `t-open`; `t-fast` to close |

## Rules

1. Nothing waits for a movement: a click, a key or a live change counts at once; a second change goes on from where the first one stands.
2. The first drawing of the page moves nothing; neither do changes that came while the tab was hidden.
3. More than 6 cards or rows change place at once: they change without gliding, only Mark shows.
4. A card whose old or new place is out of view does not glide across the board: Mark only.
5. Only `transform`, `opacity` and colour move, and the height and margin of what opens. A gliding card travels in a layer above the columns; its old column keeps its height until it has left. Nothing under the pointer or with the focus is taken away.
6. "Motion" in the board's View menu: on or off, kept in this browser. Until the user sets it, the system decides (Windows: "Animation effects"). Off: the state is shown at once, nothing is replayed later. Today `base.css` stops everything when the system says so; the user's PC does.
7. The times and the one easing are names in `scripts/dashboard/tokens.js`. No list, window or section has a movement of its own. No new dependency.
8. Loading blocks stay still (`docs/rules/dashboard-look.md`).

Limits: nothing over 200 ms except Mark, which changes no place and no size. Nothing moves without a change (a pulse on working agents was dropped: with six agents it never rests). Up and down in the quick look change its content without a fade. The comment in `dashboard-src/shared/base.css` and its test say the same.

## Build

- New `dashboard-src/shared/motion.js` (Open, Place, Done, Value) and `dashboard-src/shared/motion.css` (Mark, Window); `scripts/dashboard/tokens.js`, `dashboard-src/shared/base.css`, `dashboard-src/shared/Fold.jsx`, `dashboard-src/shared/Window.jsx`, `dashboard-src/shared/Bar.jsx`, `dashboard-src/shared/Dot.jsx`; the switch in `dashboard-src/board/tools/Tools.jsx`.
- The rows of "The set" go into `docs/rules/dashboard-look.md`, so later screens use them. The story window (#1186) uses Open, Window and Mark.
- Old test: `test/unit/dashboard-new-look.test.js`, update (the limit and its exception), part D.

## Tests (journey board-motion, new `test/dashboard/board-motion.test.js`)

1. Open a track, close it half way → it ends closed, the click counted at once
2. A story reaches Review → its card stands there, moved once and is marked; seven at once → no glide
3. First drawing, a return to a hidden tab, Motion off → nothing moves, the state is right; the system says less motion and the switch is on → it moves
4. A story finishes → its check mark appears once; a redraw does not repeat it

## Before the look is agreed

A page the user can try (a picture cannot show movement): each row of the set with a button that plays it, on real board sections.
