# list (read from the skill's steps)

## State: the story list (`trickster story list`)

Story text: `trickster rule rule:story-writing`.
- Running = its branch linked and its worktree and hand-off file in the log; facts move its stage and agent.
- Waits on the user = `trickster story set <id> --needs "<what>"`; only what is asked now, its stage kept.
- Ship before starting: a built, approved branch ships at once (skill `ship-a-branch`), before a new job.
- `trickster story orchestrate` lists every story the list no longer tells the truth about; `--fix` applies the facts
  first. Run it at session start, at every notice and before Batch done, and fix each line.

## The sweep

The sweep asks the board decisions in one place (the Inbox is the triage pass, skill `triage`): at session start, and when the user says "sweep" or "replan".
After `trickster story orchestrate --fix` and issue intake, `story sweep` prints Re-home (open steps
on a Done story; `later:`, `Queued`, `Parked` steps), Quick wins (an unsized story counts as M), Path (`plan.md`; its Clashes go into the Path question)
and Auto (steps with an agent-name prefix or `auto:`: every apply moves them to their log as reports, not in Away);
it never writes. Add a one-line reason per proposal. Then **one** round, one question per section, its top 4 as
options (ticked = accepted); an unticked one gets its other exits in a second round only if needed. The accepted
ones (`story sweep --json` gives each as an apply item; add `doneWhen`, `size`, `aim`, `gain`, `track`, `tag`, `reason`, `until`; the batch
is `{ "kind": "batch", "ids": [...] }`, accepted quick wins first in the batch's ids, then the path) go in a file
`{ "sweepAt", "goal", "items" }` for `story sweep apply <file>`, which names each item it dropped; `story sweep
apply --auto` does the Auto moves alone. Away: apply writes `later` proposals only. A new item between sweeps (skill `triage`):
1. Inbox first: each idea, review follow-up, agent finding or unlinked issue is an Inbox item (`story idea`, which prints the active tracks), never a
   step. Split mixed ideas, keep the user's words; propose a rewrite rather than silently changing them. Place it in the same turn, unasked
   (`story track move <id> <track>` or `story set <id> --parent <main id>`) and say `#<id> (<title>): placed in <home>`; no home fits: leave it, the pass looks again.
   It stays in the Inbox: a home is never an acceptance, and the plan, quick wins and night runs ignore it.
2. Use `story triage`: accept under a main story, or as a step on an open story whose "Done when" it fits; duplicate
   joins the target's log as `moved-in`; decline resolves `wont-do` with the user's reason; snooze until a date or a
   new fact on another story. The user confirms declines and drops; Away proposals are `later` log entries.
   An accept may carry the owner's route pick (`--route tiny|normal|risky`, kept by card save); no pick: the line says "route: at card save".
3. Accepted work: a bug gets a short spec, one Q&A round and its failing regression test; a feature or behaviour
   change gets spec Q&A (skill `feature-build`, `--needs "your spec Q&A"`); a question gets an answer in the log and
   a resolution. Give the story "Done when" (1-5 lines), its first to-do and rank in Next; related work can share a branch.
   Work that makes later stories faster, cheaper or live (dev and release flow, workflow speed, checks, review
   quality): propose the `leverage` tag in the triage question (`story set <id> --tag leverage`); the user confirms. The same question proposes an aim and a gain
   and the track (`triage <id> accept … --aim --gain --track`, one write; a track gone or full: the accept holds, the line says so). Aims and gains: skill `triage`. No gain yet: the story still enters, last in its track.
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
- Reports go to `story log <id> --kind report --role <agent> --verdict <verdict> "<text>"` (no verdict: `--kind note`);
  decisions (`--source "<the owner's message>"`) and notes use their log types, never steps.
- Resolve each open step before its story: `story resolve <id>[.<step>] done|moved|duplicate|wont-do|parked` with the
  merged PR, destination, user's reason or hold date as required; nothing closes automatically or is deleted.
- Old Inbox items and woken snoozes come up in the triage pass (`batch.md`), buried steps in the sweep, never in a question of their own.
  The user confirms drops and `wont-do`; an agent records either as a `later` proposal.
- A hold names what ends it: `story hold <id> "<why>" --after <n>|"PR <n>"` or `--until <yyyy-mm-dd>`; words only (`--words`) when nothing else fits, then it is asked again after 7, 14, 28 days (session start, `Waits to ask:`: one round, at most 4 in one question; still true: `story hold <id> --still-true`, free it: `story resume`, drop it: `story resolve <id> wont-do`).
- Needs-you lines current: only what is still needed, with the exact command or clicks.
- Stories linked under their main (`--parent <main id>`, one level); show the in-flight caps as counts ("2/2 in flight"); a start over a cap stays in To do with a `capped` fact, never in the Inbox.
