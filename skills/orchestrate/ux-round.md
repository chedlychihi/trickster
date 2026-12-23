# UX round (stories #892, #1181): when it runs, the runs before the build, the night
Read by the main conversation. Off when `ui.uxReviewer` is off. The brief of each run names the file its agent reads:

| Run | File (`trickster rule skill:orchestrate/ux-draw`, the others alike) |
|---|---|
| `Problems:`, `Parts:`, `Screen:`, `Improve:`, `Keep:` | `ux-draw`: the design way, the files it leaves |
| Draft read | `ux-read`: the draft read, the four lenses |
| Picture check, after `built` | `ux-built`: the built screen; the four lenses in `ux-read` |

## When
- **Before the build**: the design way, for every screen story that needs a new or changed target. `Way: long` or `Way: short` (rule `component-sheet`) says how far it goes; a tiny or `Words:` spec has none.
- **After the build**: every story that changes a file of `ui.files`, after the builder's `built` and before the reviewers. Never on the tiny route, the direct path or a `Words:` spec.
- `work.profiles.<name>.uxFindings`: `proposals` is the most better forms one screen is offered, `rounds` the number of rounds after the build. `rounds` 0: no round, no hold, no merge gate.

## The runs before the build
The main conversation never draws. One run after the other.

1. `Problems: <what is asked>`. A screen that exists: start the screens lane's serve command, name its address in the brief, stop it after.
2. The user adds points and says what belongs, what is merged, what goes; each answer is a `decision` on the story word for word, carried in the next brief.
3. `Parts: <file>`: content, real screens and parts; nothing fresh in `ux-references`: `trickster:researcher` first, its file named.
4. `--breaks` runs on the drawing (`trickster shot`) before its draft read. Commit the pictures before the draft read. At most one read a drawing: its findings get one `Improve: <critique file>`, which checks its own result against that list; commit; no agent reads again before the user. Then write `Draft read: ux-reviewer <dd-mm> at <sha>, improved at <sha>` (nothing improved: no `improved at`) into `## Critique`: `spec-ready --agreed` refuses a screen story without it, and a picture changed after it.
5. The user sees no drawing that had no draft read, a single part or a correction too; the message that shows it says what the read found and what stays unsolved, and lists what the draft leaves out, with the reasons (content inventory), never only in a hand-off. The user judges the result: scrolling, sizes and states are checked by the draft read and by tests, never shown one by one.
6. `Screen:` draws the screen from the accepted parts (short way: the one drawing), then steps 4 and 5.

The critic is tested too: a remark of the user on a drawing the critic let through is logged, one entry each: `trickster story retro log <id> --signal correction --subject "ux-round <n> <picture>@<sha7>" --evidence "<the user's words>"`.

## Away and night
- Before the build: the problems, the parts and the drawing are made; the user's two rounds (the brief, the parts) are answered from the story and the user's words, marked as guessed; no offer is built. Nothing is confirmed; the user's round waits in the return report.
- After the build the round runs and no answer is waited for: breaks and `small` proposals are built, a commit each (`Polish: <part> (#<id>)`); `big` ones are drawn and wait.
- The target and its SHA stay. Each one built is a line under `## UX round`, `<element> <property>: target X, built Y`; the picture check and the card-reviewer take exactly these as agreed. One that turns a test red or reads worse is reverted and waits.
- The return report lists each built one with before and after picture, reason and undo (a new PR reverts the commit), then the big ones with their picture. A kept one is a `taste.md` line only after the user's yes.

## The story's pictures
Added with `trickster story picture`, by an agent only to its brief's story. A label is its sentence: understood without the chat.
- `Before: <screen> <width>` at spec time (a new screen has none), each drawing as `<screen> <width>: final`, `After: <screen> <width>` when built and after a fix round: commit, shoot, add. `built` and `ship` are refused without a newer After (or a line `no picture: <reason>`).
- `spec-ready --agreed` adds each `Targets:` picture as `Target: <name>`.
- Working pictures, copied from the hand-off folder: `Draft: <screen>`, a drawing shown to the user (the drawing agent, before it reports); `Critic: <what the user sees>`, a finding cut out or now beside better (the critic, those that stop the draft). A proposal still waiting for the user has no label yet.
- `Lesson: <what was learned>`: a remark's picture worth keeping (main conversation, with the remark's log line).
- At most 20 working pictures; they go seven days after the story is done. The user's own carry `--by you` and stay.
