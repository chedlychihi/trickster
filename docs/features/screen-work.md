<!-- template: module-note -->
Covers: scripts/story/draft-read.js, scripts/story/drawings.js, scripts/story/drawings-current.js, scripts/story/pictures.js, scripts/story/look-shown.js, scripts/lib/shelf.js, scripts/lib/ui-targets.js, scripts/lib/after-picture.js, scripts/lib/browser.js, scripts/lib/browser-steps.js, scripts/hooks/picture-hold.js, scripts/hooks/look-ok-chat.js, scripts/ship/design-gate.js, scripts/ship/look-gate.js
# How screens are made

## What it does

A screen story is drawn, read, agreed, built and checked. The steps stand in the rules and skills; this page holds the main rules, the holds and the settings. What you see: [screens](screens.md).

### Main rules

1. You say yes to a drawing before a screen is built.
2. Someone other than the builder looks at the drawing and checks the built screen.
3. Nothing you can see is removed without your yes.
4. What waits for you is shown first.
5. The dashboard is dark only.

### The steps and their home

| Step | Home |
|---|---|
| When the UX round runs, Away, story pictures | `skills/orchestrate/ux-round.md` |
| Problems, research, rough looks, sections | `skills/orchestrate/ux-draw.md`, `ux-looks.md`, rule `component-sheet` |
| Draft read and the four lenses | `skills/orchestrate/ux-read.md` |
| Check of the built screen, proposals | `skills/orchestrate/ux-built.md` |
| The screen tried in the running app | `skills/orchestrate/ux-try.md` |
| Lists for drawer and builder | rules `screens`, `screen-drafting`, `screen-building`, `screen-look`, `web-design`, `visual-templates` |
| Colours, fonts, motion | rules `colour-system`, `motion-system` |
| Targets and the screen comparison | rule `feature-spec` |

## Agreed values

A screen change is a changed file that matches `ui.files`. Without `ui` in the config every row below is off.

| Hold | Refuses | Code |
|---|---|---|
| Draft read | agreeing a spec whose pictures no ux-reviewer read as they are now | `scripts/story/draft-read.js` |
| Target pictures | a job card for a screen change without owner-confirmed `Targets:`, or with a picture changed since | `scripts/lib/ui-targets.js` |
| Words only | a `Words:` story whose screen change is more than those words | `scripts/lib/ui-targets.js` |
| After picture | `built` and `ship` without an `After:` picture newer than the last screen commit; `no picture: <reason>` passes | `scripts/lib/after-picture.js` |
| Design check | reviewers and merge until the ux-reviewer approved the built screen as it is; only your own "Skip design check #<id>" lifts it | `scripts/ship/design-gate.js`, `scripts/hooks/picture-hold.js` |
| Look OK (`ui.lookStep`) | merge until you said Look OK to pictures of the current screen; an agent's is refused | `scripts/ship/look-gate.js`, `scripts/hooks/look-ok-chat.js` |

- You give a Look OK with a whole chat message `Look OK` (or `Look OK #<id>`) or on the dashboard, only after the pictures were shown.
- A `Words:` story needs no design check.
- `look-shown` refuses until the design check passes: the pictures come after it.
- With `ui.lookStep` off nothing is asked and no story waits. After the merge, `trickster next` says to send the pictures of a story with an `After:` picture until `look-shown` records them sent (`pictures-sent`).

### Pictures

| Concern | Behaviour | Code |
|---|---|---|
| Drawings | never committed; each spec's live on its own git ref `refs/trickster/drawings/<spec>`, sent by ship | `scripts/lib/shelf.js`, `scripts/story/drawings.js` |
| After the merge | the real screen takes the drawing's place (`Built:`); a spec never loses its only picture | `scripts/story/drawings-current.js` |
| Story pictures | at your yes the targets come onto the story; `Draft:` and `Critic:` ones are working pictures, at most 20, gone seven days after the story is done | `scripts/story/pictures.js` |
| Taking them | `trickster shot` with the installed Chrome or Edge; `--steps` clicks and presses first, `--breaks` names layout faults, `--diff` compares two | `scripts/lib/browser.js` |
| Screenshot lane (opt-in) | `ui.screenshotLane`: every listed page is shot on a check; a failed page makes it red | `scripts/lanes/screenshots.js` |

## Settings

| Setting | Effect |
|---|---|
| `ui.files` | which files are screens; unset: the usual screen file types |
| `ui.uxReviewer: false` | no UX round, draft read or design check |
| `ui.lookStep` | the Look OK hold; setup turns it on for a new project with screens |
| `ui.screenshotLane` | the pictures on each check |
| `ui.reference` | a running page to compare with |
| `ui.tokens`, `ui.browser` | the token file; the browser to use |
| `work.profiles.<name>.uxFindings` | proposals per screen (1-10) and rounds after the build (0-3) |

## Data

| Where | Holds |
|---|---|
| `refs/trickster/drawings/<spec>` | drawings |
| `.trickster/pictures/` | story pictures |
| `.trickster/facts.jsonl` | `look-asked`, `look-ok`, `design-skipped`, verdicts |

## Why it is so

A screen fault is cheapest at the drawing, and the one who drew or built a screen does not see its faults.

## Tests

`test/story/draft-read-gate.test.js`, `test/story/drawings-apart.test.js`, `test/merge/design-gate.test.js`, `test/unit/target-compare.test.js`, `test/unit/picture-steps.test.js`.

## Folded specs

The design, drawing, picture and Look OK specs, deleted on 28-12; git history keeps them.
