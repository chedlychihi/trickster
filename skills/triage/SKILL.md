---
name: triage
description: Use when the user types /triage, "triage" or "sort the inbox".
---

# Triage

Read rule `story-writing` (`trickster rule rule:story-writing`) before writing. Keep the user's words; propose any
rewrite in triage, never silently save it. Skill `orchestrate`'s `list.md` holds the flow (`trickster rule
skill:orchestrate/list`).

At session start, without asking, read open GitHub issues (`gh issue list --state open --json number,title`).
For each issue without a story link ("(#N)" or "issue #N" in a title, details or step, or a recorded link), create an
Inbox item with `story idea "<text> (#N)"`. Record the link, then `gh issue comment <n> --body "Tracked as story #<id> (<title>)"`.
If gh cannot be read, say so; never call it fine.

1. Read `trickster story list`. Every new idea, finding or review follow-up starts in the Inbox, never as a step.
   Split mixed ideas into separate items with the user's words kept; waiting or split-off work stays in the Inbox.
2. Offer the four exits through `story triage <id>`:
   - `accept --main <m>`: a story under that main; `accept --story <s>`: a step on an open story only if its "Done when"
     covers it. Outside that scope, keep it in the Inbox for its own story. `--moves <n>` names the main's "Done when" line it advances.
     Propose `--aim ship|build|early|cheap` (faster ship, better build, caught early, cheap to run), `--gain small|medium|large` (helps now and
     then, saves about a fix round a month, helps almost every day) and `--track <name>` (an existing one) in the question; no gain yet: still accept.
     The owner may add a route, `--route tiny|normal|risky` (main conversation only); no pick: "route: at card save".
   - `duplicate <n>`: the text joins #n's log as `moved-in`, the Inbox item resolves `duplicate`.
   - `decline --reason "<reason>"`: resolves `wont-do` with the user's reason.
   - `snooze --until <YYYY-MM-DD>` or `snooze --on <n>`: returns to the Inbox on that date or a new fact on #n.
   The user confirms declines, drops and `wont-do`; agents record them as `proposal` log entries (kind `later`). In Away every
   proposal is a `proposal` log entry, on the Inbox item when no story is in play (`story log <id> --kind proposal --exit <exit> "<text>"`).
3. Accepted work: a bug gets a short spec, one Q&A round, its failing regression test; a feature or behaviour change
   gets spec Q&A now (question tool, skill `feature-build`); a question gets an answer in the log and a resolution.
   Give each story "Done when" (1-5 lines), its first to-do and rank in Next. Add steps only within "Done when".
   Skill `codex` runs a well-carded job when enabled; changes wait in the Codex inbox for review.
4. Main stories use `story main add|rename|merge|retire`, confirmed by the user. After an add or rename offer re-triage:
   propose which stories move under it, 4 per question, the user confirms each.
5. Old Inbox items, woken snoozes and buried steps come up in the sweep (`story sweep`, `list.md`), not
   here; nothing closes on its own. Finish with Next ranked and one line per story as `#id (name)`.
