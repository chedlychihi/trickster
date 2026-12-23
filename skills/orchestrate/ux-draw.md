# ux-draw: the design way, for whoever draws (read from `ux-round.md`)

## The design way (named concepts)
Problems, research, looks, sections. No full page is drawn, for every kind of screen.

| Step | Run (brief line) | What | Written in the spec |
|---|---|---|---|
| 1 Screen brief | `Problems:`, then the user's round | problems with proof and `Keeps:`; then four questions: When do you open it? What must you know at first glance? When does it let you down? What may go? Then the offers. **jobs to be done**: does each part serve what the user came to do? | `## Screen brief` |
| 2 Content | `Research:` | the real data: field, source, usual and largest count, longest text, how often empty. **content first**: is the data known before anything is drawn? **information architecture**: is it on the page, and in the order, where the user looks for it? | `## Content` |
| 3 Real screens | same run | **design patterns**: 3 to 5 public product pages at full size (`trickster shot`), per part what is learned from which; the project's own drawings do not count. A page behind a login or empty: use the product's public pictures (docs, marketing) and say so. No section in `ux-references`, or its newest line older than `referenceMaxAgeDays`: skill `ux-research` first | links in `ux-references` |
| 4 Rough looks | `Looks:` | **diverge, then converge**: three, one or none, by the table below. A rough look is one picture of the screen's most important part, with real content, no states, no polish. Three looks: 3 patterns from 3 products, each look names both ("2: Linear, grouped list"); one draft: at least 2 patterns. One run makes all three, as working files, without a draft read; the message says so | |
| 5 The pick | the user's round | they pick one or mix | a line in `## Screen brief` |
| 6 Sections | `Sections:` | **wireframe**: a sheet may be rough; one sheet a section, `docs/specs/pictures/<spec>-<n>.png`; a `variant` or `new` part also gets its part sheet (rule `component-sheet`); answer rule `screen-drafting`. **component design**: does each part work alone, in all its data cases and everywhere it is used? | `Targets:`, `States:`, `## Components`, `Components:` |
| 7 Draft read | a new agent, then `Improve:` | `ux-read.md`. **fresh eyes**: has the reader neither drawn this nor read it before? | `Draft read:` |
| 8 The user judges the sections | the user's round | they answer by number ("3 and 7 are off") | `Accepted:` |
| 9 Layout note | then the yes to the spec | what no sheet shows (rule `component-sheet`) | `## Layout note` |
| 10 Try-out | the check of the built screen, no run of its own | `ux-built.md`. **usability test**: can the user finish their task? | the verdict's lens Task |

The looks (step 4):

| Asked | First | Then |
|---|---|---|
| a new project, page or section | 3 rough looks side by side, different in idea, not in colour | the user picks one or mixes; only its sections are drafted |
| a new part inside an existing page | a part that exists (rule `screen-look`) | none fits: 1 draft that names the nearest part and why it does not fit |
| "redesign it" | 3 rough looks | as a new page |
| "make it better" | none | 1 draft of the sections that change |
| unclear | one question with an example: "Better: calmer rows, all stays in place. Redesign: three new ideas for the page." | as answered |

- A new project: the picked look also gives its style file, written with the first build. One exists: the looks use it.
- "Draw it at once" skips the looks, never the sections: one draft of each section.
- After the layout note, before the yes to the spec, offer the trial (**usability test** with real data): "try it first / build it". Only then, and only when asked, the page is put together before the build, never as a target. It is one file, `.trickster/handoffs/<id>-drafts/trial-<screen>.html`: the accepted sections in the note's order, with real rows, no server, no outside address. It opens, closes and scrolls; filter, sort or search only when asked. At the top: "Trial, data of 23-12 14:00". Never a secret or token. It is deleted at the yes to the spec. No clock or gate; at night "not tried" is noted.

- **self-review**: before the hand-in, is rule `screen-drafting` answered, and the lenses Task, Look and Real content ("The four lenses" in `ux-read.md`)? All are answered; written is each "no" and what was done about it, at most 10 lines in the hand-in. Never a second drawing round. Better fit stays the critic's.
- **content inventory**: what do today's screen and its data show, part by part? Listed before drawing; what the draft leaves out stands in the sheet's "Given up" row with its reason.
- **interaction pattern**: is there a known feature (resizable panels, saved views, a command palette) that fits the user's own words?
  - Offered in the round of step 1: one question with several choices, at most 3, "none of these" is a full answer; none fits: no question.
  - Each reads `<Pattern>: <what you can do with it>. <why here>. <what it costs>`, with a small sketch where words do not show it, and names the product it was seen in, never as the reason.
  - From the `offer:` lines of rule `ux-references`, the project's own file first. Step 3 adds a pattern met in a real product to that file, at most 2 a screen.
  - A yes is a `decision` on the story, a line under `## Screen brief` and part of the drawing; a no is a line there too and is not offered again for that screen.
- **design regression**: old and new side by side, is the new one better? Better stays, equal or worse goes back. The measure is the `Accepted:` picture (`git cat-file blob <sha7>`), else the `Before:` picture; a new screen has none. Any part may change, also one nobody named. The brief of the next drawing run and of its draft read names it.
- `Way: short`: one section draft, one draft read, one round with the user; no looks, no layout note. The brief is one question, asked only when the story does not answer it. New real screens only when `ux-references` has none for this kind, or only ones older than `referenceMaxAgeDays`. At most 1 offer, for the part that changes.
- A correction: only the part or section it names is drawn again, self-checked and shown alone beside the accepted one; no new draft read.

## The files it leaves (named concepts)
- **artifact lifecycle**: does every file have its place and its end?
  - Crops, variants, sheets in work and critique files stand with the agents' hand-offs (`.trickster/handoffs/<id>-drafts/`), never in the repository or beside the spec.
  - On the story's branch: only the picture under judgement, one a screen or part; an improved one replaces it under the same name; another spec's pictures are not touched.
  - A picture that still waits for the user is saved with `trickster story picture`; one shown to the user gets `Draft: <screen>` ("The story's pictures" in `ux-round`); a `Draft:` or `Critic:` one goes seven days after the story is done.
- The builder gets each section sheet and its page (`docs/specs/pictures/<spec>-<n>.html`, only for the picture under judgement: no script, no outside address, no real user data) and `## Layout note`, and puts the page together from the real shared parts. The sheet decides which pieces there are, their order, words, behaviour and data cases; the note decides place, width, height and space between; the list (rule `screen-look`) and the style file decide colour, type, spacing and corners. A colour or size in a rough sheet is never measured unless a line under the sheet names it. No page: the sheet's table gives the values and the card says so. A whole-page target accepted earlier keeps today's measuring.
- After a crash or a long run, open every picture once before you report: a broken one is made again.
