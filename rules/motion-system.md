# Motion system: a few movements for a new look

Each movement has one job and one time, the same on every page. CSS does the set; no animation package. No scroll
effects, parallax, animated drawings, sound or page-to-page transitions. Trickster's own dashboard keeps its own.

## When

| Case | Motion |
|---|---|
| A redesign, a rework, a new project without motion | yes, with the sections |
| The user says a screen feels stiff, jumpy or sloppy | yes, with the one section draft of `Way: short` |
| "Make it better", no set yet, a part that opens, moves or changes | one more choice in the offers question, never its own: "Light motion: what opens or moves glides instead of jumping, as in IBM's tools. A little more to build" |
| The project has its set | no question; used for what the change adds |
| A small fix | no |

"No" or "keep it still" holds for the project: `## Motion`: `none, <dd-mm>` in its `screen-look` file, written with the
next build (until then on the story). Not offered again; the user can ask any time.

## The set

Only the rows a project needs. From [IBM Carbon motion](https://github.com/carbon-design-system/carbon/tree/main/packages/motion)
(`tokens/motion.tokens.json`, Apache-2.0, read 2026-12-24); nothing is fetched during a story. Which movement takes
which time is our own choice.

| Movement | When | What moves | Name | Quiet | Lively |
|---|---|---|---|---|---|
| Open | a part opens or closes in place | the height; what is below moves along | `--motion-open` | 150 ms | 240 ms |
| Place | an item changes place | glides from old to new | `--motion-place` | 150 ms | 240 ms |
| Slide | next and previous, a side panel | in from its side, out the same way | `--motion-slide` | 150 ms | 240 ms |
| Appear | a menu, window, message | fade with a small rise | `--motion-appear` | 110 ms | 150 ms |
| Change | a value, bar, finished step | the bar grows, the mark appears once | `--motion-change` | 110 ms | 150 ms |

Quiet ("productive") for a tool people work in, lively ("expressive") for a page visitors see.

| Curve | Moves `--motion-ease` | Comes in `--motion-ease-in` | Goes out `--motion-ease-out` |
|---|---|---|---|
| Quiet | 0.2, 0, 0.38, 0.9 | 0, 0, 0.38, 0.9 | 0.2, 0, 1, 0.9 |
| Lively | 0.4, 0.14, 0.3, 1 | 0, 0, 0.3, 1 | 0.4, 0.14, 1, 1 |

## How the user chooses

- With `Motion: yes` in its brief the run `Sections:` also makes one page from the main section it drew: without motion,
  quiet, lively. The same draft read opens it; the user answers in the same round as the sections.
- One file, `.trickster/handoffs/<id>-drafts/motion-<screen>.html`: their rows, no secret, nothing from outside, usable
  by tap at 375 px. Send the file with the question, never only its path. Delete it at the yes to the spec.
- The message: "Open the page and tap each one. `1 Quiet (Recommended): for a tool you open every morning. 2 Lively: for
  visitors who see it once. Or no motion`". No time or curve in it.
- It cannot be opened there: answer from the words, or "later" (then the build has no new motion).
- The page says, when animations are off on the device: "Your device has animations turned off. You can try them here,
  but your finished pages will stand still on this device until you turn them on."
- At night: made only where sections are drafted; it waits in the report.

## Rules for every movement

1. Nothing waits for it: a click counts at once, a second change goes on from where the first stands.
2. The first drawing moves nothing, nor do changes that came while the tab was hidden. Nothing moves without a change;
   no loop, no bounce.
3. With `prefers-reduced-motion` the end state stands at once, and what the movement said is also said by a word, an
   icon or a colour.
4. Only `transform`, `opacity` and colour move, and the height of what opens.
5. A page uses the names, never a time of its own.
6. More than 6 items change place at once: they stand in the new place without gliding.

## Where it stays, and the check

- Until the build the pick is one line in the story's spec, `## Motion`: `quiet, <dd-mm>`. The builder writes `## Motion`
  into the project's `screen-look` file (strength, source, one row a movement with its name) in the commit that builds it.
- The builder's test holds rules 1 and 2: open, close half way, it ends closed; the first drawing is still.
- The picture check, when the change touches a file of `ui.files` and the project has a set:
  - in the diff, a time or curve written out, `infinite`, `transition: all`, or a move outside rule 4 is a `fix`;
  - `trickster shot --still --steps <file>` takes the changed part with motion off: a missing end state is a `fix`.
