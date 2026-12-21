# Tracks list only open stories in the plan's order (#1127)

- A track lists its open stories in the plan's order (`orderOf`, `scripts/story/next-list.js`); done stories fold into a count: `Merged: N` on `trickster story status`, the bar `N of N done` on the Plan panel (part A, #1158).
- The Plan panel's track head also shows `N open` on its right (`nothing left` when none); "Show more" counts open stories only, so merged ones no longer make a false button. `/api/state` and `GET /api/plan` tracks carry `open` (part B, #1159).
- The Board's To do column follows the same `orderOf` list: `Next in the plan` holds the first 6, then each track's stories, then `Other` (part C).
- No config or state format change; assets rebuilt with the dashboard source.
