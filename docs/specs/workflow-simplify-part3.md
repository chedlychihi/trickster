<!-- template: spec -->
# Feature spec: workflow simplification, Fix 9: night-run lessons (story #438)

The 02-12 night run lost hours to four causes: too many heavy jobs at once (timing tests flaked), review rounds that
patched one class of hole three times, a story too big for one night, and tool gaps (Codex partial work, the audit only
at ship, a merge gate whose record keeps no failing test). Owner 02-12: they go in with #438, same PR. Q&A 02-12: all
four answered as recommended; spec review round 1 (8 findings) settled with its recommended fixes. Builds after Fixes
1-8 ([part 1](workflow-simplify.md), [part 2](workflow-simplify-part2.md)).

## Fix 9a: heavy slots

- Config `heavySlots`, default 2, range 1-8 (0 and 9 refused). Slots = `heavySlots`, but 1 in Light mode:
  `slotsOf(mode)` in `scripts/lib/heavy-slot.js` becomes `min(heavySlots, mode === "light" ? 1 : heavySlots)`; its
  unreachable "Night" branch goes. Format 8 adds the key with its default; this repo's config does not change here.
- Slot takers (unchanged unless marked): a whole `codex run` job (up to its minutes), `codex collect`'s final tests,
  `ship`, a bare `check`, and the merge gate (new: it takes a slot for its lanes). The rest wait in arrival order with
  the existing waiting line, naming every holder.
- Unchanged: a Codex job's timeout clock starts after its slot (`jobs.js`); a check started by a slot holder takes no
  second slot (`TRICKSTER_HEAVY_HELD`); `tryMachineLock` frees a dead or reused-pid holder. A lowered `heavySlots`
  lets running holders finish and starts nothing new until fewer than `heavySlots` run; `holdsSlot` keeps reading every
  `heavy-<n>.json`.
- The night plan (`modes.md`, `notice.md`) starts no more check-running agents than `heavySlots`.

## Fix 9b: design fix after a repeat class

- Each reviewer finding names its class (a short noun phrase). The verdict fact records the classes
  (`classes=<a>;<b>`); the review hook compares them lowercased and trimmed with the story's earlier review facts and
  lists the earlier classes in its refusal and in the reviewer's brief, so a reviewer reuses one spelling.
- A finding whose class appeared in an earlier round of the same story needs a `Design fix:` line naming a file or
  function. Further low or medium holes of that class go under `Known limits` and never start a round. A must-fix or
  high finding, a regression, or a new class always counts as CHANGES (CLAUDE.md "Git and review" stands).
- The hook refuses a report that repeats a class without a `Design fix:` line naming a file or function.

## Fix 9c: night-sized stories

- A story is night-sized when its card's Build list has at most 4 items (counted at card time). The planner marks a
  bigger one `too big for a night` and proposes a split into child stories of at most 4 items each (`story add` with
  `--parent <id>`, new ids; the parent stays their main story and owns the shared spec, closed by the owner as Fix 1
  says). The owner accepts the split in the sweep.
- A Night plan leaves such a story out with the line `#<id> left out: too big for a night`.
- Surface (decision logged on #438): `story card save <id> <file>` counts the card's `## Build` items (the card reader in
  `scripts/story/route.js`); over 4 it prints `too big for a night` and a split proposal of `story add --parent <id>` lines
  (children of at most 4 items each) and records the mark on the story.
- The Away line in `scripts/story/needs-you.js` leaves a marked story out, and `trickster story orchestrate` prints
  `#<id> left out: too big for a night` for it.

## Fix 9d: tool gaps

- `codex collect <story> --partial`: a done or red (timeout included) job, after the Changes review, is applied as one
  `wip: #<id> Codex run <n>` commit (`n` = the count of earlier such commits on the branch, plus 1) without the final
  tests, so it takes no slot; the next check runs them. A job whose runner is alive is refused. The tests-first check
  walks `merge-base..HEAD` for a `^Tests first:` subject, not only the head; a `wip:` subject never counts as one.
- `codex discard <story> [--yes]`: closes a done or red job without applying anything, keeping its clone and report
  aside (`setAside`); a live runner is refused; the branch is untouched.
- `check --light` calls `auditChanged` (as `ship` does) and is red on a new audit finding in a changed file.
- The merge gate's record saves each red lane's failing lines from `failing()` (`scripts/lib/failing-tests.js`, its
  10-line cap and `✖` / `not ok` forms unchanged) as `red.tests`; `trickster merge` prints them.

## Test plan

- 9a: three heavy jobs with `heavySlots` 2: two run, the third waits naming both; Light mode runs one; 0 and 9 are
  refused; with one of two holders killed, the waiting job takes its slot; the merge gate waits for a slot; a Codex
  job that waited 5 min (fake clock) still gets its full `timeoutMinutes`.
- 9b: a repeat class without `Design fix:`, or with one naming no file or function, is refused; the same class in
  other case or spacing counts as a repeat; a repeat high finding stays CHANGES; low repeats under Known limits with a
  design fix count as APPROVED when nothing else is open.
- 9c: a 5-item card is marked too big; the split makes two child stories under the parent; the Night plan prints the
  left-out line.
- 9d: `--partial` on a timed-out job makes one wip commit (n counted) and closes the job; `--partial` on a live job
  and `discard` on a live job are refused; `discard` leaves the branch untouched; `--partial --yes` together work; a
  tests-first commit three commits deep is found; `check --light` on a branch with a header-less new file is red; a
  red merge gate's record holds the failing test line and `merge` prints it.

## Known limits

A slot count is per machine, not per CPU. A class name is the reviewer's words; the hook only lowercases and trims.

## Status

Built (story #438): Fix 9a-9d. `heavySlots` (config, format 8 default 2; the merge gate takes a slot), reviewer classes with the `Design fix:` check
(`classes=` on the verdict line, `earlierClasses` in `agent-gates.js`), the night-size mark (`route.tooBig`, set by `card save`), `codex collect --partial`,
`codex discard`, the tests-first walk, the `check --light` audit and `red.tests` on the merge gate's `runs.jsonl` row. Kept: a Night mode still gets one
slot (an old heavy-slot test pins it). The format 8 step adds `heavySlots` only to a config that lists lanes.
