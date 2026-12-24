# Colour system: proven colours for a new look

A few colours, each with one job, checked as pairs. The values come from a design system below, never from a formula or
from memory. Trickster's own dashboard and charts with many series keep their colours.

## When

| Case | Palettes |
|---|---|
| A new project without colours, or "redesign it" | yes |
| The user names the colours as a problem | yes, also without a redesign |
| Today's colours have a break, or a read finds them to be the fault | one question: "Your small grey text is hard to read, for example *Updated 3 min ago*. Repair only that grey (Recommended) / show me new colours / leave it." |
| "Make it better", a new part, a fix | no; the project's colours |
| "Keep my colours" | no, and not offered again for that screen |

- The run `Problems:` of a screen that exists writes today's colours from the style file as a table (hand-off folder)
  and runs `trickster palette check`; each break is a problem with its number.
- With looks: after the pick of one. Without: after `Problems:`, on a picture of today's main section.
- Not run: one line in `## Screen brief`, `Colours: kept, <why>`.

## The table

`| Role | Light | Dark |`, only the columns the project has. A cell is a colour or a name from the style file
(`--accent`); `kept` after it marks the user's own colour.

| Job | Roles |
|---|---|
| Ground | `page`, `surface`, `raised` |
| Lines | `line`, `control line`, `focus` |
| Words | `text`, `muted text`, `text on accent` |
| Accent | `accent`, `accent hover` |
| Meaning | `good`, `warning`, `bad` |

A brand colour goes in first, marked `kept`; the empty roles come from one system below.

## Sources

| System | Values (raw) | Licence, read | Good at |
|---|---|---|---|
| [Radix Colors](https://www.radix-ui.com/colors) | https://raw.githubusercontent.com/radix-ui/colors/main/src/light.ts and `dark.ts` beside it | MIT, 2026-12-24 | 12 steps with a job each; many greys and accents |
| [GitHub Primer](https://primer.style/foundations/color) | https://raw.githubusercontent.com/primer/primitives/main/src/tokens/base/color/light/light.json5 and `dark/dark.json5` | MIT, 2026-12-24 | tools used all day; calm |
| [IBM Carbon](https://carbondesignsystem.com/elements/color/overview/) | https://raw.githubusercontent.com/carbon-design-system/carbon/main/packages/colors/tokens/colors.tokens.json | Apache-2.0, 2026-12-24 | dense data, strong contrast |
| [USWDS](https://designsystem.digital.gov/design-tokens/color/overview/) | https://raw.githubusercontent.com/uswds/uswds/develop/packages/uswds-core/src/styles/tokens/color/_blue.scss and `_<family>.scss` beside it | public domain (CC0), 2026-12-24 | public pages, easy reading |

A line older than `referenceMaxAgeDays` is read again first. Not reached: the message says so, today's colours stay.

## The run `Palettes:`

The ux-reviewer. The user is never asked to pick a system.

1. Fetch the raw file with the shell, take the values by script, never from a summary.
2. `trickster palette check <file>`. A source colour that breaks a pair gives way to the next step of the same scale, and
   the table says so (`green: step 12 instead of 11, to be readable`). No step passes: leave that palette out. A break of
   a `kept` colour is a note.
3. Draw two or three palettes on the same real section, side by side in one picture, with the user's words and data,
   light and dark if the project has both, today's colours beside them with one line on what is hard to read. The
   palettes differ clearly (calm, strong, warm).

## The message

Under each picture, the reason from the user's answers, for example: "1 Calm (Recommended): quiet, for a tool you open
every morning. Colours from GitHub's own design system." No ratio, role name or hex value. The answer: a number, a mix
("the second, with the green of the first", checked again) or "keep mine".

## The pick

- Until the build: the table under `## Colours` in the story's spec.
- The builder writes the values into the style file and the table with their names into the project's own `screen-look`
  file (rule `screen-look`; none yet: this build makes it), in one commit.
- The picture check runs `trickster palette check <screen-look file> --css <style file>` when the change touches the style
  file, and always after a pick. A break or exit 2 is a `fix`.
- At night: a story with looks draws no palettes, its look is picked first. One without looks draws them; the pick waits
  in the report.
