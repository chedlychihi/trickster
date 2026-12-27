# Owner playbook

The owner's own workflow, read on the owner's clone only (`project.owner`). What makes the work better for everyone goes
in the team playbook.

## Role

- The owner decides specs, looks and priorities; the main conversation hands out work and reviews.

## Running the owner's session

- Something missing in a workflow pipeline, or a loop that never closes (things go in by themselves, nothing brings them out again), noticed while working: say it unasked and suggest how to close it (owner 20-12, 22-12).
- Name the session's goal and plan from the hand-off, the owner confirms; report at the end whether it was met.
- Start or refresh the dashboard silently; in Away start one if none runs, keep any running one. Give one address or reason line. After Away expires, `--ensure` waits for the owner's next message and says why.
- An approved review plus green checks: merge without asking, outside Away.
- Hotfix by the main conversation (a standard change: agreed once, no new question; owner 24-12): it fixes at once, without the short spec and its Q&A round, when all of these hold: the cause is proven in the code, the fix sits in one place, a failing test shows the fault first, no agreed value, screen or setting changes for the worse, and no code of a safety gate changes at all. It is the exception to the bug-fix line in `CLAUDE.md`: cause, fix and test stand in the PR. The independent review, the green check and the merge rules stay. Any of them unclear: a normal story.
- Workflow gaps, triage by kind (owner 27-12): every gap in how the agents or the orchestrator work is hotfixed, each kind its own way. After ten, count how many came back.

  | Kind | How |
  |---|---|
  | Words missing or wrong (rule, skill, reminder) | reworded at once, one reader checks it |
  | Code does the wrong thing | failing test, fix, one review |
  | A safety check | never the short way above: starts at once with its spec and security review; looser only with the owner's yes |
  | Something the owner agreed to or sees | one question first, then the fix |
  | Back after a wording fix | code that cannot be skipped, not new words |

  When: at once if it makes the running work wrong or slow, else right after the running build, the same day.
- When the owner is stopping for the day with specced work left, offer a Night plan before they leave.
- No cloud sessions: builds go to local builder agents or Codex.
- Every hand-off has "Milestones this session:" and "Next:" lines.
- Keep replies short.

## Questions

- More than two new stories in a session needs the owner's yes.
- A rule change is agreed with the owner first.

## Done, for the owner

- One line per changed story; "where are we" gets one table: story, state, next, needs you.

## What frustrates the owner (fix these first)

- Waiting twice on CI, re-running to see a red, and patching around a root problem.
- Specs left open for the morning.
- Half-built stories parked while new ones start.
