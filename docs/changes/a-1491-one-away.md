# One way to work unattended (#1491)

## State, merging and limits

| Before | Now |
|---|---|
| Away (`work --away`), a night run (`night run until HH:MM`) and the `night` profile | One state, Away, started and ended only by your own chat message |
| `riskyMerge` beside `autoMerge` | `auto merge on` also covers risky PRs |
| Only a night run started risky stories and merged risky PRs | Away does both; checks, approval, tests first and security review stay |
| Nothing new and no merge after the end time | No new story once the time is up; running work is finished and merged |
| A night phrase's `cap` changed the weekly stop for good | `cap N` is the limit of that run only; without it the run limit is the usage at its start plus 12.5, never past the weekly stop |

## Your update

| What you had | What `trickster update` does |
|---|---|
| A running night run | It goes on as Away with the same start and end |
| A running `work --away` | It ends: send "away" again |
| `autoMerge` on, `riskyMerge` off | Auto merge is set off: type "auto merge on" again |
| `work.profiles.night`, `modes.default`, `modes.awayLengths` | Removed, a notice each; new setting `work.profiles.normal.awayHours` (default 2) |
| Your own weekly stop | Kept, with the command that removes it |
