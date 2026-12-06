# Workflow

1. Put every feature or fix on the story list as a story.
2. Use skill `orchestrate` for the story, its job card and the agents that do the work.
3. Send the spec and Test plan to the test-writer agent: failing tests first, before implementation.
4. Send the job card to the builder agent or Codex to build from those tests.
5. Run trickster check --light and fix any failures.
6. Run trickster ship to ship the checked branch and open its PR.
7. Get a review from an agent that did not build the change, started beside the check (its APPROVED counts once the check at its sha is green); resolve its findings with a red check in one fix round.
8. Run trickster merge when the review and merge gates pass.

The main conversation hands out work and reviews; it doesn't build, except a direct-path change (skill orchestrate).
