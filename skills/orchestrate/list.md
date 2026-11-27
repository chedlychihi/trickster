# list (read from the skill's steps)

## State: the story list (`trickster story list`)

Read rule `story-writing` before writing to the list (`trickster rule rule:story-writing`).
- Running = its branch linked and its worktree and hand-off file in the log; facts move its stage and agent.
- Waits on the user = `trickster story set <id> --needs "<what>"`; only what is asked now, its stage kept.
- Ship before starting: a built, approved branch ships at once (skill `ship-a-branch`), before a new job.
- `trickster story orchestrate` lists every story the list no longer tells the truth about; `--fix` applies the facts
  first. Run it at session start, at every notice and before Batch done, and fix each line.

## Triage

At session start and when something new appears (skill `triage`):
1. Inbox first: each idea, review follow-up, agent finding or unlinked issue is an Inbox item (`story idea`), never a
   step. Split mixed ideas, keep the user's words; propose a rewrite rather than silently changing them.
2. Use `story triage`: accept under a main story, or as a step on an open story whose "Done when" it fits; duplicate
   joins the target's log as `moved-in`; decline resolves `wont-do` with the user's reason; snooze until a date or a
   new fact on another story. The user confirms declines and drops; Away proposals are `later` log entries.
3. Accepted work: a bug gets a short spec, one Q&A round and its failing regression test; a feature or behaviour
   change gets spec Q&A (skill `feature-build`, `--needs "your spec Q&A"`); a question gets an answer in the log and
   a resolution. Give the story "Done when" (1-5 lines), its first to-do and rank in Next; related work can share a branch.
   Work that makes later stories faster, cheaper or live (dev and release flow, workflow speed, checks, review
   quality): propose the `leverage` tag in the triage question (`story set <id> --tag leverage`); the user confirms.
   An accepted idea the user wants now → replan (`plan.md`); else it waits in the Inbox, no replan.
   A screen change's spec Q&A includes compare first (rule `feature-spec`), all differences in one round; no target:
   early `trickster:ux-reviewer` target options before the spec is final, the owner's pick confirmed in Targets.
4. Its card only after the spec is agreed and `trickster:test-writer`'s `tests-written` fact (`job-card.md`).

Main stories: `story main add|rename|merge|retire`; the user confirms. After an add or rename offer re-triage:
propose which stories move under it, 4 per question; the user confirms each move.
After migration, ask the main-story proposal first, then the "Done when" round: the orchestrator proposes each open
story's lines from its title, spec and steps, 4 per question; the owner confirms or edits. Save with `story set <id>
--done-when "<line>"`. Todo cannot advance without it; a story already past Todo gets a needs-you line, never stopped
mid-build. Inbox, Done and on-hold stories are exempt.

## Keep the list clean

After each merge and each agent's report (`trickster:tracker` for a big pass):
- Reports go to `story log <id> --kind report "<text>"`; decisions and notes use their log kinds, never steps.
- Resolve each open step before its story: `story resolve <id>[.<step>] done|moved|duplicate|wont-do|parked` with the
  merged PR, destination, user's reason or hold date as required; nothing closes automatically or is deleted.
- At session start, surface stale Inbox, parked and snoozed items (`stories.staleDays`): keep, snooze, merge or drop.
  The user confirms drops and `wont-do`; an agent records either as a `later` proposal.
- Needs-you lines current: only what is still needed, with the exact command or clicks.
- Stories linked under their main (`--parent <main id>`, one level); show caps as counts, a full main queues in Inbox.
