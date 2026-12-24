# ux-built: the check of the built screen and its round (read from `ux-round.md`)

## The built screen
1. The ux-reviewer's run, the picture check:
   - It shoots the screen (`trickster shot <url> <out.png> --breaks --known <the Before picture's lines>`) and reads it in three steps: each section with its sheet; the page with `## Layout note`; then what lies between: gaps, edges in one line, heights side by side, two scrollbars, a fact shown twice, what the eye meets first. A difference from a target or the note is CHANGES; nobody saw the whole page before, so a fault between is CHANGES too. An improvement is drawn for its section only. What each of sheet, note and list decides: rule `feature-spec`; a whole-page target is compared as a whole.
   - The style file changed, or a palette was picked: `trickster palette check <screen-look file> --css <style file>`; a break or exit 2 is a `fix` (rule `colour-system`).
   - The project has a motion set: the diff and `trickster shot --still --steps`, as rule `motion-system` says.
   - Each answer of the brief is tried as a task with `trickster shot --steps`, by mouse and by keyboard: done or stuck, and the number of steps. Stuck is a `fix`; more steps than needed is a proposal.
   - It goes through the four lenses (`ux-read.md`) and returns the picture with a numbered mark on each spot, then `Works:` (at most 3 lines, what must stay), one line a number (`<k>. <part>: <what looks wrong> -> <the improvement> (look|behaviour)`) and `Not shown: <points>` for what a picture cannot show.
   - It draws the improved screen at the built width: a static copy of the built page, restyled, in the reviewer's own folder, with no script, no key or token, no form that sends and no live link, on the screens lane's sample data (without it the texts are replaced); one line says which parts it could not draw.
2. Its verdict says something on every lens (`--lens "<lens>: <text>"`), also with the rounds used up (an APPROVED without all four is no check, and a later screen change needs a new one), in the user's words: no path, file ending or CSS property. A proposal alone is never CHANGES. Rounds used up: no proposals. The text is one of:
   - `<small|big> <part>: <better form>, because <what the user gains>`, a proposal. `small`: same elements, same texts, same reading order, nothing `## Compare list` or `## Spec values` name; else `big`.
   - `fix <part>: <Concept>: <what is wrong>`, only with CHANGES.
   - `nothing found: <what was looked at>`, better than a made-up proposal.
3. `break:` lines: the builder fixes each one in the parts the story changed, unasked; an `old:` one is a low, one each; what also stands in the confirmed target is a proposal, never repaired silently. A `note:` is for the reviewer: a difference from the target (CHANGES), a proposal, or nothing.
4. Proposals: one message, the built screen with numbers beside the improved one, each with its lens and a plain reason: "Keep all (Recommended)", "Drop some", or what the user wants instead. No proposal: no question. Only "Drop some" lists the numbers, at most 4 a question.
5. All kept: the improved drawing is the result. Some dropped or changed: one more run with `Keep: <numbers>`, then "build this" or what is off (one redraw). On the yes save it with `trickster story picture <id> <png> --label "<screen> <width>: final"` (no `--replace`) and commit its SHA in `Targets:`. None kept: no drawing. A screen that cannot be drawn: the marked picture and the kept numbers are the order.
6. One fix brief to the same builder: the breaks and the kept numbers, with the new target. A `look` fix adds or changes its Compare-list row; a `behaviour` fix first gets its Spec value line and failing test. Then `built` again, one check, then the reviewers. A round is proposals, answers, one fix and one check; a later idea is a new story.
7. Every number and its answer (kept, dropped, changed) goes into the spec under `## UX round`, one line each. A kept one is a line in `docs/rules/taste.md` with its concept; the same choice twice becomes a rule line there. A dropped one is not made again on that screen.
8. Only the user picks and confirms a target. The ux-reviewer changes no code and no `Targets:` line; no agent redraws a confirmed target to match the build. `trickster merge` refuses a screen story whose newest check of the built screen is not APPROVED, at night too; the user's whole message "Skip design check #<id>" lifts the check of that story; an agent cannot.
9. With a round ahead the first-look question (`Look: first`) is not asked: the picture with the numbers is its picture.

## The look back

The answer to "In use for a week" is kept word for word on the story. A taste ("too much colour") is a dated `taste.md` line; never looked at, an idea "take <part> off <screen>"; missing or annoying, an idea, or a fix story when it hurts now; a fault a read let through, `trickster story retro log <id> --signal correction`.
