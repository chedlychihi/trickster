# plan (read from the skill's steps)

The planner proposes the session's goal, an ordered path to it and the work that can run in parallel now. Only the user confirms or changes it; agents never change the order or the line.

It runs as the `planning` moment (`trickster next planning`): when the user says "replan", "sweep", "regroup" or "plan
the line", when at most three stories above the line can still start, and before a night run. A blocker or a wanted idea only
moves one story (`trickster story move <id> first` or `--before <id>`); agreed stories join the line at once. Never after a
merge on its own; Away keeps the confirmed plan (a blocker in Away becomes a needs-you line).

## The computed part

The list has one order, and that order is the ranking. `trickster story line` shows the goal, the count above the line,
the next start (`next:`) and why a held-back story waits (`waits for #n`, `shares <file> with #n`).
Planning reads each open story's spec (from its branch, else the base branch) and saved card:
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
next: no planning, the list's order stays the user's.

## The plan in chat

In this order:
- Goal: one line (your judgment).
- Path: "#id (short name) · <estimate> min · unblocks #a, #b · because <reason>" (or "every ship").
- Parallel now: up to 3 lines, one per role, each one path story: you (spec Q&A, look, merge), agents (build, ship;
  the command counts `work.builders`), test-writer (failing tests for an agreed spec).
- Waiting: every line with a printed reason, "#id (short name): <reason>". Never silent. Two that
  share a file are settled out loud: order the pair (`story set <id> --after <other>`) or accept that the later one rebases on the earlier.
- Specs the base has moved under: compare them in one go (`spec-ready <id> --changes`), one round for those affected. Away: an affected story is skipped and named.
- Start check, each story right before its build: the main conversation checks first what can go or which general rule covers it, then what merged since; ask before a cut changes an agreed point. Still right is silent; a decision that no longer fits gets one question with the reason; record each with `trickster story log <id> --kind note "Start check: still right | changed, <why> | already done | dropped, <why>"` (one outcome).

## The table

One table for the whole list (take in, merge, drop, next order, each with its reason) and one question: "yes, or what should
change". Nothing is moved before the yes. Change: the user's words, the table again. Unattended, the table waits as a proposal in
the return report. Each story ships on its own and is complete when it ships; an existing story that fits is kept and renamed,
never copied; a story in progress is never closed, it becomes the story it fits.

## After the yes, in this order

1. Make the missing stories (`trickster story add "<title>"`), set their track (`story set <id> --track <track>`), rename a
   fitting one (`story set <id> --title "<title>"`).
2. Take in ideas: `story accept <id>`.
3. The user's words go whole into a decision on the story (`story log <id> --kind decision --source "<their message>" "<words>"`);
   a note moves the same way (`--kind note`).
4. Open steps: `story step move <id>.<n> --to <story>`. A story with ten open steps gets the rest as one note.
5. Close the old stories, each with its reason: taken in `story put <old> into <story>`; answered
   `story end <id> answered --why "<proof>"`; dropped `story end <id> dropped --why "<their words>"`, 200 characters at most.
6. A last look compares the list with the table and reports in two lines: what is in each story, what is left.

## What an accepted Path writes

Only the order and the line: `trickster story move <id> first | --before <id> | above --why
"<reason>"`, or a new stretch with `story line after <id> --goal "<goal>" --new` (accepted ideas, then the
path). Stories below the line keep their stage; nothing is ended. A fresh session reads `story line` and goes on
without planning again, unless the hand-off or a blocker says otherwise.
