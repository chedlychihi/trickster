<!-- template: spec -->
# The check of the built screen (part of the design polish spec)

Belongs to `docs/specs/design-polish.md`: its Spec values 1 to 7 in full, with their numbers. Before the build: `docs/specs/design-way.md`. As it runs: `skills/orchestrate/ux-built.md`.

## Why the round of #892 did not happen
The last 8 merged look stories (16-12 to 21-12, one at night): design round 0, picture check 5.

| Seen | Cause | Answer |
|---|---|---|
| No round | only the picture check has a gate, and it asks "does it match?" | values 1, 4 |
| #1160 To do order: no check | `picture-hold.js` reads `Targets:` only in the branch's own specs; this one was in #1127's. `built` was refused five times, and work went on | the screen files decide (value 5) |
| #1020 Story window: no check | no `built` fact; the reviewers' brief named no branch: the hold let go | the merge asks again (value 5) |
| #965 Board: no check | merged a day before the hold (#966) | value 5 |
| "Stopped twice without a verdict" on #965 and #1020 | drawing runs owe no verdict: a false question hides a miss | value 5 |
| None at night | `ux-round.md` leaves unattended runs out | value 7 |

Example: `dash-35.png` beside the Plan panel built 22-12:

| Difference | Cause |
|---|---|
| Scrollbars with arrows | `scrollbar-width: thin` brings Windows' own bar; the target had `::-webkit-scrollbar` |
| Rows cut in half | never drawn: more rows than fit |
| "Install" bar out of line | "nothing left" never drawn; each row sizes its own columns |
| Titles, command cut | short sample texts; a spec rule (one line) |
| Up to 6 small scroll areas; "3 of 4 done" beside "1 open" | weak in the target |

## Spec values
1. **One run, four lenses.** The picture check becomes the one look at the result; the `Findings:` run of #892 goes. One reviewer goes through the lenses in this order, for drafts of a target too:

   | Lens | Question |
   |---|---|
   | Task | Can the user do what they came for, quickly, without a dead end? Their job: the spec's Use cases, else one line the reviewer states |
   | Look | Finish, balance, lead, repetition, as today |
   | Real content | Do long titles, full and empty lists and errors hold? |
   | Better fit | Is there a better form for this content than the agreed one? Beside 3 to 5 strong screens |

   They replace "What is judged" in `ux-round.md`, also its "use comes after the look".
2. **`trickster shot … --breaks`** prints a line per find, `<break|note>: <kind> <css path> "<first 40 characters>"`, then `breaks: <n>`; no browser: `breaks: not checked`.

   | Kind | `break:` | `note:` |
   |---|---|---|
   | `scrollbar` | takes room and has no style at all | styled by the standard properties only |
   | `cut row` | `overflow: hidden` or `clip` crosses a line of text or a filled or bordered box, 3 px or more each side | a scroll area does: the rest can be reached |
   | `cut text` | clipped, full text nowhere | ellipsis with the full text in `title` or `aria-label` |
   | `nested scroll`, `out of line` | never yet | scroll in scroll; 1 of 4 or more like rows starts 1 to 40 px off |

   - Boxes of 1 or 2 px are skipped. `data-intended="<reason>"` on the element makes its line a `note:` with the reason.
   - `--known <file>` takes the lines of the Before picture: those come out as `old:`, not counted.
   - The builder fixes each `break:` in the parts the story changed, unasked. An `old:` one is a low, one each. What also stands in the confirmed target is a proposal, never repaired silently.
   - A `note:` is for the ux-reviewer: a difference from the target (CHANGES), a proposal, or nothing.
3. **Settings.** `uxFindings: { proposals: 3, rounds: 1 }` in all four profiles; `proposals` 1 to 10, `rounds` 0 to 3. `rounds` 0: no round, no hold, no merge gate. A round: proposals, answers, one fix, one check. A later idea is a new story.
   - Migration, format 21: `big` and `small` both 0 → `rounds: 0`; else `proposals` is the larger one, at most 3 (they counted faults). A notice names both.
4. **The verdict speaks on every lens.** While a round is left, the ux-reviewer's verdict on a built screen needs `--lens "<lens>: <text>"` for every lens, with one of:
   - `<small|big> <part>: <better form>, because <what the user gains>`, a proposal; `fix <part>: <Concept>: <what is wrong>`, only with CHANGES (value 16);
   - `nothing found: <what was looked at>`: an honest answer, better than a made-up proposal.
   - The user's words: a path, a file ending or a CSS property is refused. A lens missing or malformed: refused with the form, nothing recorded. A proposal alone is never CHANGES. Rounds used up: proposals are refused.
   - Each proposal is an open question on the story, `Design, <lens>: …`; open at the merge, it is asked for a home, as today.
   - `small`: same elements, same texts, same reading order, and nothing `## Compare list` or `## Spec values` name. Anything else is `big`.
5. **Nobody passes unchecked.** A result verdict is a ux-reviewer's on a commit of the branch that already holds the story's screen change; a draft read never counts. An APPROVED is one only with all four lenses said, and only while the story's screen files stay as checked. Files under `docs/specs/` are never a screen change (in `isScreenChange`), a drawing's page too.
   - The reviewers' start is held until there is one, also with no `Targets:`, no `built` fact or no branch in the brief (then the story's linked branch). While the user is there it also holds for an open design question, and for a check after the last answer that was built.
   - `trickster merge` refuses a story whose PR changes `ui.files` unless its newest result verdict is APPROVED. By night the same: the round has run, no answer is waited for.
   - The user's own message "Skip design check #<id>" lifts it, kept as a fact `design-skipped`; only that message's fact counts, an agent's is refused. The tiny route and a `Words:` spec (#973) stay exempt.
   - A ux-reviewer that stops without a verdict is asked about only when the story holds a screen change.
6. **The order.** 1 verdict, with the improved drawing. 2 answers: one message, the built screen with numbers beside the improved one, its lens and a plain reason each; "Keep all (Recommended)", "Drop some" or own words; no proposal: no question. 3 one fix brief: breaks and kept numbers. 4 `built`. 5 the check. 6 the reviewers. The answers stand under `## UX round`; the yes makes the drawing the new target, as today.
7. **Night or Away: no step 2.** Breaks and `small` proposals are built, a commit each (`Polish: <part> (#<id>)`); `big` ones are drawn and wait.
   - The target and its SHA stay. Each one built is a line under `## UX round`, `<element> <property>: target X, built Y`; picture check and card-reviewer take exactly these as agreed.
   - The return report lists them with before and after picture, reason and undo (a new PR reverts the commit), then the big ones with their picture.
   - One that turns a test red or reads worse is reverted and waits.

## Decisions
| # | Question | Answer |
|---|---|---|
| 1 | What is built at night? | only `small` (orchestrator, 22-12, recommended) |
| 2 | Proposals per screen? | at most 3 (orchestrator, 22-12, recommended) |
| 3 | Rounds? | a profile setting, 1, also at night (owner 22-12) |

## Test plan

In `docs/specs/design-polish.md`: journeys shot-breaks, polish-round and polish-gate, and the "Rules" line for the migration.

## Status

- 22-12: built; split from `design-polish.md`, no value changed.
