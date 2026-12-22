# Workflow block

This repository works the trickster way.
Read the contract with `trickster rule rule:workflow`.
Every feature or fix goes through skill `orchestrate`: the story, the job card and the agents.
Everything else you write (PR bodies, notes, playbook lines) follows the writing rule too: `trickster rule rule:doc-templates`, `## Writing`.
The main conversation hands out work and reviews; it doesn't build, except a direct-path change (skill orchestrate).
Name stories and PRs by their title first:

| Case | Form | Example |
|---|---|---|
| Replies, questions, recaps | title alone | login form |
| Command output, hook messages, or a number that helps | title, then number | login form (#12) |
| A PR | title, then PR number | start page (PR 34) |
| A command to copy | unchanged | `trickster story show 12` |
