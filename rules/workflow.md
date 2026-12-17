# Workflow

1. Put every feature or fix on the story list as a story.
2. Agree a spec (skill feature-build); skill orchestrate runs the story, its job card and the agents.
3. Send the spec and Test plan to the test-writer agent: failing tests first.
4. Send the job card to the builder agent or Codex to build from those tests.
5. Run trickster check --light; an agent that did not build the change reviews beside it, and a red check with the findings is one fix round.
6. A reviewer's APPROVED counts once the check at its sha is green.
7. Run trickster ship to open the PR.
8. Run trickster merge when the review and merge gates pass.

The main conversation hands out work and reviews; it doesn't build, except a direct-path change (skill orchestrate).
Messages to the user (rule chat-messages): only news; one sentence or a table.
The question stands last; a failure, a warning or a question in full.
