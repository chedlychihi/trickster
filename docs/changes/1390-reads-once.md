# The watch and the cost count read their data once (#1390)

- One watch read asks for the work profile once, and a head's history once for the life of the watch.
- The cost count goes through the facts once, not once per agent.
- Answers are unchanged.
