<!-- template: spec -->
# Board tiles: the parts in words (#1411)

Part of `board-tiles.md`, which names the pictures in `Targets:`.

## Components

Numbers: the pictures. Nothing here needs new data.

| Part | Pieces | Behaviour, size | Given up |
|---|---|---|---|
| Grip | 1 to 9 | 32 x 4 px, grey at rest, accent with the whole edge when near; no size word, the edge under the pointer shows it (a screen reader hears the px); in a shared row every lower edge lights up | "2 of 8 rows": the height is no row count any more |
| View menu | 10, 11 | "Edit layout" last, under a line | |
| Edit bar | 12 to 14 | 48 px over the first section; Undo off with nothing to undo, Standard layout off when it stands already | |
| Width line, corner | 13, 15, 16 | the line stands in the 8 px gap, in edit mode only; a small word says the columns, "8 and 4 of 12", because the width moves in steps; the corner stands on the side that can move: right, for the last place left | |
| Move grip | 12, 17 to 23 | six dots in the arrow's place, so nothing shifts; on the columns before the stage line, inside the same frame as every section | the arrow, in edit mode: heads do not open there |
| What moves | 17, 19 to 21 | the head alone, 300 px wide, follows the pointer; the section stays in its place, faded | |
| Drop line | 17, 19, 20 | 3 px, as wide or high as the place it makes; beside it "Beside Needs you, 6 and 6", "A row of its own", "Under Checks" | |
| No place | 21 | no line; the word says why: "Three in a row is the most", "The columns stay full width" | |
| Narrow rows | 24 to 26 | under 786 px a question stands under its title, as in the Plan; under 480 px an agent's or report's story stands under its name; signs and titles stay under those of the head | under 480 px: a check's source and time, the number before a question |
| Red and closed in a taller row | 20 | only its head is red and framed red; the empty place below is calm and takes a dropped section | |

Used in: the Board. Not drawn: touch, a drop at the left or above (the same line on the other side), an open Done under 786 px (as Agents: halves under each other).

## Grips and edit mode
| Item | Rule |
|---|---|
| Lower edge | on every open tile, at every width; a quiet mark at rest, accent when near |
| Dead grip | never: no grip where the height cannot change |
| Edit layout | View menu; heads do not open; the page scrolls to the first tile |
| Bar | sticks to the top of the page: "Drag a section by its head. Drag the lines to size it.", Done, Undo, Standard layout |
| Drag to move | mouse: the whole head; touch: only the grip; near the window's edge the page scrolls |
| Undo | step by step back to the start of this edit (move, width, height) |
| Standard layout | standard order, widths, heights and half shares; Undo takes it back |
| Esc, one thing each press | 1 a running drag, 2 an open window or menu, 3 the list with the wheel, 4 edit mode (changes kept) |
| During a drag | live updates draw, the dragged thing stays with the pointer, `Opener` does not glide |
| A moved tile | never rebuilt: open rows, scroll and focus stay, or are put back |
| #1413 part C's hold | pauses during tile moves too |

## Keys

| Keys, in edit mode (on a tile's move grip) | Do |
|---|---|
| Up, Down | in a stack: swap; at its end, or without a stack: own row above or below |
| Left, Right | swap places; alone in a row: join the row above (Left) or below (Right) |
| S | stack under the place at the left (first place: at the right) |
| Shift+Left, Shift+Right | one column narrower or wider |
| lower edge (`role="separator"`, any time) | Up, Down 16 px; Home, End; Enter or double-click: no set height |

Focus stays on the grip; a polite live line says "Checks, row 2, left, 6 of 12".

## Saved layout
`{ "v": 1, "heights": { "checks": 420 }, "rows": [[{ "w": 6, "tiles": ["needs"] }, { "w": 6, "tiles": ["checks", "agents"] }]] }`

| Case | Result |
|---|---|
| Write | read the entry again, change only its own part: part A writes `heights`, part B adds `rows` |
| Later version | must read v1 |
| No entry, or no `rows` | standard order |
| Broken, unknown `v`, not this shape | standard; overwritten only by the owner's next change |
| Unknown id, or an id twice | skipped |
| Widths under 4 or not adding up to 12 | that row's places share equally; over 3 places: each its own row |
| A section it does not name (a later one) | own row after the section before it in the standard order; none: first |
| Old rows counts (`trickster-size:`) | never read as pixels |
| Old half shares (`half`, `done-half`) | kept |
| Storage refused | the layout lasts until the page closes |
