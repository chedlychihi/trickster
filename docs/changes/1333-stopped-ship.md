# A stopped ship names its next step (#1333)

- When an automatic ship cannot go on, the story log now says to start the shipping agent, in the same words as
  `trickster next`. It no longer says to ship by hand.
- When the ship only waits for an agent that still works on the story, the log says it starts by itself when that agent
  ends.
- `trickster worktree add` on a branch that is already checked out now puts back missing shared links. It leaves
  existing folders and links alone.
