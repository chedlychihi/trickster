<!-- template: spec -->
# Fonts for new looks (value 9 of the colour system)

Concept: type system (one pair of fonts, one job for each, the same on every page).
The user, 24-12, to "2 or 3 proven font pairs, shown on your own section, like the colours": "Yes, do that".

## When

| Case | Fonts |
|---|---|
| A redesign, a new project without a font of its own | yes |
| The user says the letters look bad, small or boring | yes, also without a redesign |
| "Make it better", a new part, a fix | no; the project's font |
| The project has a brand font, or "keep my font" | it stays; only what is missing (code) is added |

## From where
Pairs a known design system uses itself, never one the agent made up. They stand in the rule `colour-system` as a second table: link, address of the font files, licence, date, what it is good at. Nothing is searched during a story.

| Pair | Used by | Licence (read 24-12) |
|---|---|---|
| IBM Plex Sans, Plex Mono | IBM Carbon | SIL OFL 1.1 |
| Geist, Geist Mono | Vercel | SIL OFL 1.1 |
| Mona Sans | GitHub | SIL OFL 1.1 |
| Merriweather for titles, Source Sans for text | USWDS, its defaults | SIL OFL 1.1 |
| The computer's own font | nothing to load | none needed |

- A pair must hold every letter the project's texts use (ä, é, Cyrillic, Arabic): the run compares the font file with the project's real texts. A missing letter leaves the pair out, and the message says so.

## How the user chooses
- No run of its own: the run `Palettes:` draws the pairs too, as a second picture of the same section in today's colours, beside today's font. Two questions in one round: colours, then letters. Fonts without new colours: the same run, one question.
- The files are a download, so the round before asks for it with the names, source and size: "To show you real letters I load 3 free fonts from their makers on GitHub (about 400 KB) into a work folder. OK?" No: only the computer's own font and today's are compared.
- The message: "`1 Plain (Recommended): easy to read in long lists. 2 Strong titles: for a page people see once. Or keep today's`". The fonts' names stand under the picture.
- At night nothing is loaded: the question waits in the report.

## Where it stays, and the check
- Until the build the pick is a line under `## Type` in the story's spec. The builder writes `## Type` into the project's `screen-look` file: the fonts and their job (title, text, code) as names of the style file. Sizes stay rule `web-design`'s.
- The picked files and their licence stand in the project, never loaded from another server: a visitor's address goes to nobody. The pick is the yes to add them; the message says so.
- The picture check: a font written out instead of its name, or a page that falls back to another font (`document.fonts.check`), is a `fix`.

## Not included
- Paid fonts, a font for a logo, another size scale.

## Tests (journey font-texts, in `test/docs/colour-system.test.js`)
1. each pair has link, file address, licence and date; both example messages stand in the texts; the run `Palettes:` names the letters
2. the texts say: the files stand in the project, a yes before the download, never from another server
