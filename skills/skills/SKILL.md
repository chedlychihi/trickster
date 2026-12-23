---
name: skills
description: "Use when the user types /skills or asks which commands or skills they can use in the workflow."
---

# Skills

Print this table as it is: the commands the user types. A new user-typed skill adds its row here.

| Command | What it does |
|---|---|
| `/orchestrate` | Start or continue a session: sync, checks, the sweep, the batch question, agents and ships. |
| `/questions` | The open questions, four at a time, each answer recorded. |
| `/checkup` | A quick overview: running, in progress, Next, needs you, merged today. |
| `/recap [period]` | What is new, better and fixed, and what it does for you. |
| `/hotfix` | Fix a live bug from the live branch, then merge it back into the base branch. |
| `/session-end` | Settle running work, clean stories, rank Next and leave a hand-off for the next session. |
| `/assess` | Judge a part from both sides (defender and critic) or compare it with another folder; the top 5 improvements. |
| `/regroup` | Overlapping open stories on one area become a few stories in one track, on one yes. |
| `/extend` | Add your own agent or skill, for example a check that runs after each build. |
| `/where` | The walkthrough (the daily loop, where to look, the modes, Codex), where things live, the workflow's words. |
| `/trickster:setup how` | Change how trickster works for you: a ready set, then topics. |
| `/sync` | Bring this clone onto the latest base branch and say which rules changed. |
| `/retro` | Weekly or after a release: what went wrong, what helped, what to change. |
| `/docs-check` | Check that the docs and skills still match the code. |
| `/project-cleanup` | Free space: old runs, merged worktrees and branches. |

Then the Claude Code ones that help: `/btw <question>` asks a side question without adding it to the session;
`/rewind` goes back to an earlier point after a wrong turn; `claude --from-pr <n>` reopens the session that built a PR.

Then one line: the others (`feature-build`, `ship-a-branch`, `ci-failure`, `reuse-first`, `worktree`,
`windows-shell`, `pr-format`) run by themselves when their moment comes; a project's own skills (and its overrides,
`trickster doctor`) join them.
