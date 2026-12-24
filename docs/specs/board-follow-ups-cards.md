<!-- template: spec -->
# Colour on the cards

A side file of `board-follow-ups.md`, value 4. Drawn in `pictures/board-follow-ups.png`, section 4. Colours are names of `scripts/dashboard/tokens.js`.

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

## Where the two sheets differ from the text

The text counts:

| Sheet, section | It draws | Built |
|---|---|---|
| 1, section 3, "On hold" | 2 cards and "3 more" | up to 5 cards, then "n more" (value 3) |
| 1, section 2, a passed check | the last lines of its log | "Passed in 14 s" and the link; lines are read only for red checks (value 2) |
| 2, sections 5 and 6 | grey flags, a grey edge and pause sign | the colours of this file |
| 2, last picture of a card | no arrow forward | the arrow stays, dimmed (`board-follow-ups-motion.md`, rule 9) |
| 2, picture window | two frame widths | one frame size for all pictures of a story (value 6) |
| 2, the settled "Spec review" | a grey circle | the grey page of the legend (value 7) |
| 2, a report | a window over the board | as today; the window in the middle is for pictures only (rule 8) |
