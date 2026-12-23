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

## Screens

| Control | Changes on the page | Picture |
|---|---|---|
| View menu of the Board | "Group by" goes whole: "None" alone is no choice; the chip and the group heads go too | 1: the open menu with "Show only" alone, at 1440 wide; its confirmed picture today is `dash-12.png` |
| Edit form of a story | the field "Bigger story" goes, "Kind" stands alone | 2: the open form |
| "Not doing" question | its red line names `story resolve`, which is gone | 3: the question for a story that still holds a wish of another story |
| "On hold" in "Move to…" | nothing: same word, the server saves it as "ask the user" | none |

## Test plan

Journey three-update in `story-three-things.md`.

## Status

- 23-12: written after the critic; not tried on the real list yet.
