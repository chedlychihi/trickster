# Board redesign, story #342 (Board redesign): final targets

One design per screen, composed from the owner's picks. Every page is plain HTML/CSS on the real tokens: `../t.css` holds the tokens of `scripts/dashboard/assets/look.css`, and `../p.css`, `../q.css` and `f.css` hold the shared pieces. Shots are 1440 wide. A board first screen is 1440x900, taken with the `#…-h900` hash, because headless `trickster shot` reports the window height about 100 px short. Pictures and the live console text are stand-ins; ids, titles, PRs, lane counts and stage history are real (29 Nov).

## final-board · `final-board.html`
Header from 1r A: three zones, with Board · trickster · main on the left; the Inbox triage button and the live facts in the middle; the need-you pill, live and Idea on the right. Under it sits a proportional stage bar with a legend that filters. Cards follow 7r C (stage-coloured left edge, segmented steps bar, agent avatar) with 7r B's labels and cover layout. Next shows compact 40 px rows with a label, ▣ n and a mini progress bar, plus "+N more". The running checks use 18 A's graph with the live console on its right, as in 18 B. The board and the rail form one grid, and Done spans the width beneath both.
Placement note: a graph with a console beside it needs about 900 px, so the running checks sit in a foldable "In flight" band above the board. The rail keeps Agents and last runs, and Waiting first use.
- `final-board-1440x900.png`: first screen. The In flight band shows #329 ship (sync, 8 lane nodes, unit running 4:02, then PR) and the train (sync → merge gate → merge → tag). The unit console is on the right with a caret. Below: board, rail, and the Done fold.
- `final-board-1920x1080.png`: the same at 1920x1080. The grid fills to Done with no empty band.
- `final-board-full.png`: the full page with everything folded.
- `final-board-needs-open.png`: the "3 need you" popover (#293, #313, Sweep), with one filled verb each.
- `final-board-inbox-open.png`: the triage drawer, opened from Inbox in the header, the stage bar or the sidebar. It shows one item (#327) with Accept as the primary action and keys 1/2/3/H and J/K.
- `final-board-done-open.png`: Done open with 5 rows, newest first. #325 has its 84×48 picture. The Closed-without-PR fold is open.
- `final-board-peek.png`: card peek, 22 B. #292 expands in place in Your look (its column widens). It shows the Before/After cover, the two checks and the Look OK / Needs changes buttons.
- `final-board-390x844.png`: narrow screen. The sidebar becomes a top bar, panels are folded with their summaries, and the stage tabs show Build.

## final-runs · `final-runs.html` / `final-runs.png`
Round-2 13 A: a quiet table, newest first. A check and its ship on one sha count as one run, and repeats collapse to ×N (#323 ×4 shown open). It has kind and result segments plus Branch and Story chips. The expanded red row (d6f3f7d) shows the 18 A graph (sync, docs, ship, lib, a red unit, PR skipped) with the console on its right, opened at `not ok 78 - lane-lock: two runners of lane A`.

## final-checks · `final-checks.html` / `final-checks.png`
Round-2 14 A. In flight sits on top, each run drawn as the 18 A graph with its live console on the right: #329 ship (unit running) and the train (merge gate running). Below is the lane table: last result, usual time, failed n of m, last failure, Log. A note says usual time needs per-lane durations recorded.

## final-changes · `final-changes.html` / `final-changes.png`
15 A digest. Groups by main story have plain-language lines with PR and story; fixes with nothing on screen fold into one line per group. A side rail holds the since choice (last hand-off, 24 h, 7 days), a proportional bar of the 13 PRs, and the versions. The stale dashboard warning is a header pill.

## final-story-panel · `final-story-panel.html` / `final-story-panel.png`
Composed from 19 A, B and C on real #75:
- from B: the stage stepper under the title, with time per stage, "2 rounds" and Reopen;
- from A: the property grid, Done when 2 of 2, and steps capped with "+ Add";
- from C: a History spine, newest first, where log notes, the PR and the Before/After pictures hang on their stage ("went back" marked);
- a note/answer box at the bottom.

## final-todo · `final-todo.html` / `final-todo.png`
20 A. The workspace sidebar has views, pages and the main stories with progress bars. The To-do is a ranked list grouped by main story, with drag handles, a cap per group ("+6 more") and folded groups.

## final-empty · `final-empty.html` / `final-empty.png`
21 B: a calm empty board for a fresh repo. All six columns show their stage hint as empty text, with one "+ Idea" in Next. The rail says "Nothing running · trickster check" and "No runs yet", and the header pill reads "Nothing needs you".

## final-codex-inbox · `final-codex-inbox.html` / `final-codex-inbox.png`
Part 16 in the final shell (workspace sidebar, header pill). Ready to collect 3 (#63, #59, #5) each have a primary Collect. Failed 2 (#75 exit 1, #70 timed out) have Log and Run again. Collected 14 is folded.

## final-error · `final-error.html` / `final-error.png`
Part 17: the error box with Retry. It is red only for the fact itself, says what failed and how old the data shown is, and has one Retry. It also shows the quiet "Retrying…" state and the compact form inside a rail panel.

Owner fixes (29-11), applied to every final-board shot:
- Fix and Chore chips are neutral, never red.
- Main-story labels use the short form ("B · #31", full name on hover) and wrap rather than cut.
- Next rows give the title the row width: the kind becomes the left edge, and `▣ n` plus a 26 px steps bar sit at the right.
