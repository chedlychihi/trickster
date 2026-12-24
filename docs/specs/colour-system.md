<!-- template: spec v4 -->
# A colour system for new looks: proven palettes that fit together (#1278)

Feature: in a new look or a redesign trickster looks for proven palettes, checks them and shows two or three on the user's own screen.
Targets: none (no screen of trickster changes).
Goal: a project gets colours that belong together and can be read, without knowing anything about colour.
Who: any user whose project has screens, at a redesign or when colours are the problem. Notifications: none. Settings: none new.
Reuse: the design way (`skills/orchestrate/ux-draw.md`), `trickster shot`, `trickster:researcher`, the project's own file of rule `screen-look`.
Not included:
- Trickster's own dashboard: it keeps its colours.
- Charts with many series: they need their own scales.
- Fonts, spacing, corners: rule `web-design` as today.
- Palettes made up by the agent.

**The user, 24-12**: "trickster should search for reliable color palettes that fits together when this helps the redesign or ux improvement"; to the play-back: "yes exactly".
**Concept**: colour system (a few colours, each with one job, checked as pairs).

## Use cases
- Has a new project without colours → Spec value 1
- Asks for a redesign and is tired of the old colours → Spec value 1
- Asks for a small fix, wants nothing else touched → Spec value 1
- Wants to know where the colours come from → Spec value 2
- Has a brand colour that must stay → Spec value 4
- Cannot tell red from green → Spec value 5
- Chooses with their eyes, not from hex numbers → Spec value 6
- Adds a page next month → Spec value 7

## User journeys
First and daily:
- 1. The user asks for a redesign and picks a look 2. they see its main section in three palettes 3. they say "the second" 4. the build and every later page use it. → test: palette-check
- 1. The user has one brand blue and nothing else 2. the missing colours are made to fit 3. the blue is untouched. → test: palette-fit
Failure and recovery:
- 1. A palette has grey text nobody can read 2. the check names the pair and the number 3. it is fixed or left out before the user sees it. → test: palette-check
- 1. The sources cannot be reached 2. the message says so, today's colours stay or the brand colour is filled up. → test: palette-texts
Another person or machine: none: the pick stands in the project's own file, a teammate gets it with git
Leaving and off:
- 1. The user says "keep my colours" 2. no palette is shown, the answer stands on the story. → test: palette-texts

## Spec values
**Part A: the check and the fit**

3. **A palette is one table, a role a row.** `| Role | Light | Dark |`; only the columns the project has. A cell is a hex value or a name from the project's style file (`--accent`).

   | Job | Roles |
   |---|---|
   | Ground | `page`, `surface`, `raised` |
   | Lines | `line`, `control line`, `focus` |
   | Words | `text`, `muted text`, `text on accent` |
   | Accent | `accent`, `accent hover` |
   | Meaning | `good`, `warning`, `bad` |

   - A project may leave a role out; a pair with a missing role is not checked and is named.
5. **`trickster palette check <file.md> [--css <file>]`** reads the first such table in the file. Exit 0 without a break, 1 with one, 2 when it cannot read the file, a name or a colour.

   | Pair | At least | Else |
   |---|---|---|
   | `text`, `muted text` on each ground | 4.5 : 1 | break |
   | `good`, `warning`, `bad` on `page` and `surface` | 4.5 : 1 | break |
   | `text on accent` on `accent` and `accent hover` | 4.5 : 1 | break |
   | `accent`, `control line`, `focus` on `page` and `surface` | 3 : 1 | break |
   | `good`, `warning`, `bad` against each other, as seen by everybody and with each of three kinds of colour blindness | a set distance | note |

   - The numbers are WCAG 2.2 AA (1.4.3 and 1.4.11), its formula, no rounding up: 4.49 is a break.
   - The distance has no official number: it is measured on known good and bad pairs, stands in one place and is only a note. Colour never stands alone anyway (rule `web-design`).
   - A line says it in words: `break: light: muted text on surface is 3.1, needs 4.5`. The last line: `breaks: 1, notes 0`.
   - `--css` finds a name's value in that file: the light one outside a rule whose selector or `@media` has `dark`, the dark one inside. Forms: `#rgb`, `#rrggbb`, `var(--other)`. Any other form is named with exit 2, never guessed.
4. **`trickster palette fit <file.md>`** prints the table with its empty cells filled; a filled cell never changes. It writes no file.
   - At least `accent` and `page` must be there, else exit 2 with that sentence.
   - Greys take the accent's hue with very little of it; `good`, `warning` and `bad` take green, amber and red, moved as light or dark as their pairs of value 5 need.
   - The result passes `palette check`; a cell for which no value passes stays empty and is named.
   - A brand colour too pale for a button on its ground stays as it is; the line says it: `accent #ffd400 on page is 1.4, needs 3: use it for areas, not for words or buttons`.

**Part B: when, from where, and what the user sees**

1. **The palette step runs only when it helps.** After the pick of a look, before the sections:

   | Case | Palettes |
   |---|---|
   | A new project without a colour file | yes |
   | "Redesign it" | yes, today's colours are one of the choices |
   | The user names the colours as a problem | yes, also without a redesign |
   | The colours fail `palette check`, or the draft read or picture check finds them to be the fault | offered in one line with the number: "Your grey text is hard to read (3.1, needs 4.5). New colours, or only repair that one?" |
   | "Make it better", a new part, a fix | no; the project's colours |
   | "Keep my colours" | no, and it is not offered again for that screen |

   - When it does not run, `## Screen brief` has one line: `Colours: kept, <why>`.
2. **Only from proven systems.** The new rule `colour-system` holds the list, one line each with link, licence, date and what it is good at: Radix Colors, GitHub Primer, IBM Carbon, USWDS. Then products like the user's.
   - `trickster:researcher` reads the real values from the source; each palette names system, link and licence. A colour that no source has is made by `palette fit` and marked `made to fit`.
   - A list older than `referenceMaxAgeDays` is read again first.
   - Not reached: said in the message, never replaced from memory.
6. **The user sees two or three palettes on the same real section**, side by side in one picture, with their own words and data, light and dark if the project has both.
   - Every one passed `palette check` first. They differ clearly (calm, strong, warm), the recommended one is first, today's colours stand beside them.
   - Under each: its name, one plain sentence on how it feels and where it fits, its source. Hex values only on request.
   - The answer: a number, a mix ("the second, with the green of the first"; checked again), or "keep mine".
7. **The pick has one home.** The table goes into the project's own `screen-look` file under Look, with the names of the style file, and into that file with the first build. No other place has a colour value.
   - The picture check runs `trickster palette check <screen-look file> --css <style file>` whenever the change touches the style file; a break is a `fix`.
   - At night: the palettes are drawn, the pick waits in the report, nothing changes colour.

## Touches
**Files and callers**:
- A: new `scripts/lib/palette.js` (read, pairs, fit), new `scripts/lib/palette-cli.js`; one line in `bin/trickster.js` and in `scripts/lib/usage.js`
- B: new `rules/colour-system.md`; `skills/orchestrate/ux-draw.md` (the table's row 5), `skills/orchestrate/ux-looks.md`, `skills/orchestrate/ux-built.md`, `rules/screen-look.md`, `rules/web-design.md`, `agents/ux-reviewer.md`, `agents/researcher.md`

**Texts**: `README.md` only if a command list there needs it; new `docs/changes/1278-colour-system.md`.
**Gone or changed**: none: no command, flag or text goes away
**Old tests**: none: no test covers colour rules today
**Lanes**: unit, docs. **Build items**: 4. **Route**: normal (reads files and prints; no hook, no process start).
**In flight**: "Pictures apart" (#1252) changes `ux-draw.md`, `ux-looks.md` and `ux-reviewer.md`: this one starts part B after its merge.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Colours are measured and fitted (values 3, 4, 5) | 2 |
| B | The design way uses it (values 1, 2, 6, 7) | 2 |

Opened by; closed by; noticed by:
- **A**: a palette table; `breaks: 0`; the exit code.
- **B**: a new look or a colour fault; the user's pick in the project's file; the picture check, which measures the built file again.

## Alternatives and non-goals

| Question | Tune | Another way | Drop it | Taken |
|---|---|---|---|---|
| Colours that fit | the fixed rules of today, stricter | make them up from one hue by a formula | leave it to the user | proven systems, the formula only fills gaps |
| Readable | the reviewer's eye | a package for colour | trust the source | a small check of our own: no source promises every pair |
| Choosing | colour squares | a tool to turn knobs | one palette, no choice | the same real section two or three times |

- A copy of the systems' values inside trickster: rejected, it grows old and needs their licence texts.

## Design probe
Relies on it: No: only screen stories that need colours.
Uncovered: A photo behind text cannot be checked by pairs → Not included.
General form: A look value (colour today, type or space later) has a proven source, a measured check and one home.
Wins: No unreadable grey reaches the user; later pages need no colour question.
Cost: One research run and one picture for a redesign; nothing for other stories.
Changeability: Pairs, numbers and roles stand in one table in `scripts/lib/palette.js`.
Loop: The two lines under Parts name it.

## Rollout
- No setting, no migration: without a table nothing is checked, `palette check` says `no palette table in <file>` with exit 2.

## Contract
- New commands `trickster palette check` and `trickster palette fit`; both only read.

## Test plan
Journey palette-check (new `test/unit/palette-check.test.js`):
1. a good table → `breaks: 0`, exit 0; 4.49 and 4.5 → a break and none; a missing role → its pairs named, not checked
2. names with `--css`, light and dark, one through `var()` → the right values; `rgb(…)`, an unknown name, a ring of `var()` → exit 2 with the name
3. red and green of the same lightness → a note for colour-blind users, no break
4. every published palette in the test (one a system, a few steps written in by hand with its link) → the result known from its own documents
Journey palette-fit (new `test/unit/palette-fit.test.js`):
5. only accent and page, light and dark → all roles filled, the two bytes the same, `palette check` clean
6. a pale yellow accent → stays, the sentence is printed; no `page` → exit 2; nothing is written
Journey palette-texts (new `test/docs/colour-system.test.js`):
7. the texts name the step, its cases, the commands as they are called, and every source has link, licence and date
8. a rule text cannot be tried by a test: the first redesign after the merge is the real run

## Critique

## Status
Drafted 24-12, critic next.
