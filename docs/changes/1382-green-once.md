# The watch keeps quiet about a green run you already know (#1382)

The watch no longer tells a green run when:

- the agent that built the commit has reported it;
- a reviewer is working on the commit or has judged it;
- this clone has merged the pull request;
- the only new commit on top is the merge's own "Version" commit.

It still ends for such a run when there is a next step it has not told you yet, and prints only that step.

It also no longer asks for a reviewer who has already judged the work under such a "Version" commit, or after the merge.

It still ends the watch for every red run (once), for a green run after a red one or after "no run comes", after a
BLOCKED review, and for an approved pull request that waits for your merge (auto merge off). With auto merge on it waits
for the running merge and tells you when the merge is refused.
