# UX round (stories #892, #1181): from the user's first words to the built screen
Read by the main conversation and by `trickster:ux-reviewer`. Off when `ui.uxReviewer` is off.

## When
- **Before the build**: the design way, for every screen story that needs a new or changed target. `Way: long` or `Way: short` (rule `component-sheet`) says how far it goes; a tiny or `Words:` spec has none.
- **After the build**: every story that changes a file of `ui.files`, after the builder's `built` and before the reviewers. Never on the tiny route, the direct path or a `Words:` spec.
- `work.profiles.<name>.uxFindings`: `proposals` is the most better forms one screen is offered, `rounds` the number of rounds after the build. `rounds` 0: no round, no hold, no merge gate.

## The design way (named concepts)
Small to large. The main conversation never draws. One run after the other.

| Step | Run (brief line) | What | Written in the spec |
|---|---|---|---|
| 1 Screen brief | `Problems: <what is asked>`, then the user's round | problems with proof and `Keeps:`; then four questions: When do you open it? What must you know at first glance? When does it let you down? What may go? Then the offers. **jobs to be done**: does each part serve what the user came to do? | `## Screen brief` |
| 2 Content | `Parts:` (one run for steps 2 to 4) | the real data: field, source, usual and largest count, longest text, how often empty. **content first**: is the data known before anything is drawn? **information architecture**: is it on the page, and in the order, where the user looks for it? | `## Content` |
| 3 Real screens | same run | 3 to 5 public product pages at full size (`trickster shot`), per part what is learned from which; the project's own drawings do not count | links in `ux-references` |
| 4 Parts | same run | a sheet for each new or changed part that shows data, and one picture with before and after of each, a number on each part. **component design**: does each part work alone, in all its data cases and everywhere it is used? | `## Components`, `Components:` |
| 5 Draft read | a new agent | below. **fresh eyes**: has the reader neither drawn this nor read it before? | `Draft read:` |
| 6 The user judges the parts | the user's round | they answer by number ("3 and 7 are off"); numbers stay from drawing to drawing | `Accepted:` |
| 7 The screen | `Screen:`, then steps 5 and 6 | built from the accepted parts only | `Targets:`, `States:` |
| 8 Try-out | the check of the built screen (lens Task), no run of its own | each answer of the brief is tried as a task with `trickster shot --steps`, by mouse and by keyboard: done or stuck, and the number of steps. **usability test**: can the user finish their task? Stuck is a `fix`; more steps than needed is a proposal | the verdict's lens Task |

- **interaction pattern**: is there a known feature (resizable panels, saved views, a command palette) that fits the user's own words? Offered in the round of step 1, before drawing: one question with several choices, at most 3, "none of these" is a full answer; none fits: no question. Each offer reads `<Pattern>: <what you can do with it>. <why here>. <what it costs>`, with a small sketch where words do not show it, and names the product it was seen in, never as the reason. From the `offer:` lines of rule `ux-references` (the project's own file first). A yes is a `decision` on the story, a line under `## Screen brief` and part of the drawing; a no is a line there too and is not offered again for that screen. Step 3 adds a pattern met in a real product to the project's file, at most 2 a screen. Nothing is built because others have it.
- **design regression**: old and new side by side, is the new one better? Better stays, equal or worse goes back. The measure is the `Accepted:` picture (`git cat-file blob <sha7>`), else the `Before:` picture; a new screen has none. Any part may change, also one nobody named. The brief of the next drawing run and of its draft read names it.
- `Way: short`: one drawing, one draft read, one round with the user; no step 7. The brief is one question, asked only when the story does not answer it. New real screens only when `ux-references` has none for this kind, or only ones older than `referenceMaxAgeDays`. At most 1 offer, for the part that changes.
- A correction: only the part it names is drawn again, read again and shown alone beside the accepted one, then the screen.

## The runs before the build
1. `Problems: <what is asked>`. A screen that exists: start the screens lane's serve command, name its address in the brief, stop it after.
2. The user adds points and says what belongs, what is merged, what goes; each answer is a `decision` on the story word for word, carried in the next brief.
3. `Parts: <file>`: content, real screens and parts; nothing fresh in `ux-references`: `trickster:researcher` first, its file named.
4. `--breaks` runs on the drawing (`trickster shot`) before its draft read. Commit the pictures before every draft read and before the last read. A clean first read is the last one. Else `Improve: <critique file>`, commit, then the last read by a new agent. At most two reads a drawing. Then write `Draft read: ux-reviewer <dd-mm> at <sha>` into `## Critique`: `spec-ready --agreed` refuses a screen story without it, and a picture changed after it.
5. The user sees no picture that no draft read has seen, a single part or a correction too; the message that shows it says what the read found. The user judges the result: scrolling, sizes and states are checked by the draft read and by tests, never shown one by one.
6. `Screen:` draws the screen from the accepted parts (short way: the one drawing), then steps 4 and 5.

## The draft read (named concepts)
By a new agent that neither drew the drawing nor read it, and not told the earlier verdicts; its brief names the user and their questions. It writes its own list first, then opens the older critique and says which findings are solved.

1. Page first: the whole screen at 25 percent. What is seen first, second, third, and is that what the user must know? Count what has emphasis (tiles, bold, colour).
2. Part by part: list every visible part (each header with its left, middle and right, group line, row kind, button, chip, label, count, small bar, open panel, line under a list, icon kind with its number on the page, empty area over 30 px, at the edges too). Each at full size, three answers in a few words:

| Question | Concept |
|---|---|
| What does the user get from it? Nothing: it goes | **purpose**: does this part earn its place? |
| What does it belong to, and does it stand there with even room around it? | proximity (composition) |
| What is the best known form of this part in a strong product, and how far is this one from it? | interaction pattern |

- **design critique**: is each finding a fault, or a clearly better form, against a known one? "Normal", "consistent" and "acceptable" are no answers; the same weakness in every section is one big finding. At most 12 findings a read, worst first (`Way: short` at most 5). Small parts have their own list beside it, at most 6 (a button or a chip stands in every row, so its fault does too): size, room inside, words, colour, its states, every place it is used; large findings never push them out.
- Then the 9 composition lines of rule `screen-drafting`, then the lenses Task, Real content and Better fit for what is still missing. It names the three remarks the user will most likely make next, as findings. A product named from memory says so.
- `Way: short`, a correction and the built screen: list only the changed parts and what touches them.
- The findings of the last read are improved or told to the user with the picture. If improved, the same agent is continued once with `Confirm: <critique file>`: each finding solved or not, and every spot changed since its read judged as new, with what is left where something was removed. Untouched spots are not read again: this is no third read. It records APPROVED at the new commit. What is unsolved or new is told with its number, never improved again before the user answers; a changed spot that is worse goes back to the old form, without another read.
- The critic is tested too: a remark of the user on a drawing the critic let through is logged, one entry each: `trickster story retro log <id> --signal correction --subject "ux-round <n> <picture>@<sha7>" --evidence "<the user's words>"`.

## The four lenses
One reviewer goes through them in this order, for a drawing and for a built screen.

| Lens | Question |
|---|---|
| Task | Can the user do what they came for, quickly, without a dead end? Their job: the spec's Use cases, else one line the reviewer states |
| Look | Finish: parts that touch, sit crooked or come from another design (a browser's own scrollbar). Balance: space and density, full beside empty. Lead: one thing the eye meets first; how many colors and weights compete. Repetition: the same words or facts twice. Contrast and size of text count under the point they hurt |
| Real content | Do long titles, full and empty lists and errors hold? |
| Better fit | Is there a better form for this content than the agreed one? |

No real problem: say so. No scores. What `docs/rules/taste.md` decided and the dropped numbers of `## UX round` stay out. Judge beside 3 to 5 strong screens from different products, at least one of another kind (a chart, a timeline, a mail list), from `ux-references` and fresh ones (linked, never copied into the repository); a number that comes from one names it and what it does better.

## The built screen
1. The ux-reviewer's run, the picture check: it shoots the screen (`trickster shot <url> <out.png> --breaks --known <the Before picture's lines>`), compares it with the target (a difference is CHANGES), goes through the four lenses, and returns the picture with a numbered mark on each spot, then `Works:` (at most 3 lines, what must stay), one line a number (`<k>. <part>: <what looks wrong> -> <the improvement> (look|behaviour)`) and `Not shown: <points>` for what a picture cannot show. The same run draws the improved screen at the built width: a static copy of the built page, restyled, in the reviewer's own folder, with no script, no key or token, no form that sends and no live link, on the screens lane's sample data (without it the texts are replaced); one line says which parts it could not draw.
2. Its verdict says something on every lens (`--lens "<lens>: <text>"`) while a round is left, in the user's words: no path, file ending or CSS property. The text is `<small|big> <part>: <better form>, because <what the user gains>` (a proposal), `fix <part>: <Concept>: <what is wrong>` (only with CHANGES) or `nothing found: <what was looked at>`, better than a made-up proposal. `small`: same elements, same texts, same reading order, nothing `## Compare list` or `## Spec values` name; else `big`. A proposal alone is never CHANGES. Rounds used up: no proposals.
3. `break:` lines: the builder fixes each one in the parts the story changed, unasked; an `old:` one is a low, one each; what also stands in the confirmed target is a proposal, never repaired silently. A `note:` is for the reviewer: a difference from the target (CHANGES), a proposal, or nothing.
4. Proposals: one message, the built screen with numbers beside the improved one, each with its lens and a plain reason: "Keep all (Recommended)", "Drop some", or what the user wants instead. No proposal: no question. Only "Drop some" lists the numbers, at most 4 a question.
5. All kept: the improved drawing is the result. Some dropped or changed: one more run with `Keep: <numbers>`, then "build this" or what is off (one redraw). On the yes save it with `trickster story picture <id> <png> --label "<screen> <width>: final"` (no `--replace`) and commit its SHA in `Targets:`. None kept: no drawing. A screen that cannot be drawn: the marked picture and the kept numbers are the order.
6. One fix brief to the same builder: the breaks and the kept numbers, with the new target. A `look` fix adds or changes its Compare-list row; a `behaviour` fix first gets its Spec value line and failing test. Then `built` again, one check, then the reviewers. A round is proposals, answers, one fix and one check; a later idea is a new story.
7. Every number and its answer (kept, dropped, changed) goes into the spec under `## UX round`, one line each. A kept one is a line in `docs/rules/taste.md` with its concept; the same choice twice becomes a rule line there. A dropped one is not made again on that screen.
8. Only the user picks and confirms a target. The ux-reviewer changes no code and no `Targets:` line; no agent redraws a confirmed target to match the build. `trickster merge` refuses a screen story whose newest check of the built screen is not APPROVED, at night too; the user's whole message "Skip design check #<id>" lifts the check of that story; an agent cannot.
9. With a round ahead the first-look question (`Look: first`) is not asked: the picture with the numbers is its picture.

## Away and night
- Before the build: the problems, the parts and the drawing are made; steps 1 and 6 are answered from the story and the user's words, marked as guessed; no offer is built. Nothing is confirmed; the user's round waits in the return report.
- After the build the round runs and no answer is waited for: breaks and `small` proposals are built, a commit each (`Polish: <part> (#<id>)`); `big` ones are drawn and wait.
- The target and its SHA stay. Each one built is a line under `## UX round`, `<element> <property>: target X, built Y`; the picture check and the card-reviewer take exactly these as agreed. One that turns a test red or reads worse is reverted and waits.
- The return report lists each built one with before and after picture, reason and undo (a new PR reverts the commit), then the big ones with their picture. A kept one is a `taste.md` line only after the user's yes.

## Files and hand-off (named concepts)
- **artifact lifecycle**: does every file have its place and its end? Crops, variants, sheets in work and critique files stand with the agents' hand-offs (`.trickster/handoffs/<id>-drafts/`), never in the repository or beside the spec. On the story's branch: only the picture under judgement, one a screen or part; an improved one replaces it under the same name; another spec's pictures are not touched. A picture that still waits for the user is saved with `trickster story picture`.
- **design handoff**: does the next one see the idea, not only read it? Critic to drawer: a cut-out of the spot with the finding's number, the concept's name and what the user sees, a small example, how to check it ("at a quarter size the red check is seen first"). The small example, for the 3 worst findings about looks (all when fewer; more only when words do not show it): the critic changes that one part in a copy of the drawing's page and shoots it, now and better; it never edits the drawing. A wrong word or number needs text alone; for a big one a picture of a real product may stand instead. It shows the idea, it is no order: better is allowed, worse is not; the last read lays old, example and new side by side.
- The builder gets the picture and the drawing's own page (`docs/specs/pictures/<spec>-<n>.html`, only for the picture under judgement: no script, no outside address, no real user data) and takes sizes, colours, spacing and type from it, never from a sentence or by eye. No page exists: the sheet's table gives the values and the card says so.

## The story's pictures
`Before: <screen> <width>` at spec time (a new screen has none), each drawing as `<screen> <width>: final`, `After: <screen> <width>` when built and after a fix round (`trickster story picture`); `built` is refused without a newer After (`built-gate.js`; or a report line `no picture: <reason>`).
