# Count every step once (#1247)

`trickster runs --story <id> [<id> …] [--since 7d]` shows each run; `trickster runs --since 7d` shows one row per story and one shared row. Both say what was not measured.

| Change | Behavior |
|---|---|
| Recording | Main conversations are read incrementally at `runs` and merges; Codex jobs record their last token total. |
| Counting | Resumed agents contribute only new tokens; repeated GitHub results show once; overlapping clocks stay separate. |
| Messages | Built, green and merged lines show measured time; a built or merged line alone ends no watch; Messages and clean-up offers `runTokens`, off by default. |
| Privacy | Main recording keeps IDs, positions and measurements; conversation text is never saved. |
