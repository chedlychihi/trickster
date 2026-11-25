---
name: session-end
description: "Use when the user says /session-end, \"wrap up\", \"finish the session\" or \"end the session\", or before a planned /clear, so the next session picks up through orchestrate."
---

# Session end

Leave the story list as the whole state: the next session runs `orchestrate` and picks up from it alone.

1. **Running work settled.** Each agent: wait for its report if it ends within ~10 min, else ask it to checkpoint (a
   commit on its branch, a "stopped at …" step on its story) and stop it. No process left (servers, test runs, wait
   loops you started).
2. **Stories cleaned.** Skill `checkup` (wrong stages fixed); every story in progress has its stage, no agent, its next
   step, and its open work as tasks (`trickster story task <id> "…"`), never a loose text step.
3. **Next ranked.** The top 3-6 for the next session saved as the batch, in order: `trickster story batch set "<date>
   next" <ids…> --goal "<goal>"`.
4. **Cleanup.** The session's problems as steps on a "[Retro] Session problems <date>" story (the owner's clone only),
   one each with its evidence. Merged worktrees and branches removed (skill `project-cleanup`).
5. **Hand-off.** `trickster story handoff session "<text>"`, five lines: the goal, merged this session, in flight
   (branch, stage), the next stories in order, anything the user must do. The next `orchestrate` prints it first.
   Then one line to the user: "Session saved: /clear, then orchestrate".
6. **Away.** If the user is leaving (not just clearing), offer the block (skill `orchestrate`): "Do the block now /
   later / skip", then "Away for 1 h / 3 h / 5 h / until morning" with the plan.
