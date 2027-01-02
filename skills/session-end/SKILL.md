---
name: session-end
description: "Finish this session and leave a hand-off. Use when the user says \"wrap up\", \"finish the session\" or \"end the session\", or before a planned /clear."
---

# Session end

The printed list wins: its steps and its order; skip a step it does not print. No list in this turn? Run
`trickster next session-end`.

"end the session and the night run" is this skill too: the night is off only if this turn's switch line says so, else
ask the user to type `night run off`.

Leave the story list as the whole state: the next session runs `orchestrate` and picks up from it alone. Read rule
`story-writing` before writing; steps are to-dos within "Done when", ideas start in the Inbox, reports use the log.
Write the session report by the writing rule: rule `doc-templates`, `## Writing`.

1. **Running work settled.** Each agent: wait for its report if it ends within ~10 min, else ask it to checkpoint (a
   commit on its branch, a "stopped at …" line via `story log <id> --kind note "<text>"`) and stop it. No process
   left (servers, test runs, wait loops you started).
2. **Stories cleaned.** Skill `checkup` (wrong stages fixed); every story in progress has its stage, no agent, its next
   step, and its open to-dos as steps (`trickster story step add <id> task "<verb …>"`). Notes and decisions use `story log`.
   Each open step is ticked with its commit (`story tick <id>.<n> <commit>`), moved (`story step move <id>.<n> --to <story>`)
   or dropped on the user's yes (`story step drop <id>.<n> --why "<text>"`). Old ideas in the Inbox wait for the next
   planning ("sweep"). No story closes on its own; a lesson that got its home today is closed
   (`story retro close <id>.r<n> --home "<file or #story>"`).
3. **Next ranked.** The list's order is the plan: what was agreed stands above the line (`trickster story line`); a story
   wanted next goes there with `trickster story move <id> first`. Only the user's yes moves the line.
4. **Cleanup.** The session's problems are already on their stories (retro log entries: a red check, a forced fact,
   a refused brief, each recorded by its tool or hook). A conversation-only one (an owner correction, a
   wrong brief) has its playbook line, told to the user: `Playbook: <file> now says …`.
   No Inbox ideas, no links. Merged worktrees and branches removed (skill `project-cleanup`).
5. **Hand-off.** `trickster story handoff session "<text>"`, only what `trickster story status` cannot say (the view
   prints this text under Notes): why the plan stands so, branches and traps, what is left above the line ("#id" each), anything the user must do; then two more lines: "Milestones this session: …" (what reached a new
   state: specs agreed, branches built, PRs merged) and "Next: …" (the first thing to do on resuming).
   Then one line to the user (rule `chat-messages`): "Session saved: /clear, then orchestrate".
6. **Learn** (after the save, so a failure loses nothing; in Away too, asking nothing). Run `trickster story
   learn`; a single "Learn: …" line means nothing to read. Else it prints the pack's path: give the path to agent
   `trickster:prompt-reader` in the background (it reads that file itself), and pass on its first-run line. Wait `learn.timeoutSeconds` (60 s); past it, stop the agent, remove the
   pack (`<state>/tmp/learn-<hash>.json`) and say "Learn: skipped". Its JSON answer goes into a scratchpad file for
   `trickster story learn --apply <file>`, which files the ideas and prints the line to pass on. Learn's ideas and
   step 4's share one cap of 3, told in one line; nothing changes without the owner's yes. Then run
   `trickster story lessons`: each cause it marks `ask` counts in the same 3; propose its line as rule `playbook-loop`
   says (unattended: in the return report, nothing written).
7. **Away.** If the user is leaving (not just clearing), offer the block (skill `orchestrate`): "Do the block now /
   later / skip", then "Night run until <clock> (its question round first) / Away for 1 h / 3 h / 5 h, with the plan". Unattended proposals and questions are
   `later` log entries (on the Inbox item when no story is in play); covered choices are `decision` log entries.
