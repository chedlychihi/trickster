# Planning gets simpler (#1492)

## Part A: deep question rounds before a spec

| Before | Now |
|---|---|
| Play-back, scope round, assess and UX questions as separate steps | Deep question rounds before the draft: no limit, until nothing is open and you have nothing to add |
| Draft, critic, Q&A | Rounds, draft, critic, yes; a finding that changes what you get is its own round |
| Specs written ahead of their turn | A spec is written when the story's turn comes, or in the night's preparation |
| Assess asked on every story | Offered in one line of a round, only when it pays off |
| Hotfix report step asks the assess question | It does not |

## Part B: planning and session start as moments

| Before | Now |
|---|---|
| Sweep, replan and skill `regroup` | One planning step: one table, one yes (`trickster next planning`) |
| A session start asked "continue, move the line or look at the Inbox?" | It says what is next and goes on (`trickster next session-start`) |
| Planning was offered in several places | One line: `Planning is due: trickster next planning` |
| A blocker or a wanted idea started a replan | It moves one story |

## Part C: the re-check of old points goes

| Before | Now |
|---|---|
| `story points`, the daily job and the `Points:` status line; a start or a card was refused for unchecked lines | Gone: nobody checks old lines (`story points` is refused) |
| Setting `pointsDays` | Gone: config format 28 removes it from the project and from this clone's settings; run `trickster update` |

## Part D: unused list parts are gone

| Before | Now |
|---|---|
| `story decision`, `decisions`, `round` | `story log <id> --kind decision "<text>"`; the two files stay, no longer read |
| A track's "still to do", `add --from-track`, `step move --to track` | An idea on the track; open lines become ideas at the update |
| Milestone, "next up", release priority, `release-import` | The list's order and the ship-blocker mark; old values become a note on their story |
| Stories of another clone copied into the list | Not copied; their merges are still recorded |
