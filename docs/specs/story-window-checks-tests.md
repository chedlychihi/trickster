<!-- template: spec -->
# Story window and Checks page: test steps, and what each part stands on

Belongs to `story-window-checks.md` (agreement, values, build).

## Spec values

Every section below.

## What a part stands on

Reuse: the sources in the data file; `ghAsync`, `readChecks`, `logPiece`, `readReport`, `detailOf`, `rerun`, `writeJson`; of #965 `prChecks` with its failing-lines read, `Section`, `Group`, `ListFoot`, `Lines`.

- E stands on data that is there: this PC's checks, `prChecks` of #965, main's state from #1194. Until F, Earlier holds only this PC's checks, and a red GitHub check in the window opens its address on GitHub.
- C and D use the text of B.
- `server.js` has 259 lines; #965 moves its asset table out. New reads still go elsewhere, one line each here.
- First start: GitHub's last 100 runs are read in up to five rounds.

## A finished story's spec

The new board (#965) took specs out of its Reports. So the window's Documents tab lists the spec of a finished story too, one without a `spec-agreed` or `critiqued` fact included: then the spec that the story's own text names, as the listing before #965 found it (`namer` in `scripts/dashboard/documents.js`). Test: window-read, a finished story without such a fact shows its spec, one without a spec shows none.

## Rejected too

- GitHub runs in the story store: a cache is no story data.
- HTML strings from the server markdown: the pages take none.
- The recap line under an ended story's title: not on the accepted sheet, and Done says it.

## Test plan

Files and parts: `story-window-checks.md`.

window-waits:

1. A green open pull request, a question, a hold with `--until`, `--after` and `--ask`, a red check, two proposals → its one block, never "nothing to do"; the board names the same wait
2. A look-only browser → the reason still shown and one sentence with `trickster dashboard --link`; no button that changes anything
3. Red on GitHub only, an agent at work → the red block; a question and a red check → the question
4. A merge in the queue → "Merge is queued", no command; an unread check → the command without "passed"; checks passed and 2 lines open → "Checks passed, 2 lines still open", no command; a red check → the red row, no command
5. Ended by a merge, answered, dropped, put into another → each its words; a decision with source `answer 1` → one proposal left
6. A project's own stage → named in the bar; "Not doing" with an open line → the words of today's command

window-read:

1. Details with a table, `<script>`, a `javascript:` link → a table; the rest is text, no link
2. A spec only on the branch → its text; changed on the branch → the branch's text; on no branch → "not on main yet"; a name outside `docs/specs/` or another story's branch name with `..` → 404
3. A report from the board → no story head, the arrow closes; `#<id>` opens a known story, an unknown one is text
4. Two stories put into this one, one old "Merged from" block → three rows, the details without the block
5. A review with a verdict, a hand-off, neither → state, first sentence, no state

window-lists:

1. Open, ticked, moved, dropped and `from` lines, a question → the list's own order, open first once lines fold; no dropped line, no question; "the merge waits for n" at the merge, not in Building; a tick by hand and its Undo
2. 60 entries, five equal holds, a decision with the source "Yes, keep three", one with "orchestrator; card review" → Main points shows both, the first as "You decided", and "5 times"; Everything all, with the agent runs
3. A run with a `line` and an old one without → its words, "no words kept"
4. A job card for part B with its agent → the agent on that line only

checks-history:

1. A read, a new server, `gh` failing → the same rows, "GitHub not read", no "All green"; the same page without a github.com origin → this PC's rows, no GitHub row and no note
2. A `gh` that hangs, runs kept an hour ago → while it hangs, the kept rows and "GitHub not read" with that time
3. 600 runs, main's newest 50 the oldest of them, one over 30 days old → 500 and those 50 kept, that one gone; a broken file → started again
4. A rerun of a held run → its new result; a job read that fails → read again; a running push on main → in Now
5. A read that finds nothing new → `readAt` has moved on, the state is not built again; a red pull request run from a fork's branch called main → listed under its pull request, main stays green
6. Kept runs, then 300 new ones → one read of 500, all there, no note; 700 new ones → "GitHub not read from … to …", and it stays over a new server
7. 8 red jobs, one already read for `prChecks` → 5 log reads in the first round, 2 in the next, that one never again
8. Main red, then green → Done's words and Now say the same, from one kept list

checks-days:

1. Red then green tries of one story across midnight → one row in "Night to", passed, "2 tries, 1 failed"
2. Main red, a story red on one of a commit's two workflows → both in Now, not in Earlier; the failing test's lines, no passed line
3. `unapproved`, `timeout`, an unknown reason → the words and commands of value 15
4. A story red on GitHub, then every part green on this PC → still red, and it says on GitHub; then green on GitHub → passed
   - 4b (part E). A story and main red on this PC at their heads → both in Now; a new commit on each → both in Earlier, "older commit", still red, not counted as passed; a head that cannot be read → stays in Now
5. A red branch without story or open pull request → in Earlier, not in Now
6. 7 stories in a night → 5 rows and "2 more"; tries 7 and 9 hours apart across 18:00 → one group, two groups; a part with 9 runs → never "fails most"
7. `?run=` of a PC check, with part F of a GitHub run → that row open; Failed leaves out a story that passed in the end; Stop only on this PC, after one question
8. Only `plan` red, every lane skipped → red, `plan` is its red part
9. `unit.3of4` red, then all five pieces of a new split green → passed; a red part of main that is gone, then a green nightly run on the same system → not red
10. Main's reader without an answer, no red here → "GitHub not read", no "All green"; it answers green → "All green"; red on Windows → in Now, "Windows" and "not required for a merge"
11. Main's Ubuntu parts green, one Windows part red → main red, that part with its system

## Status

- 24-12: cut out of the other three files, which were over the size limit; new is only "A finished story's spec", found at the board's review.
