<!-- template: spec -->
# Fonts for new looks (value 9 of the colour system)

Concept: type system (one pair of fonts, one job for each, the same on every page).
The user, 24-12, to "2 or 3 proven font pairs, shown on your own section, like the colours": "Yes, do that".

## Spec values

## When

| Case | Fonts |
|---|---|
| A redesign, a new project without a font of its own | yes |
| The user says the letters look bad, small or boring | yes, also without a redesign |
| "Make it better", a new part, a fix | no; the project's font |
| The project has a brand font, or "keep my font" | it stays; only what is missing (code) is added |

## From where
Pairs a known design system uses itself, never one the agent made up. They stand in the rule `colour-system` as a second table: link, the exact woff2 files, size, languages, licence, date, what it is good at. Nothing is searched during a story. Read from the font files 24-12, all SIL OFL 1.1:

| Pair | Used by | About | Latin with Polish, Turkish, Vietnamese | Cyrillic | Greek |
|---|---|---|---|---|---|
| IBM Plex Sans, Plex Mono | IBM Carbon | 185 KB | yes | yes | Sans only |
| Geist, Geist Mono | Vercel | 140 KB | yes | yes | no |
| Mona Sans, Mona Sans Mono | GitHub Primer | 160 KB | yes | no | no |
| Merriweather for titles, Source Sans 3 for text, code in the computer's own | USWDS, its defaults | 300 KB | yes | yes | Source Sans only |
| The computer's own font | nothing to load | 0 | all | all | all |

- Files: text in regular and semibold, titles in the boldest the pair uses, code in regular. As the maker publishes them, never converted or cut down (most licences reserve the font's name), the licence text beside them, `font-display: swap`.
- The run looks at which scripts the project's texts use and leaves out a pair that lacks one; the message says so. No pair left (Arabic, Hebrew, Chinese and others): the computer's own font stays.

## How the user chooses
- No run of its own: the run `Palettes:` draws the letters too, as a second picture of the same section. Two questions in one round: colours, then letters. Fonts without new colours: the same run, one question.
- At most three choices beside today's font: two pairs and the computer's own font, by the user's answers (long lists: Plex or Geist; a page to read or to present: Merriweather or Mona Sans). Drawn in today's colours; a new project: black on white, with no "today's" beside it.
- The download is asked once, as one more choice in a round that happens anyway: with looks, together with the pick of the look; without looks, in the round after `Problems:`. "To show you real letters I load 2 free font pairs from their makers on GitHub (about 325 KB) into a work folder. OK?" The size is the sum from the table.
  - The answer is a `decision` on the story. No: only today's and the computer's own font are compared, and `## Type` in the `screen-look` file says `no downloads, <dd-mm>`; it is not asked there again.
  - Only the pairs it draws are loaded, into `.trickster/handoffs/<id>-drafts/fonts/`. The folder goes at the yes to the spec, the picked files when the builder has taken them.
- The message: "`1 Plain (Recommended): easy to read in long lists. 2 Strong titles: for a page people see once. Or keep today's`. You see letters and colours together in the next drawing." The fonts' names stand under the picture.
- At night nothing is loaded: the question waits in the report.

## Where it stays, and the check
- Until the build the pick is a line under `## Type` in the story's spec. The builder writes `## Type` into the project's `screen-look` file: the fonts and their job (title, text, code) as names of the style file.
- The picked files and their licence stand in the project, never loaded from another server: a visitor's address goes to nobody. The pick is the yes to add them; the message says so.
- The picture check: `trickster shot --breaks` gets one more find, `break: font not loaded "<name>"`, for each declared font of the page whose status is `error`. In the diff, a font written out instead of its name, or a name without an `@font-face` whose file stands in the project, is a `fix`. The computer's own font needs no file.
- Rule `web-design`: "| Font | the project's `## Type`; none yet: the computer's own sans, code in a monospace |"; at Type "weights 400, 600, 800, or the font's nearest".

## Not included
- Paid fonts, a font for a logo, another size scale.

## Test plan
Journey font-texts (in `test/docs/colour-system.test.js`):
1. each pair has link, files, size, languages, licence and date; both example messages stand in the texts; the run `Palettes:` names the letters
2. the texts say: the files stand in the project, a yes before the download, never from another server
Journey font-missing (a case in `test/unit/shot-breaks.test.js`):
3. a declared font whose file is missing → the `break:` line with its name; a loaded one and the computer's own → none

## Status
Built 24-12 (#1278).
