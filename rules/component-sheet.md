# Component sheet: each part drawn alone before the screen, and the lines a screen spec carries

A builder cannot see the idea behind a part from a picture of the whole screen. The sheet says it. The steps that make
it: `trickster rule skill:orchestrate/ux-draw`.

## Lines under `Targets:`

| Line | Says | Written |
|---|---|---|
| `Way: long` or `Way: short` | long: a page, section or flow is added or replaced; short: a change inside one part | every screen spec the design way runs on; a tiny or `Words:` spec has none |
| `States: full <sheets>; empty <sheets>; narrow <picture>` | the drawings show bad days; full: the longest real texts and more rows than fit in every area; `full` and `empty` take one or more sheets, separated by commas; `empty` and `narrow` also `none: <reason>` (`narrow none: layout note` is allowed) | every spec with `Targets:`; each sheet is one of them |
| `Components: same <name> [<picture>@<sha7>]; variant <name> <picture>@<sha7> (<what, why>); new <name> <picture>@<sha7> (nearest <part>: <why not>)` | the parts of the screen, each with its word (rule `screen-look`); no `;` inside the brackets | `none: <reason>` when no data and no control changes |
| `Accepted: <picture>@<sha7> (<who>, <dd-mm>)` | what the user liked; a new drawing is never worse | parts only, on the user's answer |

| Word | Means | Needs |
|---|---|---|
| `same` | used as it is | the name in the list; its picture when one exists |
| `variant` | the same part, one thing different | what and why; a sheet |
| `new` | no part does this job | the nearest part and why it does not fit; a sheet |

The message that shows the sections counts them: "8 parts: 6 same, 1 variant, 1 new (why)".

The user's words "draw it at once" skip the rough looks, never the sections; the way stays `long`, so the layout note is asked.


## Sections of the spec

| Section | Holds | Way |
|---|---|---|
| `## Screen brief` | the user's answers: when they open it, what they must know at first glance, when it lets them down, what may go; each offered feature with yes or no | long |
| `## Content` | per piece of data: field, source, usual and largest count, longest text, how often empty; what belongs on which page, in what order | long |
| `## Components` | one table a part, as below | each new or changed part that shows data |
| `## Layout note` | what no sheet shows, the rows below; `the accepted page` when a whole-page target was accepted before | long |

| Layout note row | Example |
|---|---|
| Order of the sections | header, sum row, list; the panel at the right |
| Width and height | list takes the rest, panel 360 px |
| Scrolls inside | the list; the page does not |
| Folds when narrow | under 900 px the panel goes below |
| Space between | step 4 of the spacing steps |

Who decides what on a built screen: a section sheet decides pieces, order, words, behaviour and data cases; `## Layout note`
place, width, height and space; rule `screen-look`'s list and style file colour, type, spacing and corners (a rough sheet's
colour or size is not measured unless a line under it names it).

## The sheet (named concepts)

The picture: `docs/specs/pictures/<spec>-part-<name>.png`, the part in each of its data cases, numbered; saved with `trickster story drawings save <spec> <file>…`, never committed. The numbers
run on over all sheets and stay with their piece from one section draft to the next; a new piece gets a new number. The words:
one table a part.

| Row | What it says |
|---|---|
| Question | the question of the brief this part serves; a part that serves none is not drawn |
| Pieces | the numbers with a reason each; a piece without one goes. **UX writing**: does every word help, and does one thing have one name? |
| Given up | what today's screen or its data show and the drawing leaves out, what else went, each with its reason |
| Size and place | how large, where it stands, what it may cover, at each window width |
| Behaviour | hover, click, keyboard, what scrolls and what stays, how it grows and closes up. **Interaction design**: does the user see what each action does? **Progressive disclosure**: is the short answer shown and the detail one click away? **Signifiers**: does what can be clicked show it? |
| Any data | **edge cases**: none, few, many, a very long text, a missing piece, loading, not read, bad, two at once (two failed and one late), sums (a total and the rows it counts); numbers from `## Content` |
| Used in | every place that uses this part (`trickster map uses`, plus the drawing) |

- One example world for all sheets: the same names, times and counts. `Way: long`: `## Content` ends with one table, case | example | sheet, written before the first sheet; a case that cannot happen says why instead of a sheet. `Way: short`: no table; one line under the sheet names the cases the change touches.
- A drawing's page marks each use of a part with `data-part="<name>"`, a state after the name (`row selected`): `trickster shot --breaks` notes two of one name and state that differ. A sign (icon) carries `data-part="<role>"`: another size under one name is a break.
- A shared part is judged in every place of "Used in": the change fits there too, or it becomes a named variant with
  its reason.
- A later story that uses a part unchanged lists its old picture; only a change draws it again.
