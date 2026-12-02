<!-- template: spec -->
# Feature spec: workflow simplification, Fix 9: night-run lessons (story #438)

The 02-12 night run lost hours to four causes: too many heavy jobs at once (timing tests flaked), review rounds that
patched one class of hole three times, a story too big for one night, and tool gaps (Codex partial work, the audit only
at ship, a merge gate that names no failing test). Owner 02-12: they go in with #438, same PR. Q&A 02-12: all four
answered as recommended. Builds after Fixes 1-8 (commit 9b in the build order of [part 1](workflow-simplify.md)).

## Fix 9a: heavy slots

- Config `heavySlots`, default 2, range 1-8 (format 8 adds it with the default; no repo config change in this PR).
- A heavy job is a `check` (not `--lane`), a `ship` check, a merge gate, and Codex's final tests in `codex collect`.
  At most `heavySlots` run at once per machine; the rest wait in arrival order and print the existing waiting line,
  naming every holder.
- A Codex job's timeout clock starts when its runner starts Codex, never while it waits for a slot; a check run inside
  a Codex job counts against its own slot wait, not the job's minutes.
- The night plan (`modes.md`, `notice.md`) starts no more agents that run checks than `heavySlots`.

## Fix 9b: design fix after a repeat class

- A reviewer report names each finding's class (one short noun phrase, e.g. "text matching of gh calls").
- When a finding's class already appeared in an earlier round on the same story, the report must give the design fix
  for that class in one line and list further holes of that class under `Known limits`. Known limits never start a
  round and never count as CHANGES; only a regression or a finding of a new class does.
- `notice.md` and the reviewer agents' text say this; the review hook refuses a report that repeats a class without a
  `Design fix:` line.

## Fix 9c: night-sized stories

- A story is night-sized when its card's Build list has at most 4 items and its tests-first commits add at most 40
  tests. The planner marks a bigger one `too big for a night` and proposes the split into stories of at most 4 items
  (the owner accepts in the sweep).
- A Night plan (Away "until morning", or a night run) leaves out a story that is not night-sized and says so in its plan
  line.

## Fix 9d: tool gaps

- `codex collect <story> --partial`: for a done, red or timed-out job, after the Changes review, applies the diff as one
  `wip: #<id> Codex run <n>` commit without the final tests (the next check runs them) and closes the job. A refusal
  for "no tests-first commit" looks at every ancestor since the base branch, not only the head.
- `codex discard <story>`: closes a job without applying anything; asks like collect (`--yes` after review).
- The builder's check runs `doctor --audit` on the changed files, so a missing toolbox header is found before ship.
- The merge gate saves each red lane's failing test lines (the `✖` lines, at most 40) in its record, and `merge`
  prints them.

## Test plan

- 9a: three heavy jobs at once with `heavySlots` 2: two run, the third waits and names both; with 1, one runs. A Codex
  job waiting 5 min for a slot still has its full minutes.
- 9b: a report repeating a class without `Design fix:` is refused; with it and a Known limits list, the round counts
  as APPROVED when nothing else is open.
- 9c: a 5-item card is marked too big, the planner's split has two stories; a Night plan leaves it out with the line.
- 9d: collect --partial on a timed-out job makes one wip commit and closes the job; discard closes without a commit;
  a tests-first commit three commits deep is found; the builder check fails on a missing header; a red merge gate's
  record holds the failing test line.

## Known limits

A slot count is per machine, not per CPU; a heavier lane may still need 1. A class name is the reviewer's words; two
spellings of one class pass as two classes.

## Status

Spec agreed 02-12 (owner Q&A, all recommended); tests and build pending, after Fixes 1-8.
