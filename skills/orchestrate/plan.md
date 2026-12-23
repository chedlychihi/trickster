# plan (read from the skill's steps)

The planner proposes the session's goal, an ordered path to it, the work that can run in parallel now and what is
parked off the goal. Only the user confirms or changes it; agents never run it or `batch set`.

## When

- Session start, as the sweep's Path question (`SKILL.md` step 3; not a second question).
- A new idea the user wants now (`list.md` triage), and a blocker (a needs-you line of kind `blocker`, a story put on
  hold), from `notice.md`.
- By hand: the user says "replan", or skill `checkup` offers it.
- "Put X first" or "next plan should be X": `trickster story track first <track>` puts X first, keeping the others' order.
- Three or more open stories on one area, or a planned redesign: offer skill `regroup` first, once per area; its table replaces the overlapping rows.
- Never after a merge on its own: the notice line only says the path moved on. Away keeps the confirmed plan and
  never replans (a blocker in Away becomes a needs-you line).

## The computed part

`trickster story plan --path` prints the ranked path (estimate and what each story unblocks), the parallel lanes for
now, the parked stories, then any `Merged, not moved` story, any postponed story, the `Clashes` and any cycle. It
never writes. It reads each open story's spec (from its branch, else the base branch) and saved card: a line starting
`Depends on #N` ranks the story after #N as an `after` link does; two path stories that change the same file or
claim the same config FORMAT print a Clashes line (`planner.sharedFiles` never clash). The ranking: a
`ship-blocker` tag first (with a plan open, a `hotfix` too), then a story in progress, then the plan's features in the owner's order, then one others wait on (most first), then the rest by the profile's `planOrder`:
`track` (default: track order, inside a track the score) or `gain` (the score over all tracks). The score is gain (small 1, medium 3, large 6)
over the estimate in minutes, never under 10; a story without a gain follows the scored ones, `leverage` work (the dev and release flow,
workflow speed, checks, review quality) first among them, then the Next order, then the smaller estimate. A story never precedes a story its
`after` or `Depends on` names. Each line ends with its because (`it blocks #a`, `it is in progress`, `<aim>, <gain> gain for <n> min`,
`no gain given`, `jumps track <name>`); the head says `Path (by track)` or `(by gain)`. `Prepared: <n> of <m> min` and the first 3 stories
without a spec follow: before a run, prepare `prepareMinutes` (default 180) of the path in its order. A night or Away run takes stories in
the path's order while they fit its length and the cap, skips one that does not fit, and names what it left out (at most 5, then `+n more`). The path holds at most 6 besides the
stories in progress and their waits, which are always on it; a story whose PR merged never is.

Stories that share files, an area or a spec are merged by context into one round: one host story, one spec, one
branch and PR (the others resolved `duplicate --to <host>`, their steps `moved`), proposed in the same question.
Never only add steps to a main story or keep related stories as separate jobs.
A story grown by merging 3+ stories or over ~3 h is built in ordered parts: one part in flight, each green and
reviewed before the next, the part the owner sees most first; the order is proposed and confirmed when the merge
happens and written on the story; one branch and one PR for all parts (steps `Part <letter>:`), part PRs only with the owner's yes (`--split`).

## The plan in chat

In this order:
- Goal: one line (your judgment).
- Path: "#id (short name) · <estimate> min · unblocks #a, #b · because <reason>" (or "every ship").
- Parallel now: up to 3 lines, one per role, each one path story: you (spec Q&A, look, merge), agents (build, ship;
  the command counts Normal's 2 slots, Turbo 3, Light 0), test-writer (failing tests for an agreed spec).
- Parked: every story the command parks, "#id (short name): <one-line reason>". Never silent.
- Postponed: each "#id (short name): postponed N times: speeds up <stories>" line, wherever the story sits. The user
  decides it out loud: on the path, or parked with a reason.
- Merged, not moved: each line as printed; the story moves to Done (`story set <id> --stage done`).
- Stale: the line `Stale: #a (title), …` as printed; compare all in one go (`spec-ready <id> --changes`), one round for those affected. Away: an affected story is skipped and named.
- Clashes: each line as printed; the Path question settles each one out loud: order the pair (`story set <id> --after
  <other>`) or accept that the later one rebases on the earlier.

No question of its own: the plan is the sweep's Path question (`list.md`, "The sweep"), in the same round as triage,
re-home and quick wins. Change: the user's words, the plan again, the Path question again.

## What an accepted Path writes

Only the batch: the apply file's batch item, or `trickster story batch set <name> <ids…> --goal "<goal>"`: accepted quick wins first in the batch's ids, then the path's ids in order; `planSize` features (top-level stories; the work profile's, 3 to 5, default 3; over it warns), ship blockers and hotfixes beside them. No `story set --next`, no `story move`. Parked stories keep their stage; nothing is resolved or dropped. A fresh
session reads the batch line and resumes the path without planning again, unless the hand-off or a blocker says
otherwise. `batch set` files a batch story in no track at the end of the track General (#981); the next steps are computed from the tracks, never typed. `batch set` is refused while a plan is open (`batch add`, `remove --why`, `order` change it); `batch clear` at Batch done removes it.
