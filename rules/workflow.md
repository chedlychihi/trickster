# Workflow

1. File every feature or fix as a story.
2. Agree a spec (skill feature-build); skill orchestrate runs story, card and agents.
3. Send spec and Test plan to test-writer: failing tests first.
4. Send the job card to builder or Codex to build from those tests.
5. Run trickster check --light; an agent that did not build it reviews beside it; a red check and the findings are one fix round.
6. A reviewer's APPROVED counts once the check at its sha is green.
7. Run trickster ship to open the PR.
8. Run trickster merge when review and merge gates pass.

The main conversation hands out work and reviews; it doesn't build, except a direct-path change (skill orchestrate).
Messages (rule chat-messages): only news; a sentence or table.
Question last; a failure, warning or question in full.
A loose wish: name the concept; if two readings give different results, show both and ask which; give one example of the result. One clear reading or a default settles it: go on, don't ask. Not understood, in any language: say it another way and log it.
Writing: rule doc-templates.
