# list (read from the skill's steps)

## State: the story list (`trickster story list`)

- Running = its branch and a step with its worktree and hand-off file; the facts move its stage and agent.
- Waits on the user = `trickster story set <id> --needs "<what>"` (the story keeps its stage); only what is asked now.
- Ship before starting: a built, approved branch ships at once (skill `ship-a-branch`), before a new job.
- `trickster story orchestrate` lists every story the list no longer tells the truth about; `--fix` applies the facts
  first. Run it at session start, at every notice and before Batch done, and fix each line.

## Triage

Each story the user typed that isn't triaged yet, at session start and when one appears (skill `triage`):
1. Several ideas in one: one story each, the user's words kept; an idea already open: that story updated, never a copy.
2. Sort it: a bug → a short spec, one Q&A round, its failing regression test; a feature or behaviour change → the spec
   Q&A (skill `feature-build`), `--needs "your spec Q&A"`; a question → answered, the story done.
3. Its first step and its rank in Next (the user's ideas first); a related story joins its round (`--branch`).
4. Its card only after the spec is agreed and `trickster:test-writer`'s `tests-written` fact (`job-card.md`).

## Keep the list clean

After each merge and each agent's report (`trickster:tracker` for a big pass):
- A story another's work covers: On hold, a step "closes when #n merges".
- Duplicates merged (`trickster story merge <from> <into>`), the user's words kept.
- Needs-you lines current: only what is still needed, with the exact command or clicks.
- Stories that belong together linked (`--parent <main id>`, one level).
