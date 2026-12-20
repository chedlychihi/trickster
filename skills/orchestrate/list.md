# list (read from the skill's steps)

## State: the story list (`trickster story list`)

Story text: `trickster rule rule:story-writing`.
- Running = branch linked, worktree and hand-off file in the log; facts move its stage and agent.
- Waits on the user = `trickster story set <id> --needs "<what>"`; only what is asked now.
- Ship first: a built, approved branch ships at once (skill `ship-a-branch`), before a new job.
- `trickster story orchestrate` lists each story the list misstates; `--fix` applies the facts first. Run it at session
  start, at every notice and before Batch done, and fix each line.

## The sweep

The sweep asks the board decisions in one place (the Inbox: skill `triage`): at session start, and on "sweep" or "replan".
After `story orchestrate --fix` and issue intake, `story sweep` prints Re-home (open steps
on a Done story; `later:`, `Queued`, `Parked` steps), Quick wins (an unsized story counts as M), Path (`plan.md`; its Clashes join the Path question)
and Auto (steps with an agent-name prefix or `auto:`: every apply moves them to their log as reports, not in Away);
it never writes. Give each proposal a reason. Then **one** round, one question per section, its top 4 as
options (ticked = accepted; an unticked one gets a second round if needed). The accepted
ones (`story sweep --json` gives each as an item; add `doneWhen`, `size`, `aim`, `gain`, `track`, `tag`, `reason`, `until`; the batch
is `{ "kind": "batch", "ids": [...] }`, accepted quick wins first in the batch's ids, then the path) go in a file
`{ "sweepAt", "goal", "items" }` for `story sweep apply <file>`, which names each dropped item; `story sweep
apply --auto` does the Auto moves alone. Away: `later` proposals only. A new item between sweeps:
1. Inbox first: each idea, review follow-up, agent finding or unlinked issue is an Inbox item (`story idea`, which prints the tracks), never a
   step. Split mixed ideas, keep the user's words; propose a rewrite, never change them silently. Place it the same turn, unasked
   (`story track move <id> <track>` or `story set <id> --parent <main id>`), say `<title>: placed in <home>`; no home fits: leave it.
   It stays in the Inbox: a home is never an acceptance, and the plan, quick wins and night runs ignore it.
2. Use `story triage`: accept under a main story, or as a step on an open story whose "Done when" it fits; duplicate
   joins the target's log as `moved-in`; decline resolves `wont-do` with the user's reason; snooze until a date or a
   new fact on another story. The user confirms declines and drops; Away: `later` log entries.
   An accept may carry the owner's route pick (`--route tiny|normal|risky`, kept by card save).
3. Accepted work: a bug gets a short spec, one Q&A round and its failing regression test; a feature or behaviour
   change gets spec Q&A (skill `feature-build`, `--needs "your spec Q&A"`); a question gets an answer in the log and
   a resolution. Give the story "Done when" (1-5 lines), its first to-do and rank in Next; related work can share a branch.
   Work that speeds, cheapens or frees later stories (dev and release flow, checks, review quality): propose the `leverage` tag
   in the triage question (`story set <id> --tag leverage`); the user confirms. The same question proposes an aim, a gain
   and the track (`triage <id> accept … --aim --gain --track`, one write; a track gone or full: the accept holds, the line says so). Aims, gains, none yet: skill `triage`.
   An accepted idea wanted now → replan (`plan.md`); else it waits in the Inbox.
   A screen change's spec Q&A: compare first (rule `feature-spec`), all differences in one round; no target:
   the ux-reviewer draws it (`ux-round.md`, "A draft"), the owner's pick confirmed in Targets.
   Three or more open stories on one screen, page or module, or a planned redesign: offer skill `regroup`, once per area.
4. Its card only after the spec is agreed and the test-writer's `tests-written` fact (`job-card.md`).

## An idea or wish

This wins over "file it at once" and "a small one is done at once". A plain command ("fix this", "build it", "file it",
"continue") is not an idea.
1. Record it the same turn (`story idea`; joining a story: `story log … --idea`). Recording is not agreeing.
2. Play it back as a table: what I understood, where it goes, what is open. Then ask with the question tool.
3. The last question: **spec now** (ranks into the current batch, or a new one) or **save** (Inbox), each with its
   reason; the recommended one follows the batch and the story's rank.
4. No answer, "no, that's not it", Away or night: nothing is specced, changed or built; a "no" gets a new play-back.

An owner's idea joining a story (its spec changes only after the yes): `story log <id> --kind decision --source "<words>" --idea "<text>"`; worth a spec if it changes what the user gets or sees, who it is for or a Spec value (doubt: yes); Away too.
No spec: draft it now. Spec, nothing built: change it, critic, one round. Tests or a build running: stop at a commit, spec first. Merged or closed: new story `--from`.
Answer in `## Critique`: `Idea <n>: → Spec value <n>` | `declined: <why>`.

Main stories: `story main add|rename|merge|retire`, confirmed. After an add or rename offer re-triage: propose which
stories move under it, 4 per question.
After migration, ask the main-story proposal, then the "Done when" round: propose each open story's lines from its title,
spec and steps, 4 per question; the owner confirms or edits (`story set <id> --done-when "<line>"`). Todo needs it; a story past Todo
gets a needs-you line, never stopped. Inbox, Done and on-hold stories are exempt.

## Keep the list clean

After each merge and each agent's report (`trickster:tracker` for a big pass):
- Reports go to `story log <id> --kind report --role <agent> --verdict <verdict> "<text>"` (no verdict: `--kind note`);
  decisions (`--source "<the owner's words>"`) and notes use their log types, never steps.
- Resolve each open step before its story: `story resolve <id>[.<step>] done|moved|duplicate|wont-do|parked` with the
  merged PR, destination, user's reason or hold date as required; nothing closes or is deleted by itself.
- Old Inbox items and woken snoozes come up in the triage pass (`batch.md`), buried steps in the sweep, never alone.
  The user confirms drops and `wont-do`; an agent proposes them (`later`).
- A hold names its end: `story hold <id> "<why>" --after <n>|"PR <n>"` or `--until <date>`; `--words` when neither fits. `Waits to ask:`: one round of 4: `hold <id> --still-true`, `resume`, `resolve`.
- Needs-you lines current: only what is still needed, with the exact command or clicks.
- Stories sit under their main (`--parent <main id>`, one level); show the caps as counts ("2/2 in flight"); a start over a cap stays in To do with a `capped` fact.
