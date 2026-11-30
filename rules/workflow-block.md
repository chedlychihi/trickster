# Workflow block

This repository works the trickster way.
Read the contract with `trickster rule rule:workflow`.
Every feature or fix goes through skill `orchestrate`: the story, the job card and the agents.
The main conversation hands out work and reviews; it doesn't build, except a direct-path change (skill orchestrate).
To the user, a story is always `#<id> (<short title>)` and a pull request `PR #<n>`, never a bare `#<n>`.
