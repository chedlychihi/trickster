# The watch wakes the main conversation only for news (#1375)

- A line the session was told is not printed again while it stays true. If it goes away and comes back, it is news again.
- A held story, or a story whose agent is at work, no longer ends the watch.
- A second watch of the same session waits silently instead of running beside the first.
- A draft pull request that only waits for its check no longer ends the watch; `trickster next` names it.
- "No run comes" is no longer said at once about a branch that just moved.
- A recap line saved before the merge counts.
- An open question asks for a watch once, not again after every watch.
- A red run, a new pull request result and a queued message still end the watch at once. The dashboard and `trickster next` show every step as before.
