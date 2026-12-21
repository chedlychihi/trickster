# One next list (#1117)

`trickster story next-list` prints up to six To do stories: blockers in planner order, the owner's named goal steps,
active tracks in their stored order, then the planner's remaining stories. Mains include their To do parts in number
order; each story appears once. The shared `nextList(state)` orders an already-read snapshot without printing or
changing it. The CLI loads it only for this verb; screens will adopt it in #1115 step 2.
