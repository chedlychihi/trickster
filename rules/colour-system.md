# Colour system: proven colours and fonts for a new look

Values come from a system below, never a formula or memory.

## When

| Case | Palettes |
|---|---|
| A new project without colours, "redesign it", or the user names the colours | yes |
| Today's colours have a break or a read faults them | one question: "Your small grey text is hard to read, for example *Updated 3 min ago*. Repair only that grey (Recommended) / show me new colours / leave it." |
| "Make it better", a new part, a fix | no; the project's |
| "Keep my colours" | no, not offered again for that screen |

- `Problems:`: today's colours as a table (hand-off folder), `trickster palette check`; each break is a numbered problem.
- With looks: after the pick. Without: after `Problems:`, on today's main section.
- Not run: `Colours: kept, <why>` in `## Screen brief`.

## The table

`| Role | Light | Dark |`; a cell is a colour or a style file name (`--accent`). Roles: `page`,
`surface`, `raised`, `line`, `control line`, `focus`, `text`, `muted text`, `text on accent`, `accent`, `accent hover`,
`good`, `warning`, `bad`. A brand colour goes in first, `kept`.

## Sources

| System | Values (raw) | Licence, read | Good at |
|---|---|---|---|
| [Radix Colors](https://www.radix-ui.com/colors) | https://raw.githubusercontent.com/radix-ui/colors/main/src/light.ts, `dark.ts` | MIT, 2026-12-24 | a job for each step |
| [GitHub Primer](https://primer.style/foundations/color) | https://raw.githubusercontent.com/primer/primitives/main/src/tokens/base/color/light/light.json5, `dark/dark.json5` | MIT, 2026-12-24 | calm, all-day tools |
| [IBM Carbon](https://carbondesignsystem.com/elements/color/overview/) | https://raw.githubusercontent.com/carbon-design-system/carbon/main/packages/colors/tokens/colors.tokens.json | Apache-2.0, 2026-12-24 | dense data |
| [USWDS](https://designsystem.digital.gov/design-tokens/color/overview/) | https://raw.githubusercontent.com/uswds/uswds/develop/packages/uswds-core/src/styles/tokens/color/_blue.scss, `_<family>.scss` | CC0 public domain, 2026-12-24 | public pages |

A line older than `referenceMaxAgeDays` is read again. Not reached: say so, today's colours stay.

## The run `Palettes:`

The ux-reviewer.

1. Fetch the raw file with the shell, take values by script, never a summary.
2. `trickster palette check <file>`. A breaking source colour gives way to the next step of its scale, noted in the table
   (`green: step 12 instead of 11, to be readable`); none passes: drop the palette. A `kept` break is a note.
3. One picture: two or three clearly different palettes (calm, strong, warm) on one real section with the user's data,
   light and dark if both exist, today's beside them with what is hard to read.

Under each, why: "1 Calm (Recommended): quiet, for a tool you open every morning. Colours
from GitHub's own design system." No ratio, role or hex. Answer: a number, a mix (checked again) or "keep mine".

## The pick

- Until the build: the table under `## Colours` in the story's spec. The build writes the values into the style file and
  the named table into the `screen-look` file (made if missing), one commit.
- Picture check, style file changed or palette picked: `trickster palette check <screen-look file> --css <style file>`;
  a break or exit 2 is a `fix`.
- At night: drawn only for a story without looks; the pick waits.

## Fonts

For a redesign, a new project without a font, or letters the user finds bad. Not for "make it better", a new part or a fix. A brand font or "keep my font" stays; only a missing code font is added. Nothing is searched.

Files under `https://raw.githubusercontent.com/`.

| Pair, used by | Files | Size | Latin (PL, TR, VI) | Cyrillic | Greek | Licence, read |
|---|---|---|---|---|---|---|
| [IBM Plex](https://github.com/IBM/plex), IBM Carbon | `IBM/plex/master/packages/` `plex-sans/fonts/complete/woff2/IBMPlexSans-Regular.woff2`, `…SemiBold.woff2`, `plex-mono/fonts/complete/woff2/IBMPlexMono-Regular.woff2` | 185 KB | yes | yes | Sans only | OFL, 2026-12-24 |
| [Geist](https://github.com/vercel/geist-font), Vercel | `vercel/geist-font/main/fonts/` `Geist/webfonts/Geist-Regular.woff2`, `…SemiBold.woff2`, `GeistMono/webfonts/GeistMono-Regular.woff2` | 140 KB | yes | yes | no | OFL, 2026-12-24 |
| [Mona Sans](https://github.com/github/mona-sans), GitHub Primer | `github/mona-sans/main/fonts/webfonts/static/` `MonaSans-Regular.woff2`, `…SemiBold.woff2`, `MonaSansMono-Regular.woff2` | 160 KB | yes | no | no | OFL, 2026-12-24 |
| [Merriweather](https://github.com/SorkinType/Merriweather) titles, Source Sans 3 text, the computer's code font, USWDS | `SorkinType/Merriweather/master/fonts/webfonts/Merriweather-Bold.woff2`, `adobe-fonts/source-sans/release/WOFF2/TTF/SourceSans3-Regular.ttf.woff2`, `…/SourceSans3-Semibold.ttf.woff2` | 300 KB | yes | yes | text only | OFL, 2026-12-24 |
| The computer's own | none | 0 | all | all | all | none |

- As published, with the licence text, `font-display: swap`. A pair lacking a script of the project's texts is left out,
  said in the message; none left: the computer's own.
- `Palettes:` draws the letters too, in a second picture. At most three beside today's: two pairs and the
  computer's own (long lists: Plex or Geist; reading or presenting: Merriweather or Mona Sans). New project: black on white.
- The download is asked once, a choice in a round that happens anyway (the pick of a look, else after `Problems:`): "To
  show you real letters I load 2 free font pairs from their makers on GitHub (about 325 KB) into a work folder. OK?" A `decision`. No: today's and the computer's own only, `## Type`: `no downloads, <dd-mm>`,
  not asked there again. At night nothing loads; the question waits.
- Load drawn pairs only, into `.trickster/handoffs/<id>-drafts/fonts/`; gone at the yes to the spec, the picked files
  once the builder has them.
- Message: "`1 Plain (Recommended): easy to read in long lists. 2 Strong titles: for a page people see once. Or keep
  today's`. You see letters and colours together in the next drawing." Font names under the picture.
- Then rule `screen-look`.
