# Component sheet: each part drawn alone before the screen, and the lines a screen spec carries

A builder cannot see the idea behind a part from a picture of the whole screen. The sheet says it. The steps that make
it: `trickster rule skill:orchestrate/ux-draw`.

## Lines under `Targets:`

| Line | Says | Written |
|---|---|---|
| `Way: long` or `Way: short` | long: a page, section or flow is added or replaced; short: a change inside one part | every screen spec the design way runs on; a tiny or `Words:` spec has none |
| `States: full <picture>; empty <picture>; narrow <picture>` | the drawing shows bad days; full: the longest real texts and more rows than fit in every area; `empty` and `narrow` also `none: <reason>` | every spec with `Targets:`; each picture is one of them |
| `Components: <name> <picture>@<sha7>; …` | the part sheets the screen is made of | `none: <reason>` when no data and no control changes |
| `Accepted: <picture>@<sha7> (<who>, <dd-mm>)` | what the user liked; a new drawing is never worse | parts only, on the user's answer |

The user's words "draw it at once" make a big change short too: `Way: short: draw it at once` (only the first word is
read).

## Sections of the spec

| Section | Holds | Way |
|---|---|---|
| `## Screen brief` | the user's answers: when they open it, what they must know at first glance, when it lets them down, what may go; each offered feature with yes or no | long |
| `## Content` | per piece of data: field, source, usual and largest count, longest text, how often empty; what belongs on which page, in what order | long |
| `## Components` | one table a part, as below | each new or changed part that shows data |

## The sheet (named concepts)

The picture: `docs/specs/pictures/<spec>-part-<name>.png`, the part in each of its data cases, numbered. The numbers
run on over all sheets and stay with their piece from one drawing to the next; a new piece gets a new number. The words:
one table a part.

| Row | What it says |
|---|---|
| Question | the question of the brief this part serves; a part that serves none is not drawn |
| Pieces | the numbers with a reason each; a piece without one goes. **UX writing**: does every word help, and does one thing have one name? |
| Given up | what today's screen or its data show and the drawing leaves out, what else went, each with its reason |
| Size and place | how large, where it stands, what it may cover, at each window width |
| Behaviour | hover, click, keyboard, what scrolls and what stays, how it grows and closes up. **Interaction design**: does the user see what each action does? **Progressive disclosure**: is the short answer shown and the detail one click away? **Signifiers**: does what can be clicked show it? |
| Any data | none, few, many, a very long text, a missing piece, loading, not read, bad; numbers from `## Content` |
| Used in | every place that uses this part (`trickster map uses`, plus the drawing) |

- A shared part is judged in every place of "Used in": the change fits there too, or it becomes a named variant with
  its reason.
- A later story that uses a part unchanged lists its old picture; only a change draws it again.
