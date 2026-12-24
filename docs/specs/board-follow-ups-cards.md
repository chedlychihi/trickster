<!-- template: spec -->
# Cards: colour, the joined column, checks rows, report names

A side file of `board-follow-ups.md`, values 2, 3, 4 and 7. Colour is value 4. Drawn in `pictures/board-follow-ups.png`, section 4. Colours are names of `scripts/dashboard/tokens.js`.

| Piece | Colour | Meaning | Value from |
|---|---|---|---|
| Left edge, nobody on it or on hold | `--stage-<id>`, at full strength: Spec, Tests, Building, Checks, Look, Merge | the stage | the column the card stands in |
| Left edge in To do | `--accent` with a place in the plan, else `--line2` | planned, or not | `record.place` |
| Place "2nd", "3rd" | line `--accent-line`, words `--accent-ink`; "Next" stays filled | its place in the plan | `record.place` |
| Track's flag | `--accent`, 45 % inside; the same for every track | the story has a track, its name beside it | the record's track |
| Pause sign | `--yellow-ink` | on hold, the reason beside it | `row.hold` |
| Steps and parts done | `--green`, as on a card in work | done | `record.steps`, `record.parts` |
| "Spec not agreed yet" | the Spec glyph, `--stage-spec` | the spec is still open | `row.agreed` |
| "Tests written …" | a check mark, `--green` | done | `record.testsAt` |
| Check passed | shield and bar `--green` | passed | `record.check` |

## Order of strength

1. Red: red edge and fill. Something is wrong.
2. In work: blue edge and fill, the agent's line. A quiet agent: the same in yellow.
3. Nobody on it: the edge in the colour of its stage, no fill of colour.
4. On hold: the same edge, no card fill, thinner title.

## Rules

- One colour, one meaning on a card: the edge is the stage, violet-blue is the plan (place and track), pale yellow is on hold, green is done.
- A fill of colour means it moves or is wrong: only cards in work, quiet or red have one. It tells a blue edge in Tests or Building from an agent at work, and a yellow edge in Checks from a quiet agent.
- Red never stands for a stage, a track or a hold. The Look edge is orange because that stage waits for the user.
- Every colour has its word or sign beside it; the edge repeats the column's name or the place.
- Grey on purpose: numbers, times, track names, "No track", steps not done, "security", pull request numbers, a To do card without a place, idea lines.
- Contrast on `--card`: edges 5.71 to 9.17, signs 5.71 or more, words 7.6 or more. No text or sign moves, only a word with a new sign starts 18 px later.

## The joined column

- The quick look's up and down keys go through cards and ideas of the column.
- A project's limit for To do stands at the right end of the first section line ("35 of 40 to do").
- A held story above the plan's line, among the first 6 of the plan's order with held ones counted, gets the group `next` from `story-view.js`. It gets no place number, so the other numbers and the Plan's Next stay as they are. Every other held one stays `hold`.
- "n next", "n on hold" and "n new today" are the counts of those sections.
- A section's "n more" shows all its other cards, then says "Show less"; it has no scroll of its own. The column's footer counts every story below the view, folded ones too.
- A jump draws the rows up to that section first. The ideas' three sections are not cut at 5.
- `todo` and `inbox` stay two stages in the data, the story window and every command; the column is joined only where it is drawn, its id on the page is `todo`. In the stage line and as an empty column's narrow rail it says "To do".

## Checks rows

- Checks and Needs you, keyboard: Tab reaches title, number and row; Enter or Space on the row opens it.
- Order: red, running, passed; the newest first in each.
- Head: "1 red, 3 running, 2 passed", only what there is; with passed rows alone "All green". The bar has a green piece for each passed row.
- A passed row says "11 passed, 1 skipped" and "3 min ago", from `endedAt`, which `prs.js` now sends for it too. A pull request without checks has no row. Passed runs of this PC get none.
- All checks are listed, red, running, then passed; the list scrolls, nothing is folded.
- With only passed rows nothing opens by itself. An open row that has left the list counts as none open.
- A closed row is remembered by its key and start time: a new run of it may open again.

## Report names

- The story's title is in the text colour; number, day and time stay as they are.
- "Night report" is only `night-report-*.md`, the worktrees' too, which are missing today.
- `…-spec-reviewer-builder.md` is a "Spec review", part "as its builder"; it takes the newest `critiqued` fact with `pass=builder`, the other file the newest without.
- `isolation-reviewer` is "Isolation review". A verdict's role is read before its "/" (`card-reviewer/windows-process`).
- Facts name a story with or without "a-" before the number: use `localIdOf`.
- A `critiqued` fact without a number is grey.

## Where the two sheets differ from the text

The text counts:

| Sheet, section | It draws | Built |
|---|---|---|
| 1, section 3, "On hold" | 2 cards and "3 more" | up to 5 cards, then "n more" (value 3) |
| 1, section 2, a passed check | the last lines of its log | "Passed in 14 s" and the link; lines are read only for red checks (value 2) |
| 1, section 3, a held story in Next | the place "2nd" | no place number |
| 2, sections 5 and 6 | grey flags, a grey edge and pause sign | the colours of this file |
| 2, last picture of a card | no arrow forward | the arrow stays, dimmed (`board-follow-ups-motion.md`, rule 9) |
| 2, picture window | two frame widths | one frame size for all pictures of a story (value 6) |
| 2, the settled "Spec review" | a grey circle | the grey page of the legend (value 7) |
| 2, a report | a window over the board | as today; the window in the middle is for pictures only (rule 8) |

## Spec values

Values 3, 4, 2 and 7 of `board-follow-ups.md`: the sections above are their detail.

## Test plan

The journeys of `board-follow-ups.md`, "Test plan".

## Status

With `board-follow-ups.md`.
