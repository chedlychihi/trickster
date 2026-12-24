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
