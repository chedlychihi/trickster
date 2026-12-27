<!-- template: spec -->
# A motion system for new looks (value 8 of the colour system)

Concept: motion system (a few movements, each with one job and one time, the same on every page).
The user, 24-12: "file this with the color palette story, the motions is also provided by trickster during reworks, redesigns or improvements"; to the play-back: "Yes, exactly".

## Spec values

## When

| Case | Motion |
|---|---|
| A redesign, a rework, a new project without motion | yes, with the sections |
| The user says a screen feels stiff, jumpy or sloppy | yes, with the one section draft of `Way: short` |
| "Make it better", no set yet, and the change has a part that opens, moves or changes | one more choice in the offers question, beside the allowed offers, never a question of its own: "Light motion: what opens or moves glides instead of jumping, as in IBM's tools. A little more to build" |
| The project has its set | no question; the set is used for what the change adds |
| A small fix | no |

- "No" or "keep it still" holds for the project: `## Motion`: `none, <dd-mm>` in its `screen-look` file, written with the next build (until then on the story). It is not offered again; the user can ask for it any time.

## The set
What happens on the page chooses the movement, never the wish for one. Only the rows a project needs.

| Movement | When | What moves | Name | Quiet | Lively |
|---|---|---|---|---|---|
| Open | a part opens or closes in its place | the height; what is below moves along | `--motion-open` | 150 ms | 240 ms |
| Place | an item changes its place | it glides from the old place to the new one | `--motion-place` | 150 ms | 240 ms |
| Slide | next and previous of the same kind, a panel at the side | in from the side it belongs to, out the same way | `--motion-slide` | 150 ms | 240 ms |
| Appear | a menu, a window, a message | a fade with a small rise | `--motion-appear` | 110 ms | 150 ms |
| Change | a value, a bar, a finished step | the bar grows, the mark appears once | `--motion-change` | 110 ms | 150 ms |

- From IBM Carbon, `packages/motion/tokens/motion.tokens.json` and `src/tokens.ts` (Apache-2.0, read 2026-12-24). The values stand in the new rule `motion-system` with link and date; nothing is fetched during a story. Which movement takes which of its times is our own choice.
- Curves: `--motion-ease` moves, `--motion-ease-in` comes in, `--motion-ease-out` goes out.

| | Moves | Comes in | Goes out |
|---|---|---|---|
| Quiet ("productive") | 0.2, 0, 0.38, 0.9 | 0, 0, 0.38, 0.9 | 0.2, 0, 1, 0.9 |
| Lively ("expressive") | 0.4, 0.14, 0.3, 1 | 0, 0, 0.3, 1 | 0.4, 0.14, 1, 1 |

- Quiet for a tool people work in, lively for a page visitors see.

## How the user chooses
- No run of its own. With `Motion: yes` in its brief the run `Sections:` also makes one page from the main section it drew: without motion, quiet, lively. The same draft read opens it, and the user answers in the same round as the sections.
- The page is one file, `.trickster/handoffs/<id>-drafts/motion-<screen>.html`: their rows, no secret, nothing loaded from outside, usable by tap at 375 px. The file itself is sent in the message with the question, never only its path. It is deleted at the yes to the spec.
- The message: "Open the page and tap each one. `1 Quiet (Recommended): for a tool you open every morning. 2 Lively: for visitors who see it once. Or no motion`". No time or curve in it.
- It cannot be opened there: the user may answer from the words, or say "later"; then the build has no new motion.
- Animations off on this device: the page says "Your device has animations turned off. You can try them here, but your finished pages will stand still on this device until you turn them on."
- At night: made only where sections are drafted (a change without looks); then it waits in the report.

## Rules for every movement
1. Nothing waits for it: a click counts at once, a second change goes on from where the first stands.
2. The first drawing of a page moves nothing, nor do changes that came while the tab was hidden. Nothing moves without a change; no loop, no bounce.
3. With `prefers-reduced-motion` the end state stands there at once, and what the movement said is also said by a word, an icon or a colour.
4. Only `transform`, `opacity` and colour move, and the height of what opens.
5. A page uses the names, never a time of its own.
6. More than 6 items change place at once: they stand in the new place without gliding.

## Where it stays, and the check
- Until the build the pick is one line in the story's spec, `## Motion`: `quiet, <dd-mm>`. The builder writes `## Motion` into the project's `screen-look` file (strength, source, one row a movement with its name) in the commit that builds it.
- The builder's test holds rules 1 and 2: open, close half way, it ends closed; the first drawing is still.
- The picture check, when the change touches a file of `ui.files` and the project has a set:
  - it reads the diff: a time or curve written out, `infinite`, `transition: all`, or something moved outside rule 4 is a `fix`;
  - `trickster shot --still --steps <file>` takes the changed part with motion turned off: a missing end state is a `fix`.
- New flag `trickster shot --still`: the page is told `prefers-reduced-motion: reduce` before it loads, also without `--steps`.
- Rule `web-design`: "**Motion**: the project's set (rule `motion-system`). No set yet: what already moves stays, a new part that must move takes the quiet times; none with `prefers-reduced-motion`."

## Not included
- Scroll effects, parallax, animated drawings, sound, page-to-page transitions.
- A package for animation: CSS does the set, Place needs a few lines of the project's own script.
- Trickster's own dashboard: it has its own set and times ("Board follow-ups", #1271), not changed here.

## Test plan
Journey motion-texts (in `test/docs/colour-system.test.js`):
1. `Motion: yes` stands at the run `Sections:`; the example message and the offer stand in the texts
2. each time and curve of rule `motion-system` is one of Carbon's published values, written in the test
Journey still-shot (a case in `test/unit/picture-steps-shot.test.js`):
3. `--still --steps` on a page with a movement → the picture shows the end state, and the page saw reduced motion before its first drawing

## Status
Built 24-12 (#1278).
