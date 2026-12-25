# ux-looks: how many rough looks, the trial, what the builder gets (read from `ux-draw.md`)

## The looks (step 4)


| Asked | First | Then |
|---|---|---|
| a new project, page or section | 3 rough looks side by side, different in idea, not in colour | the user picks one or mixes; only its sections are drafted |
| a new part inside an existing page | a part that exists (rule `screen-look`) | none fits: 1 draft that names the nearest part and why it does not fit |
| "redesign it" | 3 rough looks | as a new page |
| "make it better" | none | 1 draft of the sections that change |
| unclear | one question with an example: "Better: calmer rows, all stays in place. Redesign: three new ideas for the page." | as answered |

- Colours are not part of a look: after the pick, the run `Palettes:` when rule `colour-system` says so.
- A new project: the picked look also gives its style file, written with the first build. One exists: the looks use it.
- "Draw it at once" skips the looks, never the sections: one draft of each section.
- After the layout note, before the yes to the spec, offer the trial (**usability test** with real data): "try it first / build it". Only then, and only when asked, the page is put together before the build, never as a target. It is one file, `.trickster/handoffs/<id>-drafts/trial-<screen>.html`: the accepted sections in the note's order, with real rows, no server, no outside address. It opens, closes and scrolls; filter, sort or search only when asked. At the top: "Trial, data of 23-12 14:00". Never a secret or token. It is deleted at the yes to the spec. No clock or gate; at night "not tried" is noted.

## What the builder gets

- The builder gets each section sheet and its page (`docs/specs/pictures/<spec>-<n>.html`, only for the picture under judgement: no script, no outside address, no real user data; saved with `story drawings save`, never committed, brought back by `story drawings get <spec>`; a page that was once in git is not: `git show <commit>:<path>`) and `## Layout note`, and puts the page together from the real shared parts. The sheet decides which pieces there are, their order, words, behaviour and data cases; the note decides place, width, height and space between; the list (rule `screen-look`) and the style file decide colour, type, spacing and corners. A colour or size in a rough sheet is never measured unless a line under the sheet names it. No page: the sheet's table gives the values and the card says so. A whole-page target accepted earlier keeps today's measuring.
