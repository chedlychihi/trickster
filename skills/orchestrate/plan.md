# plan (read from the skill's steps)

The planner proposes the session's goal, an ordered path to it, the work that can run in parallel now and what is
parked off the goal. Only the user confirms or changes it; agents never change the order or the line.

## When

- Session start, as the sweep's Path question (`SKILL.md` step 3; not a second question).
- A new idea the user wants now (`list.md` triage), and a blocker (a needs-you line of kind `blocker`, a story put on
  hold), from `notice.md`.
- By hand: the user says "replan", or skill `checkup` offers it.
- "Put X first": `trickster story move <id> first`. "Next should be X": `story move <id> --before <id>`.
- Three or more open stories on one area, or a planned redesign: offer skill `regroup` first, once per area; its table replaces the overlapping rows.
- Never after a merge on its own: the notice line only says the path moved on. Away keeps the confirmed plan and
  never replans (a blocker in Away becomes a needs-you line).

## The computed part

The list has one order, and that order is the ranking. `trickster story line` shows the goal, the count above the line
and the next starts, each story that waits with its reason. The sweep (`trickster story sweep`) prints the Path: the
next stories with estimate and what each unblocks, the parallel lanes for now, the parked stories, then any `Merged,
not moved` story, any postponed story, the `Clashes` and any cycle. It reads each open story's spec (from its branch,
else the base branch) and saved card: a line starting `Depends on #N` waits for #N as an `after` link does; two path
stories that change the same file or claim the same config FORMAT print a Clashes line (`planner.sharedFiles` never
clash). A night or Away run takes the stories above the line in order while they fit its length and the cap, and names
what it left out.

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

Only the order and the line: the apply file's items, then `trickster story move <id> first | --before <id> | above --why
"<reason>"`, or a new stretch with `story line after <id> --goal "<goal>" --new` (accepted quick wins first, then the
path). Parked stories keep their stage; nothing is resolved or dropped. A fresh session reads `story line` and goes on
without planning again, unless the hand-off or a blocker says otherwise.
