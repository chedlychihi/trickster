<!-- template: spec v4 -->
# Colours, fonts and motion for new looks: proven sets that fit together (#1278)

Feature: in a new look or a redesign trickster looks for proven palettes, checks them and shows two or three on the user's own screen.
Targets: none (no screen of trickster changes).
Goal: a project gets colours that belong together and can be read, without knowing anything about colour.
Who: any user whose project has screens, at a redesign or when colours are the problem. Notifications: none. Settings: none new.
Reuse: the design way (`skills/orchestrate/ux-draw.md`), `trickster shot`, the project's own file of rule `screen-look`.
Not included:
- Trickster's own dashboard: it keeps its colours.
- Charts with many series: they need their own scales.
- Spacing, corners, sizes of text: rule `web-design` as today.
- Colours made up by the agent or by a formula.

**The user, 24-12**: "trickster should search for reliable color palettes that fits together when this helps the redesign or ux improvement"; to the play-back: "yes exactly".
**The user, 24-12, on motion**: "file this with the color palette story, the motions is also provided by trickster during reworks , redesigns or improvements"; to the play-back: "Yes, exactly".
**Concept**: colour system (a few colours, each with one job, checked as pairs).

## Use cases
- Has a new project without colours → Spec value 1
- Asks for a redesign and is tired of the old colours → Spec value 1
- Has a screen nobody can read well and does not know why → Spec value 1
- Asks for a small fix, wants nothing else touched → Spec value 1
- Wants to know where the colours come from → Spec value 2
- Has a brand colour that must stay → Spec value 4
- Cannot tell red from green → Spec value 5
- Chooses with their eyes, not from hex numbers → Spec value 6
- Adds a page next month → Spec value 7
- Finds their pages stiff, things jump instead of moving → Spec value 8
- Finds the letters boring or hard to read → Spec value 9

## User journeys
First and daily:
- 1. The user picks a look 2. they see its section in three palettes 3. they pick one, the build uses it. → test: palette-texts
- 1. The user has one brand blue 2. a proven system's greys join it 3. the blue is untouched. → test: palette-check
- 1. They tap none, quiet and lively on a page 2. they pick quiet. → test: motion-texts
- 1. The built page is checked with motion off 2. the open part stands open. → test: still-shot
- 1. They see two font pairs beside today's 2. they pick one. → test: font-texts
Failure and recovery:
- 1. A font file is missing on the built page 2. the check names it. → test: font-missing
- 1. A palette has grey text nobody can read 2. the check names the pair 3. a darker step of the same scale takes its place before the user sees it. → test: palette-check
- 1. The sources cannot be reached 2. the message says so, today's colours stay. → test: palette-texts
Another person or machine: none: the pick stands in the project's own file, a teammate gets it with git
Leaving and off:
- 1. The user says "keep my colours" 2. no palette is shown, the answer stands on the story. → test: palette-texts

## Spec values
**Part A: the check**

3. **A palette is one table, a role a row.** `| Role | Light | Dark |`; only the columns the project has. A cell is a colour or a name from the project's style file (`--accent`), and may end with `kept` (the user's own colour).

   | Job | Roles |
   |---|---|
   | Ground | `page`, `surface`, `raised` |
   | Lines | `line`, `control line`, `focus` |
   | Words | `text`, `muted text`, `text on accent` |
   | Accent | `accent`, `accent hover` |
   | Meaning | `good`, `warning`, `bad` |

   - A role may be missing: its pairs are named, not checked.
4. **A brand colour stays.** It goes into the table first, marked `kept`. The empty roles come from one proven system: the greys, greens, ambers and reds that go with it, and its light or dark text on the accent, whichever can be read.
   - A break caused by the `kept` colour is a note: `kept: accent #ffd400 on page is 1.4: use it for areas, not for words or thin lines`. It stops nothing.
5. **`trickster palette check <file.md> [--css <file>]`** reads the first such table in the file and writes nothing. Exit 0 without a break, 1 with one, 2 when the file, the table or a name cannot be read.

   | Pair | At least | Else |
   |---|---|---|
   | `text`, `muted text` on each ground | 4.5 : 1 | break |
   | `good`, `warning`, `bad` on `page` and `surface` | 4.5 : 1 | break |
   | `text on accent` on `accent` and `accent hover` | 4.5 : 1 | break |
   | `focus` on `page` and `surface` | 3 : 1 | break |
   | `accent`, `control line` on `page` and `surface` | 3 : 1 | note: `needs a word or an icon in it` |
   | `good`, `warning`, `bad` against each other | 0.03 apart | note |

   - The ratios are WCAG 2.2 AA (1.4.3, 1.4.11) with its formula, not rounded up: 4.49 is a break.
   - The last pair is measured for normal sight, red-blind, green-blind and blue-blind (full strength, the matrices of Machado 2009 in linear RGB) as the distance in OKLab. **0.03 is our own number, no standard**, measured 24-12:

     | Pair | Smallest distance | |
     |---|---|---|
     | `#b5493a` and `#6f7a1f` (a red and a green of one lightness) | 0.015 | note |
     | `#9a6700` and `#d1242f` (GitHub's amber and red) | 0.017 | note |
     | `#1a7f37` and `#9a6700` (GitHub's green and amber) | 0.038 | clean |
     | `#d55e00` and `#009e73` (Okabe and Ito, made for colour-blind readers) | 0.110 | clean |

   - It stays a note: even good systems have such pairs, so colour never stands alone (rule `web-design`).
   - Lines: `break: light: muted text on surface is 3.1, needs 4.5`; the last one: `breaks: 1, notes 0, not measured 0`.
   - `--css` finds a name's value. One column: outside any theme rule. Two columns: a rule whose selector or `@media` has `dark` or `light` gives that column, a plain rule the other. Forms: hex, `rgb()`, `hsl()`, `oklch()`, `var()`. A partly transparent colour or another form: the pair is `not measured`, the rest is checked.

**Part B: when, from where, and what the user sees**

1. **The step runs only when it helps.** The ux-reviewer opens it: in its run `Problems:` of an existing screen it writes today's colours from the style file as such a table (hand-off folder) and runs the check; each break is a problem with its number.

   | Case | Palettes |
   |---|---|
   | A new project without colours, or "redesign it" | yes |
   | The user names the colours as a problem | yes, also without a redesign |
   | Today's colours have a break, or a read finds them to be the fault | one question: "Your small grey text is hard to read, for example *Updated 3 min ago*. Repair only that grey (Recommended) / show me new colours / leave it." |
   | "Make it better", a new part, a fix | no; the project's colours |
   | "Keep my colours" | no, and not offered again for that screen |

   - Place: with looks, after the pick of one. Without looks, after `Problems:`, on a picture of today's main section.
   - Not run: one line in `## Screen brief`, `Colours: kept, <why>`.
2. **Only from proven systems.** The new rule `colour-system` lists them, a line each: link, the raw file address of its values, licence, date, what it is good at. Radix Colors, GitHub Primer, IBM Carbon, USWDS.
   - Who: a new run `Palettes:` of the ux-reviewer. It fetches the raw file with its shell, takes the values by script, never from a summary or from memory, runs the check and draws. The user is never asked to pick a system.
   - A colour of a source that breaks a pair is replaced by the next step of the same scale, and the table says so: `green: step 12 instead of 11, to be readable`. No step passes: that palette is left out.
   - A line older than `referenceMaxAgeDays` is read again first. Not reached: the message says so and today's colours stay.
6. **The user sees two or three palettes on the same real section**, side by side in one picture, with their own words and data, light and dark if the project has both.
   - Every new palette passed the check. They differ clearly (calm, strong, warm). Today's colours stand beside them as they are, with one line on what is hard to read.
   - Under each: `1 Calm (Recommended): quiet, for a tool you open every morning. Colours from GitHub's own design system.` The reason comes from the user's answers. No ratio, role name or hex value in the message; they stand in the spec.
   - The answer: a number, a mix ("the second, with the green of the first", checked again), or "keep mine".
7. **The pick has one home.** Until the build it waits as a table under `## Colours` in the story's spec.
   - The builder writes the values into the style file and the table with their names into the project's own `screen-look` file, in one commit; no such file yet: this build makes it.
   - The picture check runs `trickster palette check <screen-look file> --css <style file>` when the change touches the style file, and always after a pick. A break or exit 2 is a `fix`.
   - At night: a story with looks draws no palettes, its look is picked first. One without looks draws them, and the pick waits in the report.

**Part C: motion**

8. **A few movements, chosen the same way.** When, the set, the guides, the page the user tries, the rules and the check: `docs/specs/colour-system-motion.md`.

**Part D: fonts**

9. **Two or three proven pairs, chosen with the colours.** When, the pairs, the download, the place and the check: `docs/specs/colour-system-fonts.md`.

## Touches
**Files and callers**:
- A: new `scripts/lib/palette.js`, new `scripts/lib/palette-css.js`; one line in `bin/trickster.js` and in `scripts/lib/usage.js`
- B: new `rules/colour-system.md`; `rules/screen-look.md`, `rules/web-design.md`, `skills/orchestrate/ux-draw.md`, `skills/orchestrate/ux-looks.md`, `skills/orchestrate/ux-round.md` (the table of runs), `skills/orchestrate/ux-built.md`, `agents/ux-reviewer.md`
- C: new `rules/motion-system.md`, `scripts/lib/browser.js`, `test/unit/picture-steps-shot.test.js`, a line in scripts/lib/usage.js; the same texts as B, after it
- D: `scripts/lib/shot-breaks.js`, `test/unit/shot-breaks.test.js`, `rules/colour-system.md` and the same texts, after B; shares them with C, the second merges main

**Texts**: new `docs/changes/1278-colour-system.md`.
**Gone or changed**: changed `**Motion**: about 200 ms in, 140 ms out` in rule web-design (C): it points to the set; changed its rows Font and Type (D): they point to the project's `## Type`
**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/docs/ui-rules.test.js` | update | the new concept in the design way | B |
| `test/docs/draft-way-texts.test.js` | update | the new run and its place | B |
| `test/docs/phase4b-docs.test.js` | update | command `palette` and the two new rules (spec miss, added by the build) | B, C |

**Lanes**: unit, docs. **Build items**: 7. **Route**: normal (reads files and prints; no hook, no process start).
**In flight**: part B starts after "Pictures apart" (#1252) is merged; part A shares only scripts/lib/usage.js with "A moving project" (#1274): the second merges main.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Colours are measured (values 3, 4, 5) | 1 |
| B | The design way uses it (values 1, 2, 6, 7) | 2 |
| C | The design way offers motion (value 8) | 2 |
| D | The design way offers fonts (value 9) | 2 |

Opened by; closed by; noticed by:
- **A**: a palette table; `breaks: 0`; the exit code.
- **B**: today's colours at `Problems:`, a new look or the user's words; the names in the project's file; the picture check, which measures the built file.

- **C**: a redesign, the user's words or the offer; the names under `## Motion` in the project's file; the picture check.
- **D**: a new look or the user's words; the names under `## Type`; the picture check.

## Alternatives and non-goals

| Question | Tune | Another way | Drop it | Taken |
|---|---|---|---|---|
| Colours that fit | today's fixed rules, stricter | a formula from one hue: nobody has tried the result | leave it to the user | proven systems |
| Readable | the reviewer's eye | a package for colour | trust the source: not every one promises it in WCAG numbers | a small check of our own |
| Choosing | colour squares | a tool with knobs | one palette, no choice | the same real section two or three times |

- A copy of the systems' values inside trickster: it grows old and needs their licence texts.
- A command that fills empty roles by formula: dropped after the critic, it made colours up.

## Design probe
Relies on it: No: only screen stories that need colours.
Uncovered: A photo behind text cannot be checked by pairs → Not included.
General form: A look value (colour today, type or space later) has a proven source, a measured check and one home.
Wins: No unreadable grey reaches the user; later pages need no colour question.
Cost: One agent run and one picture for a redesign; one short check for other screen stories.
Changeability: Pairs, numbers and roles stand in one table in `scripts/lib/palette.js`.
Loop: The two lines under Parts name it.

## Rollout
- No setting, no migration. A project without a table: the command says `no palette table in <file>`; only after a pick is that a fault.

## Contract
- New command `trickster palette check`; it only reads. New flag `trickster shot --still`, with or without `--steps`. New line `break: font not loaded "<name>"` of `trickster shot --breaks`.

## Test plan
Journey palette-check (new `test/unit/palette-check.test.js`):
1. a good table → `breaks: 0`, exit 0; a missing role → its pairs named; no table, an unknown name, a ring of `var()` → exit 2
2. published values: `#ffffff` on `#0090ff` 3.26, `#218358` on `#f9f9fb` 4.49, `#ab6400` on `#f9f9fb` 4.38 → breaks; `#d1d9e0` as control line on white 1.43 → a note
3. a `kept` accent `#ffd400` on white → the sentence, exit 0
4. the four pairs of value 5 → two notes, two clean
5. `--css`: dark only in plain `:root`; dark by default with `.light`; one value as `oklch()`, one through `var()`; a partly transparent one → `not measured 1`, the rest checked
Journey palette-texts (new `test/docs/colour-system.test.js`):
6. the run `Palettes:` stands in the table of runs, both example messages stand in the texts, every source line has link, raw address, licence and date
7. a rule text cannot be tried by a test: the first redesign after the merge is the real run

Journey motion-texts (same file as palette-texts): tests 1 and 2 of its side file
Journey font-texts (same file as palette-texts): tests 1 and 2 of its side file
Journey font-missing (a case in `test/unit/shot-breaks.test.js`): its test 3
Journey still-shot (a case in `test/unit/picture-steps-shot.test.js`): motion turned off shows the end state

## Critique
Critic: spec-reviewer 24-12 at 17a69381, 8 findings, all taken
- 1: the check refused the first sources themselves → accent and control line are notes, a breaking step gives way to the next of its scale (values 2, 5)
- 2: a command that makes colours up → dropped; a brand colour is `kept` (value 4)
- 3: nothing opened it for an existing screen, the pick had no place until the build → values 1 and 7
- 4: no agent had the tools → the ux-reviewer's run `Palettes:`; Touches and old tests completed
- 5: place at night and without looks → values 1, 6, 7
- 6: dark-only projects and other colour forms → value 5
- 7: no method for colour blindness → named and measured, value 5
- 8: words a user does not know → values 1 and 6
Owner: recommended answers, unattended 24-12, values 9c00cbb2, main c45075bbb

Critic: spec-reviewer 24-12 at e87129ed on part C, 6 findings, all taken
- C1: the check could not see motion → `--still`, the diff, the builder's test
- C2: a run of its own → the run `Sections:` makes the page
- C3: two guides, times left to a guess → one guide, a fixed table
- C4: no way to the user, no place for the pick → the file is sent, one line in the spec
- C5: the offer pushed a better one out, a "no" was forgotten → one more choice, a "no" for the project
- C6: many items at once, a hidden tab, two wrong claims → rules 2 and 6, the wording

Critic: spec-reviewer 24-12 at f6d24c2d on part D, 5 findings, all taken
- D1: the browser's own check says yes to a font that is not there → a find of `--breaks`
- D2: letters compared in each story, no tool for it → languages in the table
- D3: which files, a clash with `web-design` → exact files, two rows changed
- D4: the download question had no fixed place → one more choice in a round that happens anyway
- D5: what the pictures show in a new project, which pairs → at most three, by the user's answers

## Status
Parts A and B: tests first 2a7f35c6. Parts C and D added 24-12 after the user's yes, critics in; tests first 82d9e275.
