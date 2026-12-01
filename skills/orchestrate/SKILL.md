---
name: orchestrate
description: "Use when the user says \"orchestrate\", hands over a batch of stories, asks to \"continue\" or \"finish the stories\" with agents, at the start of a session that resumes such a batch, and on every agent's completion notice."
---

# Orchestrate

The main conversation hands out work; it doesn't build (Light mode and the direct path in `notice.md`: it does). Agents can't start agents. Each detail
file of this folder is read only at the step that names it (`trickster rule skill:orchestrate/notice` prints
`notice.md`, and so on, the project's override first).

## Session start

1. Skill `sync` (this clone on the latest base branch; on the dev channel its `trickster update --latest` moves the
   clone to the newest dev tag without asking, and after `trickster merge` its last line says the main checkout's
   update or why it was skipped: pass on `type /reload-plugins`), then `trickster doctor`: say the mode (`git config
   trickster.mode`, else `modes.default`; "Mode: Normal; say light or turbo") and fix any problem it names.
   Then, without asking, `trickster dashboard --ensure`: none running starts one detached from the main checkout, an
   older version or another folder's is replaced, never in Away. Say its one line (the address) once.
2. `trickster story orchestrate`: the saved hand-off once (after a compact, the checkpoint the PreCompact hook saved:
   resume from it as from a hand-off), the batch line, then every left-out story, ships first
   (shipped before any new job); fix each line.
   Without being told, intake open GitHub issues at session start (`gh issue list --state open --json number,title`).
   A story links issue N by "(#N)" or "issue #N" in its title, details or steps, or a recorded link. Each unlinked issue
   starts in the Inbox (`story idea`), then the sweep's Triage (`list.md`). Record
   "(#N)" in its title or details, then `gh issue comment <n> --body "Tracked as story #<id> (<title>)"`.
   If gh cannot be read, say so as skill `triage` does; never call it fine.
   The same call prints "Needs you: 3 merges, 2 specs, 4 triage items, 1 look (about 25 min)" and "Then Away for up to
   5 h: #a, #b" (the stories that fit, with specs done). Say both, then **one** question (question tool):
   "Do the block now / later / skip". The same offer comes when the user says they are leaving (the hook adds it), unless they only ask
   about Away. The block, one question-tool round each, in this order, nothing skipped silently: (a) merges: every green,
   reviewed PR in one multi-select; (b) the `later` log entries (proposals waiting for you) and each UI story's Look OK; (c) triage through the
   sweep (`list.md`, "The sweep"): Inbox exits, re-homes, quick wins and the path in one round; (d) spec and re-spec Q&A for every story the Away plan
   needs. Then one question: "Away for 1 h / 3 h / 5 h / until morning" (the config's `modes.awayLengths`), with the plan;
   Away: `modes.md`. "back" or a request from the user ends Away (a quick answer or a question keeps it): show the block again.
3. With a hand-off: **one** question (question tool): "Resume as saved / change it". Without: read the team
   playbook (`playbook.team`; the owner's too on the owner's clone), then the sweep (`list.md`, "The sweep": triage, re-home,
   quick wins, and the planner's goal and path from `plan.md`) in one round; `story sweep apply` writes the accepted
   ones, its batch the path's ids. An accepted idea gets its spec Q&A next (`list.md`).

## The state is the story list

A fresh session resumes from it. **Every change of state is a fact in the same turn, written by its tool or hook, never by hand** (an agent starts or stops, a
branch is built, a PR opens or merges; a wrong one is repaired with `story fact … --force "<reason>"`): facts move stage, agent and PR; reports use the log, never steps. Nothing lives only in the
conversation; long output goes to files. Related stories are a round: one branch and one PR. Details: `list.md`.

## Priorities

- The order is the planner's ranking (`plan.md`): ship blockers, then `leverage` work, then what unblocks most, then
  what is in progress (Spec to Waiting merge) before a new job; work a foundation in flight would redo waits for it.
- Urgent work may stop a lower job at once: committed, its story says where it stopped, no process left.
- A step over 30 min: ask the agent what it waits on, then fix the cause or stop it.

## Every completion notice

`notice.md`: read the report and its hand-off, update the story, review the build, ship, fill the free slot with the
user's pick, then tell the user in at most 5 lines only what changed for them, ending with their next action when one waits on them.

## Slots, modes, merging

Slots per mode: `notice.md`; the modes (Light, Normal, Turbo, Away): `modes.md`. Merging, improvements and Batch
done: `batch.md`.

## The playbook loop

A result came back wrong, or the user corrected you: fix the rule it ran on, not the chat (`trickster rule
rule:playbook-loop`), and in the same turn log it for the retro: `trickster story retro log <id> --signal correction
--subject <rule> --cause "<what went wrong>" --evidence "<their words>"` (no story in play: leave out the id).

## Codex jobs

Skill `codex`: run a saved card with `trickster codex run <story>`, read its report and collect its patches with
`trickster codex collect <story>`. Review the inbox's Changes view before the normal local check and ship.
