# UX round (docs/specs/ux-round.md, story #892): after a screen is built the owner picks fixes, once

Read from `notice.md` for a screen build, and by `trickster:ux-reviewer`. Off when `ui.uxReviewer` is off or `work.profiles.<name>.uxFindings` is 0.

## When

Every story that changes a file of `ui.files`, normal and risky routes, attended, after the builder's `built` and before the card review. Once per story; never on the tiny route or the direct path.
Findings N: the main conversation writes `Findings: <n>` in the ux-reviewer's brief: `uxFindings.big` for a new screen or 3 or more rows in the spec's `## Compare list`, else `.small` (light 3 and 3, the others 10 and 5). No line: 5. N is a ceiling; none is a valid answer.

## Steps

1. Run the ux-reviewer with `Findings: <n>`. It shoots the built screen (`trickster shot`), judges it by the four points below, and returns the picture with a numbered mark on each spot (worst first, at most N), then `Works:` (at most 3 lines, what must stay) and one line per number: `<k>. <part>: <what looks wrong> -> <the improvement> (look|behaviour)`. It adds `Not shown: <points>` for what a picture cannot show (states; a narrow width only where the project has one).
2. The same run draws the improved screen at the built picture's width: a static copy of the built page, restyled, in the ux-reviewer's own folder. The copy has no script, no key or token, no form that sends and no live link; it uses the screens lane's sample data (without it the texts are replaced), so no real title, name or path stands in a committed picture. One line says which parts it could not draw.
3. Show today's picture with the numbers, the improved one and the sources as links. Ask one question: "Keep all (Recommended)", "Drop some", or what the owner wants instead. Only "Drop some" lists the numbers, at most 4 a question.
4. All kept: the improved drawing is the result. Some dropped or changed: run the ux-reviewer again with `Keep: <numbers>` (one more drawing), then ask "build this" or what is off (one redraw). On the yes save it with `trickster story picture <id> <png> --label "<screen> <width>: final"` (no `--replace`) and commit its SHA in `Targets:`. None kept: no drawing. A screen that cannot be drawn: the marked picture and the kept numbers are the order, the old target stays.
5. Fix brief to the same builder: the kept numbers with their lines and the new target. A `look` fix adds or changes its Compare-list row; a `behaviour` fix first gets its Spec value line and failing test. One round; then the card review with its picture check once, against the target in force.
6. Every number and its answer (kept, dropped, changed) goes into the spec under `## UX round`, one line each. A dropped one goes no further; `taste.md` keeps its own rule.
7. Only the owner picks and confirms a target. The ux-reviewer changes no code and no `Targets:` line; no agent redraws a confirmed target to match the build.

## Away and the first look

Unattended: no round runs before the merge and nothing is applied. Both pictures are still made; the numbers go into one story per screen, `UX round: <screen>`, with the marked and the improved picture, named in the return report. The round does not hold the merge; the owner's look does where `ui.lookStep` is on.
A draft away: the problems, the research and the drawing are made; nothing is confirmed (no target) and the owner's round waits in the return report.
With a round ahead the first-look question (`Look: first`) is not asked: the picture with the numbers is its picture.

## A draft

A page, a section or a flow, new or redone, takes the long way; a change inside one existing part the short way (draw, critique, improve). The spec's head says which ran. The main conversation never draws. Start the runs one after the other:

1. `Problems: <what is asked>`: the real problems with their proof, and `Keeps:`. A screen that exists: start the screens lane's serve command first, put its address in the brief, stop it after. Nothing is drawn.
2. Show the problems once. The owner adds points and says what belongs, what is merged, what goes. Each answer is a `decision` on the story word for word; the next brief carries them.
3. `Research: <file>`: the ux-reviewer draws one clickable version from rule `ux-references` and `docs/references/`. Nothing fresh for this screen: `trickster:researcher` runs first and the brief names its file.
4. Commit the pictures before the draft read. It is the critique of the drawing and the spec in the same four points, never by the run that drew; it records its verdict at that commit. Write `Draft read: ux-reviewer <dd-mm> at <sha>` into the spec's `## Critique`: `spec-ready --agreed` refuses a screen story without it.
5. One problem or more: `Improve: <critique file>` improves the drawing once; a number it does not follow is named with its reason. Commit again, then `Read again: <critique file>` by a run that did not improve it, against the critique and the problems. At most two such rounds; what is left is told with the drawing. No problem: no such run.
6. The owner sees the improved drawing in the last question round, with what works, what was improved and what is left. A redraw the owner asks for gets one more `Read again`, outside the two rounds; the drawing of step 4 of Steps is not critiqued again.

## What is judged

The look as it stands in the picture; four points in this order. Finish: parts that touch, sit crooked or come from another design (a browser's own scrollbar). Balance: space and density, full beside empty. Lead: one thing the eye meets first; how many colors and weights compete. Repetition: the same words or facts twice. Contrast and size of text count under the point they hurt. How the screen is used comes after the look, and only when it stops the user. A screen with no real problem says so. No scores. What `docs/rules/taste.md` decided and the dropped numbers of `## UX round` stay out.

Sources: judge the screen beside 3 to 5 strong screens from different products, at least one of another kind of product (a chart, a timeline, a mail list), from `ux-references` and fresh ones found by the reviewer (public pages or pictures, linked, never copied into the repository). Each part takes after the source that does it best: a number that comes from one names it and what it does better. The result still reads as one design, not a collage, and copies no product's whole look. A good new source goes into `docs/rules/ux-references.md` with the fix round; the owner's `taste.md` and look rules win.

## The story's pictures

`Before: <screen> <width>` at spec time (a new screen has none), each drawing as `<screen> <width>: final`, `After: <screen> <width>` when built and again after a fix round (`trickster story picture`); `built` is refused without a newer After for each (`built-gate.js`; passes with a report line `no picture: <reason>`). The dashboard names them Before, Agreed and After.
