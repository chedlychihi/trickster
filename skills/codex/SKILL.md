---
name: codex
description: Use when a story's job card should run with Codex or a finished job needs collection and review.
---
# Codex jobs

Save a complete card for `codex` or `either` after the spec and test-writer's tests-written fact.
Run `trickster codex run <story>` in the background; the card goes over stdin to a full clone outside the repository.
Codex is optional: auto uses the same PATH detection as init; off commands say so and do nothing.

Read the report, then `trickster codex collect <story>`. Collection verifies failing tests before implementation,
checks the final tree byte for byte, runs the approved lanes and commits in the job clone. The source stays untouched.
The Codex inbox shows available cards, running, done, red and collected jobs; Changes shows the actual job diff.
Review it against the card with card-reviewer, address every Open after this job item, then use the normal ship gate.
The sandbox settings and patch contract are in [codex-prompt-rules.md](codex-prompt-rules.md).
