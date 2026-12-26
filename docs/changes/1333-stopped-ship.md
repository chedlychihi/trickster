# A stopped ship names its next step (#1333)

- In four cases the story log of a stopped automatic ship now says to start the shipping agent, not to ship by hand:
  no saved hand-off or PR text, a part of the story still open, no verified pinned copy, and a ship that could not
  start.
- When the ship only waits for an agent that still works on the story, the log says it starts by itself when that agent
  ends.
- `trickster worktree add` on a branch that is already checked out now puts back missing shared links. It leaves
  existing folders and links alone.
