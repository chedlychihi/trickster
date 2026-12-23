<!-- template: spec -->
# Three things: the conversion, row by row

Part of `story-three-things.md`.

## Spec values

Every section below, up to the Test plan.

## Conversion

The first row that fits wins.

| Today | After |
|---|---|
| a part or main that is done, never reopened | unchanged; a part gets "was part of #<id>: <title>" in its log |
| a main that was reopened, has open lines of its own, or has a branch (here #965, #967, #20, #34, #84) | stays an open story; its open parts are stories right after it |
| a main whose only merged PR held specs | stays an open story; its open parts as in the next row but one |
| a main with a merged code PR or merged parts | done; its open parts are stories in its place, in their order |
| a main with open parts and nothing merged | a story; an open part without a branch, PR or agent becomes a line and is ended "put into", one with any of them stays a story |
| a main that only groups, with no open part | ended "dropped: was a theme" |
| an idea under a main | stays an idea, "was part of" in its log |
| an idea that has parts (here #689) | stays an idea; its open parts are stories in their place |
| a hold in words / of a done story | "ask the user", asked again after `waitDays` / cleared |
| `tag`, `milestone`, `note` | one log line each |
| resolutions duplicate and moved / wont-do and parked | "put into" / "dropped", with their reason and time |
| open steps that are reports | log |
| track "General" | goes; its stories have no track, and that is no gap any more |

Counts that must match:
- all entries, and ideas by themselves
- open stories before = open after + parts that became lines + mains that ended
- lines before + those parts = lines after
- ends by kind; running work is the same list; each ended part names its line

What no rule can know goes to the clean start: it reopens the test clean-up (#64), which counts as done by its merged parts, and ends the themes that stayed open.

## The page

No page file changes; the server answers.

| Control | After |
|---|---|
| View menu, "Group by: Bigger story" | stays and does nothing useful: all cards stand under "No bigger story" |
| Edit form, "Bigger story" | stays, always empty; what is typed there is not saved |
| "On hold" in "Move to…" | saved as "ask the user" |
| "Not doing" | ends the story as dropped, "not doing (owner, at the dashboard)" |
| its red line while a line is open: `story resolve <id>.<n> <kind>` | the old command answers with `story end <id> dropped --why "<text>"`; it keeps answering until #965 changes the words |
| the tick of a step | recorded as "ticked by you", without a commit: it is the user's own word. No branch is needed. Agents and the main conversation name a commit |
| "stories without a home" with `/triage` | not shown any more: no track is no gap, so the server sends none |

## Test plan

Journey three-update in `story-three-things.md`.

## Status

- 23-12: written after the critic; not tried on the real list yet. A real case of "a hold of a done story": #1187, merged with PR 617, still shown On hold.
