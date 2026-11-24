---
name: triage
description: Use when the user types /triage, "triage" or "sort the inbox".
---

# Triage

At session start, without being told, read open GitHub issues (`gh issue list --state open --json number,title`).
For each no story links ("(#N)" or "issue #N" in a title or details, or a recorded link), triage it into a step on an
existing story, or at most one new sub-story under the right main story. Record "(#N)" in its title or details, then
`gh issue comment <n> --body "Tracked as story #<id> (<title>)"`. If gh cannot be read, say so; never call it fine.

1. Read `trickster story list`; apply skill `orchestrate`'s `list.md`, "Triage", steps 1-4 in order to each Inbox
   story nobody has triaged (`trickster rule skill:orchestrate/list` prints it).
2. Split mixed ideas, update an open story that already holds the idea; waiting or split-off work becomes tasks on its
   story (a sub-story only for a spec part, 3 open at most).
3. Sort each: a bug, a feature or behaviour change (its spec Q&A asked now, question tool), a question, a chore.
   Skill `codex` runs a well-carded job when Codex is enabled; the inbox keeps its changes ready for review.
4. Its first step and its rank in Next; the user's words stay in its details.
5. Finish with Next ranked and one line per story as `#id (name)`.
