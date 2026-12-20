# Workflow block

This repository works the trickster way.
Read the contract with `trickster rule rule:workflow`.
Every feature or fix goes through skill `orchestrate`: the story, the job card and the agents.
The main conversation hands out work and reviews; it doesn't build, except a direct-path change (skill orchestrate).
Name stories and PRs by their title first:

| Case | Form | Example |
| --- | --- | --- |
| Prose: replies, questions, recaps | title alone | login form |
| The number helps the reader act or tell titles apart | title, then number | login form (#12) |
| Command output and hook messages | title, then number | login form (#12) |
| A PR | title, then PR number | start page (PR 34) |
| A command to copy | unchanged | `trickster story show 12` |
