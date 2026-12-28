# Night and Away
Covers: scripts/lib/workflow-mode.js, scripts/story/night-status.js, scripts/story/needs-you.js

How work goes on without you, and how much of it runs at once. The steps a session follows: skill `orchestrate` (`modes.md`, `preparation.md`, `notice.md` "Slots").

## Main rules

1. Only your typed words start a night, and it ends at its clock time.
2. Questions come before you leave; after that the recommended answer is taken.
3. No setting or switch that protects something is loosened while you are gone.
4. A merge needs green checks, an independent approval and auto merge on.
5. In the morning you get a short report, then the open questions.

## Agreed to go (28-12)

Still in the product; the removal story takes them out and deletes this list.

- Away as its own way (`work --away`): "away until 14:00" starts a night run. Reviewed, green, risky PRs may then merge while you are away by day too, under `autoMerge` and `riskyMerge`.
- The `night` work profile, its numbers, and `trickster work <profile>`.
- One setting for the end of a night (today `modes.morning` and `work.profiles.night.until`).
- The block offered when you leave: one line, "Start a night run?".

## In work

| Story | Changes this page |
|---|---|
| #1078 | Light and Turbo become numbers of Normal |

## Three ways today

| | Night run | Away | Profile `night` |
|---|---|---|---|
| Started by | your "night run until HH:MM" | `work --away <hours\|HH:MM\|open>` | `work night` |
| What it is | the `nightRun` switch; your profile stays | a mode on top of your profile | a set of numbers a night run does not read |
| Ends | at its time, or "night run off" | at its time, or a whole message "back", "stop away", "normal mode" | with Away, or `work normal` |
| Risky auto merge | yes, with `autoMerge` on | never | as your day settings; never while Away is on |

- A night's stages are question round, preparation, build (`modes.md` "Night run").
- The ready list (`trickster story orchestrate --ready`) says how many stories a usual night still lacks; in a night run each ready story shows the hour it should be done, or `spare`.
- 30 minutes before its end nothing new starts. A list done early goes on with the next ready stories.
- At a night's end the closing jobs run by themselves: list check, issue intake, lessons, two proposals (`batch.md` "Night's end").
- What waits for you unattended, and what is only proposed: `modes.md` "Unattended".
- What merges: [Ship and merge](ship-and-merge.md).

## Rules only this page holds

- The leaving offer comes on whole phrases only ("I'm afk", "going to bed", "good night"); single words such as "away" or "gn" never, a question about Away neither (`scripts/hooks/guided-collab.js`).
- Away is never a default mode. Without an end it lasts at most 24 hours; an unreadable end ends it (`scripts/lib/workflow-mode.js`).
- After Away's time ran out, merging, approving a lane and restarting the dashboard wait for your next message.
- Away plans stories in list order while their estimates fit the longest of `modes.awayLengths`, never one without an agreed spec (`scripts/story/needs-you.js`).
- Low priority is for agents' own work only; check, ship and merge lanes always run at normal priority.
- Unattended, a risky PR is merged only by the main conversation or trickster's own start.
- An exact line you type yourself (`set <key> <value>` for `heavySlots`, `work.*` or `modes.*`; `work <profile>`) works at once at night, unless it loosens a safety check. An agent can do neither (`scripts/settings/typed.js`).
- A looser switch typed at night is refused; "auto merge on" and "night run until …" pass (`scripts/lib/switches.js`, `awayOk`).

## Usage limits

| Limit | Set by | Stops work |
|---|---|---|
| Weekly stop `modes.usageCap` (85), day and night, any profile | config, `trickster set` for this clone, or your phrase "night run until 07:00, cap N" (it stays after the night) | yes |
| Day estimate, 12.5% per day since your reset | computed | never |

## Work profiles

`trickster settings` shows and sets every knob under `work.profiles.<name>`. A value set that way counts in this clone
only (all its worktrees); the merge gate and CI read the committed config (`scripts/lib/settings.js`).

| Profile | builders | heavy | priority | stories in flight |
|---|---|---|---|---|
| light | 0 | 1 | low | 2 |
| normal | 2 | `heavySlots` | normal | 6 |
| turbo | 3 | `heavySlots` | normal | 8 |
| night | 2 | `heavySlots` | normal | 8 |

| Other knobs | Meaning |
|---|---|
| `builderCheck`, `builderCheckOn` | the builder's check before done, and where it runs ([checks](../checks.md)) |
| `specReady`, `staleSpecs`, `specCases`, `refinement` | how strict the spec gates are |
| `agents.<kind>`, `codexNever`, `codexReviews`, `codexPromptPaths` | model, effort and number per agent; what Codex takes |
| `lessonMin` | repeats before `story lessons` shows a refusal, and stories before it asks about a cause (0 off, 2 to 20) |
| `handoffDir` | where hand-offs go; a folder inside the repository |
| `uxFindings`, `recap`, `waitDays`, `cleanup` | design proposals, the recap, held stories, clean-up |

## Morning

- One recap of the whole block (skill `recap`), then skill `questions`, unasked, then what comes next.
- The night report is `trickster story status` and `status.md`, no other file; `story status --night` is the short table while it runs.
