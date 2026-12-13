# Workflow

1. Put every feature or fix on the story list as a story, in the Inbox first.
2. Sort the Inbox with skill triage: where each story goes and whether it needs a spec.
3. Agree a spec with a Test plan (skill feature-build); skill orchestrate runs the story from there.
4. Send the spec and Test plan to the test-writer agent: failing tests first, before implementation.
5. Send the job card to the builder agent or Codex to build from those tests.
6. Run trickster check --light and fix any failures; an agent that did not build the change reviews it beside the check.
7. A reviewer's APPROVED counts once the check at its sha is green; a risky route needs the security review too.
8. Run trickster ship to ship the checked branch and open its PR.
9. The PR waits for its required check and the review gates.
10. Run trickster merge when the review and merge gates pass.

The main conversation hands out work and reviews; it doesn't build, except a direct-path change (skill orchestrate).
