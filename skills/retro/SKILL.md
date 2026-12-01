---
name: retro
description: "Use when the user says \"retro\", when the weekly or after-release \"retro\" story is started, or to check whether last time's picks helped."
---

# Retro

The owner's clone gets a story on Sunday ("Weekly retro") and after a release (`trickster story retro due` adds them;
another clone runs it only when asked). The retro **proposes**, the user picks, the picks become stories: it never
edits code, docs or settings, pushes, or runs a check that changes anything.

## 1. Gather (no judgement)

`trickster story retro gather [--since <date>] [--out <file>]` (the period: since the last retro, else 7 days)
writes one file: the lifecycle (minutes per stage, stalled stories), the parallelism (ready stories waiting, concurrent
`trickster:builder` agents), the delivery (merges per day, lead time, change failures, work in progress), the user's waits, reopened
stories and the `Playbook:` rule fixes (fewer each week = the playbook works). Also read the file's `problems` (every open
problem entry of this clone, most repeated first: a finding cites one as `#<id> <signal> <subject> x<count>`) and
`oldProblemStories` (old "[Retro] Session problems <date>" stories with their open steps), the agent traps (`trickster rule rule:agent-traps`), the last retro's file, `trickster
doctor --audit`.

## 2. The 5 findings

Rank by what it costs now (minutes, failures a week), not by effort. Each finding: `{ id: "f1", title, evidence:
[numbers, files, PRs], trend, proposal, gain, metric }`.
- **Evidence**: a number from the gathered file or a file:line / PR you read; a finding without one is not written.
- **Proposal**: one change (a rule, a skill line, a script), small enough for one story; **gain**: what it saves.
- **metric**: the key of `numbers` the change should move, so the next retro says whether the pick helped.
- First, last retro's picks: did their number get better? One line each.
- The 6 sections, each a list of `{ line, evidence }` (`{ line: "none found" }` when empty): tokens, lifecycle,
  parallelism, kept (a past pick whose metric improved), missing (an open item with no story), inconsistencies
  (two rule lines that disagree, both file:line).

## 3. Report, page, question

1. `trickster story retro report --findings <file> [--gathered <file>]` (it copies the gathered problems): exactly 5 findings and the 6 sections, else refused.
2. `trickster story retro page --report <file> --out <scratchpad>/retro-<date>.html`: the main conversation shares it.
3. One multi-select question with the 5 (the recommended ones pre-listed), one line each.
4. `trickster story retro pick --report <file> --ids f1,f3`: each pick becomes a story; a behaviour change goes
   through the usual flow (spec, tests, PR).
5. `trickster story retro close --report <file>` (the main conversation only): closes the problem entries the report
   covered; one that repeated after the gather stays open.

The agent `trickster:retro` (read-only) does steps 1 and 2; the main conversation asks the user.
