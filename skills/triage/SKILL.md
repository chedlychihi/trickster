---
name: triage
description: Use when the user types /triage, "triage" or "sort the inbox".
---

# Triage

1. Read `trickster story list`; apply skill `orchestrate`'s `list.md`, "Triage", steps 1-4 in order to each Inbox
   story nobody has triaged (`trickster rule skill:orchestrate/list` prints it).
2. Split mixed ideas, update an open story that already holds the idea; waiting or split-off work becomes tasks on its
   story (a sub-story only for a spec part, 3 open at most).
3. Sort each: a bug, a feature or behaviour change (its spec Q&A asked now, question tool), a question, a chore.
   Skill `codex` runs a well-carded job when Codex is enabled; the inbox keeps its changes ready for review.
4. Its first step and its rank in Next; the user's words stay in its details.
5. Finish with Next ranked and one line per story as `#id (name)`.
