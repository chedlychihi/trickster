<!-- template: spec -->
# A motion system for new looks (value 8 of the colour system)

Concept: motion system (a few movements, each with one job and one time, the same on every page).
The user, 24-12: "file this with the color palette story, the motions is also provided by trickster during reworks, redesigns or improvements"; to the play-back: "Yes, exactly".

## When

| Case | Motion |
|---|---|
| A redesign, a rework, a new project without motion | yes: after the pick of the look and the colours |
| The user says a screen feels stiff, jumpy or sloppy | yes, also without a redesign |
| "Make it better" and the project has no motion set | one of the offers in the user's first round: "Light motion: what opens, moves or changes glides instead of jumping. Costs one more round" |
| The project has its set | no question; the set is used for what the change adds |
| A small fix, "keep it still" | no; the answer stands in `## Screen brief` and is not asked again for that screen |

## The set
Only a row the project's pages need. What happens on the page chooses the movement, never the wish for one.

| Name | When | What moves |
|---|---|---|
| Open | a part opens or closes in its place | the height; what is below moves along |
| Place | an item changes its place | it glides from the old place to the new one |
| Slide | next and previous of the same kind, a panel at the side | it comes in from the side it belongs to, out the same way |
| Appear | a menu, a window, a message | a fade with a small rise |
| Change | a value, a bar, a finished step | the bar grows, the mark appears once |

## From where
The new rule `motion-system` lists the guides, a line each: link, raw address of the values, licence, date. Read 24-12:

| Guide | Values | Licence |
|---|---|---|
| IBM Carbon, `packages/motion/tokens/motion.tokens.json` | 70, 110, 150, 240, 400, 700 ms; a quiet curve ("productive") and a lively one ("expressive") for moving, coming in, going out | Apache-2.0 |
| Material Design 3, `tokens/versions/v0_192/_md-sys-motion.scss` | 50 to 200 ms short, 250 to 400 ms medium; standard and emphasized curves | Apache-2.0 |

- Two strengths, both from one guide: **quiet** (110 to 150 ms, the quiet curve) for a tool people work in, **lively** (150 to 240 ms, the lively curve) for a page visitors see. A bigger way takes the longer time. Nothing on a page takes over 400 ms.
- The run takes the values by script from the raw file; no time and no curve is invented.

## How the user chooses
- The run `Motion:` of the ux-reviewer makes one page file with the user's own main section, their words and data, three times: today, quiet, lively. A click plays each; it opens without a server and loads nothing from outside.
- The message: "Open the page and click each one: `1 Quiet (Recommended): for a tool you open every morning. 2 Lively: for visitors who see it once. Or leave it as it is`". No time or curve in the message.
- The page starts still. On a computer that has motion turned off it says so, and plays only on a click there.
- A draft read checks the page before the user gets it, as any drawing.
- At night nothing is chosen: the page waits in the report.

## Rules for every movement
1. Nothing waits for it: a click counts at once, a second change goes on from where the first stands.
2. The first drawing of a page moves nothing. Nothing moves without a change; no loop, no bounce.
3. With `prefers-reduced-motion` the end state stands there at once, and nothing is lost: what the movement said is also said by a word, an icon or a colour.
4. Only `transform`, `opacity` and colour move, and the height of what opens.
5. A page uses the names (`--motion-open`), never a time of its own.

## Where it stays, and the check
- `## Motion` in the project's `screen-look` file: strength, guide, one row a movement with its name in the style file. The builder writes it in the commit that builds it, next to the colours.
- The picture check, when the change touches a style file: a time or curve written out instead of a name is a `fix`; the changed part is played once with motion turned off, and a missing end state is a `fix`.
- Trickster's own dashboard has its set already ("Board follow-ups", #1271); it is the first example, not changed here.

## Not included
- Scroll effects, parallax, animated drawings, sound, page-to-page transitions.
- A package for animation: the platform's own transitions do all of the set.

## Tests (journey motion-texts, in `test/docs/colour-system.test.js`)
1. the run `Motion:` stands in the table of runs, after `Palettes:`; the example message and the offer stand in the texts
2. each guide has link, raw address, licence and date; the times of the two strengths are among the guide's own values
3. rule `web-design` points to the set instead of its own two times
