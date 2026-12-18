---
name: codex
description: Use when a story's job card should run with Codex or a finished job needs collection and review.
---
# Codex jobs

Save a complete card for `codex` or `either` after the spec and `trickster:test-writer`'s tests-written fact.
Run `trickster codex run <story>` in the background; the card goes over stdin to a full clone outside the repository.
Codex is optional: auto uses the same PATH detection as setup; off commands say so and do nothing.

First review the Changes view (the job's actual diff, dashboard Codex inbox) and the report against the card with
`trickster:card-reviewer`. Only then `trickster codex collect <story> --yes`: collect runs the job's tests and code on this machine
(no sandbox, with the network and the `env.pass` names), so code you have not read never runs here. Collection
verifies the job's own test files fail before implementation, checks the final tree byte for byte, runs the job tree's approved lanes and commits
in the job clone; the source stays untouched. The Codex inbox shows available cards, running, done, red and collected
jobs. A red job, or one whose runner died, is replaced by the next `run` (the old clone and report kept with a suffix).
Address every Open after this job item, then use the normal ship gate.
The sandbox settings and patch contract are in [codex-prompt-rules.md](codex-prompt-rules.md).
