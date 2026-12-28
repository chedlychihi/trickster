# plan (read from the skill's steps)

The planner proposes the session's goal, an ordered path to it and the work that can run in parallel now. Only the user confirms or changes it; agents never change the order or the line.

## When

- Session start, as the sweep's Path question (`SKILL.md` step 3; not a second question).
- A new idea the user wants now (`list.md`, "An idea"), and a blocker (a needs-you line of kind `blocker`, a story put on
  hold), from `notice.md`.
- By hand: the user says "replan", or skill `checkup` offers it.
- "Put X first": `trickster story move <id> first`. "Next should be X": `story move <id> --before <id>`.
- Three or more open stories on one area, or a planned redesign: offer skill `regroup` first, once per area; its table replaces the overlapping rows.
- Never after a merge on its own: the notice line only says the path moved on. Away keeps the confirmed plan and
  never replans (a blocker in Away becomes a needs-you line).

## The computed part

The list has one order, and that order is the ranking. `trickster story line` shows the goal, the count above the line,
the next start (`next:`) and why a held-back story waits (`waits for #n`, `shares <file> with #n`).
The sweep asks about the Path. It reads each open story's spec (from its branch, else the base branch) and saved card:
a line starting `Depends on #N` waits for #N as an `after` link does; two stories that change the same file or claim the
same config FORMAT clash (`shares <file> with #n`, `shares config FORMAT <n> with #n`; `planner.sharedFiles` never do).
A night or Away run takes the stories above the line in order while they fit its length and the cap, and names what it left out.

Stories that share files, an area or a spec are merged by context into one round: one host story, one spec, one
branch and PR (the others with `story put <x> into <host>`, their steps with `story step move`), proposed in the same question.
Never keep related stories as separate jobs.
A story grown by merging 3+ stories or over ~3 h is built in ordered parts: one part in flight, each green and
reviewed before the next, the part the owner sees most first; the order is proposed and confirmed when the merge
happens and written on the story; one branch and one draft PR per story (steps `Part <letter>:`), never a part PR or a part merge; each part gets its tests first, its own card, CI and review on that branch; the one merge is the whole story. The PR body grows by one part each time.

**Flow order** (day and night; specs, builds and ships): first the story that speeds up the next ones (enabler first), then
shortest job first: ready before not ready, small before big (build items). A big story starts beside the small ones
and never holds a finished one back. After each merge, order again which ready story is taken
next: no replan, the list's order stays the user's.

## The plan in chat

In this order:
- Goal: one line (your judgment).
- Path: "#id (short name) · <estimate> min · unblocks #a, #b · because <reason>" (or "every ship").
- Parallel now: up to 3 lines, one per role, each one path story: you (spec Q&A, look, merge), agents (build, ship;
  the command counts Normal's 2 slots, Turbo 3, Light 0), test-writer (failing tests for an agreed spec).
- Waiting: every line with a printed reason, "#id (short name): <reason>". Never silent. Two that
  share a file are settled out loud: order the pair (`story set <id> --after <other>`) or accept that the later one rebases on the earlier.
- Specs the base has moved under: compare them in one go (`spec-ready <id> --changes`), one round for those affected. Away: an affected story is skipped and named.
- Start check, each story right before its build: the main conversation checks first what can go or which general rule covers it, then what merged since; ask before a cut changes an agreed point. Still right is silent; a decision that no longer fits gets one question with the reason; record each with `trickster story log <id> --kind note "Start check: still right | changed, <why> | already done | dropped, <why>"` (one outcome).

No question of its own: the plan is the sweep's Path question (`list.md`, "The sweep"), in the same round as the
ideas and ends. Change: the user's words, the plan again, the Path question again.

## What an accepted Path writes

Only the order and the line: `trickster story move <id> first | --before <id> | above --why
"<reason>"`, or a new stretch with `story line after <id> --goal "<goal>" --new` (accepted ideas, then the
path). Stories below the line keep their stage; nothing is ended. A fresh session reads `story line` and goes on
without planning again, unless the hand-off or a blocker says otherwise.
