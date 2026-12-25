---
name: extend
description: "Use when the user needs an own agent."
user-invocable: false
---

# Extend

The user says in their own words what the project needs ("I need something that tests my tool's commands").

1. First look for an answer that needs no new agent, and say which you found:

   | The wish | Answer |
   |---|---|
   | one command decides it | a lane |
   | a built-in agent does it, but lacks a fact about the project | one line in `CLAUDE.md` or the team playbook, works today |
   | a built-in agent does it, but wrongly for this project | an override |
   | steps the main conversation follows | a skill |
   | a judgement or job of its own, with fresh eyes | an agent |

2. One round of at most 4 questions the wish does not answer: its job, its files, after each build or on request,
   whether its "no" stops the merge. Unsure: it only reports.
3. Write the file in the story's branch, so an update never touches it:
   - Agent `.claude/agents/<name>.md`: head `name` (as the file), `description` starting "Use when", `tools` (listed, never
     `*` or `Agent`; when its "no" stops the merge: `Bash` or `PowerShell`, and no `Edit`), `model`, `effort` (`low` or `medium`); body: read rule
     `agent-traps`, then `## Input`, `## Steps`, `## Limits`, `## Report` (rule `agent-reports`).
   - Skill `.claude/skills/<name>/SKILL.md`: head `name`, `description` starting "Use when"; numbered steps and how it ends.
   - At most 6 KB.
4. `trickster extend check <name>`: fix every fault it names.
5. Try it once on a sample job; for an agent that stops the merge the sample holds one planted fault it must find.
   - An agent: start a fresh agent with the file's text as its brief (a session may not see a new file in another
     worktree). It passed when its hand-off file, newer than the agent file, starts with a status word (`CHANGES` for
     the planted fault). Failed: improve and try again, at most twice, then ask the user.
   - A skill: run it once on a sample. Done: Claude Code calls it by its description, so it needs no entry.
6. An agent that runs after each build:
   `trickster extend place <name> --files "<pattern,pattern>" --result stop|report --tried <hand-off>`
   (`--files` left out: all files; `--result` left out: `report`). An agent on request only needs no entry.
7. The agent's file and `trickster.config.json` go in one PR; the security-reviewer reads it. It counts once it is on
   the base: then `trickster next` names it, and with `stop` the merge waits for its APPROVED.

To remove one: a PR that takes its entry and its file out.
