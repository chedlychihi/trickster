<!-- template: spec v4 -->
# Design polish: the built screen gets the same design care as its target (story #1181)

Goal: the user gets the best screen, also where they agreed to less because they did not know better. A confirmed target is the floor, not the ceiling.
Done when: A built screen has no cut or crooked part, and every better design was built or shown to the user with a picture.
Not included: app screens outside a browser; a second agent run; one owner's taste in the core; a merge held for an answer at night.
Screens: none changed here. Route: risky (a hook and the merge gate).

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

## Use cases
- A user wants no cut or crooked part when a screen is built → Spec value 2
- A user wants to hear of a better design than the agreed one when it is built → Spec value 4
- A user wants to decide with a picture and a plain reason when they are there → Spec value 6
- A user wants a better screen, and a way back, when they return in the morning → Spec value 7
- A user wants long titles and full lists in the draft when they confirm it → Spec value 8
- A user wants the next draft to start from what they liked → Spec value 9
- A user wants to say what they must see first, and to judge parts before the whole screen → Spec value 11
- A builder wants the idea behind each part, for any data, when they build it → Spec value 12
- A user wants a screen that looks designed, not like a printed table → Spec value 13
- A user wants a new draft that never loses what they liked → Spec value 14
- A user wants no picture that nobody checked → Spec value 15
- An agent wants the known name of each design rule, to use all it knows about it → Spec value 16
- A user wants to hear what a screen could do before it is drawn, and choose → Spec value 17
- A user wants no loose draft files in their project → Spec value 19
- Whoever draws or builds a screen wants the good practice of that job at the start → Spec value 10

## User journeys
First and daily:
- 1. a screen is built 2. breaks and proposals in one picture 3. the user keeps two 4. one fix round, one check 5. the reviews → test: polish-round
- 1. brief, content, parts 2. another run reads them 3. the user picks by number 4. the screen from the parts → test: target-states
Failure and recovery:
- 1. a screen story reaches the merge unchecked 2. refused, with what to start → test: polish-gate
Another person or machine: none: the round runs where the screen was built
Leaving and off:
- 1. the user sleeps 2. small improvements are built 3. a big one waits with its picture 4. merged → test: polish-gate
- 1. `rounds` is 0 2. nothing is asked or held → test: polish-round

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Breaks a script finds | 1 |
| B | The round that cannot be skipped | 3 |
| C | Better targets, and the texts | 3 |
| D | The design way | 2 |

- A1 `--breaks` (2). B1 `--lens` (4). B2 the knob, its migration (3). B3 hold and merge gate (5). C1 `States:` (8). C2 texts (1, 6, 7, 9). C3 the two lists, Codex's prompt (10, 13). D1 the ready check (15). D2 the way in the texts (11, 12, 14, 16).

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
5. **Nobody passes unchecked.** A result verdict is a ux-reviewer's on a commit of the branch that already holds the story's screen change; a draft read never counts. Files under `docs/specs/` are never a screen change (in `isScreenChange`), a drawing's page too.
   - The reviewers' start is held until there is one, also with no `Targets:`, no `built` fact or no branch in the brief (then the story's linked branch). While the user is there it also holds for an open design question, and for a check after the last answer that was built.
   - `trickster merge` refuses a story whose PR changes `ui.files` unless its newest result verdict is APPROVED. By night the same: the round has run, no answer is waited for.
   - The user's own message "Skip design check #<id>" lifts it, kept as a fact `design-skipped`; an agent's is refused. The tiny route and a `Words:` spec (#973) stay exempt.
   - A ux-reviewer that stops without a verdict is asked about only when the story holds a screen change.
6. **The order.** 1 verdict, with the improved drawing. 2 answers: one message, the built screen with numbers beside the improved one, its lens and a plain reason each; "Keep all (Recommended)", "Drop some" or own words; no proposal: no question. 3 one fix brief: breaks and kept numbers. 4 `built`. 5 the check. 6 the reviewers. The answers stand under `## UX round`; the yes makes the drawing the new target, as today.
7. **Night or Away: no step 2.** Breaks and `small` proposals are built, a commit each (`Polish: <part> (#<id>)`); `big` ones are drawn and wait.
   - The target and its SHA stay. Each one built is a line under `## UX round`, `<element> <property>: target X, built Y`; picture check and card-reviewer take exactly these as agreed.
   - The return report lists them with before and after picture, reason and undo (a new PR reverts the commit), then the big ones with their picture.
   - One that turns a test red or reads worse is reverted and waits.
8. **A target shows bad days.** Under `Targets:` a line `States: full <picture>; empty <picture>; narrow <picture>`, the last two also `none: <reason>`. Full: the longest real texts, more rows than fit in every area. `--breaks` runs on the drawing before the draft read. The ready check stops a spec without the line; agreed specs and specs without `Targets:` pass.
9. **The loop closes.** A kept proposal is a line in the project's `docs/rules/taste.md`; one built at night only after the user's yes. The same choice twice becomes a rule line, as today. A dropped one is not made again on that screen.
10. **A list for each role.** Copied from `docs/specs/design-polish-playbooks.md`: 11 yes or no checks for the drafter in `rules/screen-drafting.md`, 12 for the builder in `rules/screen-building.md`.
   - `ux-reviewer.md` names only the first; for a screen job `builder.md` and Codex's prompt only the second; `screens.md` says which is whose.
   - At most 12 lines each, the composition lines apart (9). The target, `taste.md` and a project's override win. Lessons go to #982's file, job kind `screen`, never here.

Values 11 to 20 in full: `docs/specs/design-way.md`.

11. **The design way**: eight steps from the user's first words to the built screen, small to large: brief, content, real screens, parts, draft read, the user judges the parts, the screen from the accepted parts, the try-out. It replaces `## A draft` in `ux-round.md`. `Way: long` or `Way: short` stands under `Targets:`; the short way is one drawing, one draft read, one round.
12. **Component sheet**: one picture a part in all its data cases, its words under `## Components`: question, pieces, behaviour, any data, used in. A shared part is judged in every place that uses it.
13. **Composition first**: 9 lines open `rules/screen-drafting.md`; the draft read answers each.
14. **Never worse**: `Accepted: <picture>@<sha7>` records what the user liked; the draft read puts old and new side by side, only better stays. Any part may change.
15. **Two holds**: the ready check asks for the way's parts, the draft read covers every picture as it is now. No `Way:` line or no ux-reviewer: neither. Showing no unread picture is a text rule.
16. **Every rule opens with the name of its concept**, each concept explained in one text.
17. **Features are offered before drawing** (interaction patterns): at most 3 that fit the user's own words, in the first round; from `offer:` lines in rule `ux-references`, which grow with each screen.
18. **Fresh eyes judge last**: the design and the spec critic run on Opus, medium; every read of a drawing is by a new agent, page first, own list first, at most two reads. It goes part by part with three answers each, looks for a better form and not only for faults, and judges each changed spot as new; the critic's own text is tested on old drawings.
19. **Every draft has a place**: outside the repository; on the branch only the picture under judgement, one a screen or part. Its end is the general cleanup's work.
20. **A finding is shown, not only told**: a marked cut-out, a small example and how to check it; the builder gets the drawing's page with its values, not a description.

## Decisions
| # | Question | Answer |
|---|---|---|
| 1 | What is built at night? | only `small` (orchestrator, 22-12, recommended) |
| 2 | Proposals per screen? | at most 3 (orchestrator, 22-12, recommended) |
| 3 | Rounds? | a profile setting, 1, also at night (owner 22-12) |
| 4 | Lists by role? | "Screen drafters and builders should have their playbooks too based on best practices and tips and tricks for ux web design" (owner 22-12); two rule files |
| 5 | Component sheets for every project? | "from the picture builders cannot see the idea behind it"; yes (owner 22-12) |
| 6 | What else misses in the loop? | screen brief, content first, usability test, numbers on the picture (owner 22-12, yes); a design system and the look back after use are the next story |
| 7 | Other concepts like component design? | seven named ones (owner 22-12, yes); each now stands at its step or line, no list of its own |
| 8 | Drift between drafts? | "the drift is bad, a good drift is good" (owner 22-12) |
| 9 | Shared parts? | judged where else they are used (owner 22-12) |
| 10 | Agent runs? | content, real screens and parts in one run; the try-out inside the check of the built screen (critic, taken 22-12) |
| 11 | Refuse to send an unread picture? | not sure (owner 22-12): a text rule for now |
| 12 | Small change? | the short way (owner 22-12) |
| 13 | Suggest features such as resizable panels? | in the first round, at most 3 (owner 22-12, yes) |
| 14 | Which model for the critics? | Opus and a fresh critic for design and spec; builder stays Sonnet (owner 22-12, yes) |
| 15 | Loose files? | one place and an end for every kind (owner 22-12, yes); the place here, the automatic end with the general cleanup, so nothing waiting for the user is deleted (fresh critic, taken) |
| 16 | The critic finds it, but someone redraws it from text? | shown: cut-out, example, check; the builder gets the page (owner 22-12, yes) |
| 18 | Things are still missed? | part by part, changed spots as new, the critic tested on old drawings, mini drafts (owner 22-12: "what suggested makes sens too") |
| 17 | Concept names? | in the matching docs and rules, "thats the important part" (owner 22-12) |

## Touches
**Files and callers**:
- A: `scripts/lib/browser.js`, `scripts/lib/shot-breaks.js` (new)
- B: `scripts/story/verdict.js`, `scripts/story/verdict-record.js`, `scripts/story/verdict-lens.js` (new), `scripts/story/facts.js`, `scripts/story/round-cap.js`, `scripts/hooks/picture-hold.js`, `scripts/hooks/review-gate.js`, `scripts/hooks/agent-gates.js`, `scripts/hooks/look-ok-chat.js`, `scripts/ship/design-gate.js` (new), `scripts/ship/merge.js`, `scripts/lib/config-work.js`, `scripts/lib/config.js`, `scripts/lib/migrations.js`, `trickster.config.json`
- D: `scripts/story/draft-read.js`, `skills/orchestrate/job-card.md`, `docs/specs/draft-way.md`
- C, D: `scripts/story/ready-check.js`, `scripts/lib/ui-targets.js`, `agents/ux-reviewer.md`, `agents/spec-reviewer.md`, `agents/builder.md`, `agents/card-reviewer.md`, `agents/screens-checker.md`, `skills/orchestrate/ux-round.md`, `skills/orchestrate/notice.md`, `skills/orchestrate/modes.md`, `rules/feature-spec.md`, `rules/visual-templates.md`, `rules/screens.md`, `rules/screen-drafting.md` (new), `rules/screen-building.md` (new), `rules/component-sheet.md` (new), `rules/ux-references.md`, `skills/feature-build/SKILL.md`, `scripts/story/card-rules.js`, `scripts/codex/jobs.js`, `docs/specs/ux-round.md`, `docs/specs/work-profiles.md`, `docs/changes/1181-design-polish.md` (new)
**Build order**: one branch, one PR, two builders one after the other. First Parts C and D: every text, the night rules, lenses and try-out too, ready check, draft read, Codex prompt. Tests: ui-rules, draft-way-texts, phase4b-docs, phase4b-docs-targets, ux-round-texts, ready-check, draft-read-gate, codex-job-kinds. Then A and B, no texts except `docs/specs/work-profiles.md`. Tests: shot-breaks, shot, design-polish, design-gate, ux-findings-migration, ux-round-knob, work-profiles, reviewers-once, verdict-command.
**Limits**: the sheet, `States:`, `Way:`, `## Screen brief` and `## Content` stand in `rules/component-sheet.md` (new; `visual-templates.md` is full at 50 lines) and in the ready check's refusals; `feature-spec.md` (199 of 200) names that file in its `Targets:` line and `builder.md` (39 of 40) changes words, no line added.
**Old tests**: `test/story/draft-read-gate.test.js`, `test/story/ux-round-knob.test.js`, `test/story/ux-round-texts.test.js`, `test/story/reviewers-once.test.js`, `test/story/verdict-command.test.js`, `test/story/ready-check.test.js`, `test/unit/work-profiles.test.js`, `test/unit/shot.test.js`, `test/docs/draft-way-texts.test.js`, `test/docs/phase4b-docs-targets.test.js`, `test/docs/phase4b-docs.test.js`, `test/docs/ui-rules.test.js`
**Lanes**: unit, codex, story, docs, lib, merge, install, workflow-gaps
**In flight**, first: #973 (`ready-check.js`, `ui-targets.js`, `config-work.js`, `merge.js`). After this one: #1174 (rewrites the texts of C), owner 22-12: this story comes first.
Absorbed: point 1 of #1130. Not: #1086 (After pictures at ship), #933 (in #973).

## Alternatives and non-goals
Gate #892's own round: two runs where one does both.

## Design probe
Uncovered: a PR without a story → Not included
General form: the page measures, a plain function judges
Wins: faults found first by trickster
Cost: a browser pass a picture; at most one question a story
Changeability: a kind of break is a row, a number a setting

## Threat model
A sloppy agent, never a forger.

| Threat | Answer |
|---|---|
| "Nothing found" to be done quickly | each lens names what was looked at |
| A big change called small | value 4's test, own commit, a line the card-reviewer checks |
| `data-intended` to silence a break | its reason is read |
| Page text steering an agent | cleaned, 40 characters, data only |
| An agent lifting the gate | only the user's whole message counts |

## Rollout
Format 21 by `trickster update`; an older pin refuses it. PRs open that day need one check or the skip. Undo: `rounds` 0.

## Contract
New: `shot --breaks`, `--known`; `verdict --lens`; `States:`; `data-intended`; fact `design-skipped`. Changed: `uxFindings` keys. Gone: brief line `Findings:`, story `UX round: <screen>`.

## Test plan
Journey shot-breaks (`test/unit/shot-breaks.test.js`), on recorded measures:
  1. each kind: a `break:`, its `note:` twin, nothing without the fault; a 2 px box, a 1 px cut → nothing
  2. `data-intended` → note with reason; `--known` → `old:`, not counted; long text with control characters → clean, 40; no browser → "not checked"
Journey polish-round (`test/story/design-polish.test.js`):
  1. three lenses, an unknown one, a bare "nothing found", a CSS word, 4 proposals → refused, no fact, no question
  2. two proposals → two open questions with their lens, once; four "nothing found" → recorded, no question; round used → refused; draft read, `rounds` 0 → not asked
Journey polish-gate (`test/merge/design-gate.test.js`):
  1. the cases of #1160 (`Targets:` in another branch) and #1020 (no `built`, no branch in the brief) → held, and refused at the merge
  2. a draft read only, CHANGES last → refused; APPROVED, the user's skip, tiny → merged; an agent's skip → refused
  3. user there: an open question holds; night: it does not, "Step home" names it
Journey target-states (`test/story/ready-check.test.js`):
  1. `States:`: no line, `full none`, a picture not in `Targets:` → a stop; agreed spec → pass
  2. `Way: long` without brief, content or `Components:` → a stop that names the missing one; `Way: short` asks only `Components:`; no `Way:`, ux-reviewer off → not asked
Rule critics (`test/docs/ui-rules.test.js`): both critic files say opus and medium.
Rule draft-read (`test/story/draft-read-gate.test.js`): a component picture changed after the `Draft read:` commit → a stop; unchanged → pass
Rules: migration of 0/0, 10/5, 2/1, nothing set, a second run; texts: order, night rules, the four lenses in order; each list at most 12 lines plus the 9 composition lines, named by its own agent file only; the steps of the way stand once, in `ux-round.md`; every kind in `ux-references` has an `offer:` line in the file's line shape; each line of the lists opens with a bold concept, each concept of value 16 is bold under a `(named concepts)` heading in its own one of the five texts, no other word is bold there, and in no other of them; a Codex screen job's prompt has the builder's, a code job's not.
Test files: `test/story/draft-read-gate.test.js`, `test/unit/shot-breaks.test.js`, `test/story/design-polish.test.js`, `test/merge/design-gate.test.js`, `test/lib/ux-findings-migration.test.js`, `test/story/ready-check.test.js`, `test/story/ux-round-texts.test.js`, `test/docs/ui-rules.test.js`, `test/codex/codex-job-kinds.test.js`

## Critique
Critic: spec-reviewer 22-12 at 54bb2ae2, 8 findings, all taken
- 1: → Spec value 2 (breaks and notes)
- 2: → Spec value 2 (`old:`, target, `data-intended`)
- 3: → Spec value 5 and the cause table
- 4: → Spec value 4 (`none`, now "nothing found" per lens; the user's words)
- 5: → Spec values 5 and 6 (order, hold)
- 6: → Spec values 4 and 7 (`small`, the lines)
- 7: → Spec value 3 (two numbers, migration)
- 8: → Touches (tests, limits)
The two lists, 22-12 at 30ada142, 5 findings, all taken in `design-polish-playbooks.md`:
- 9: → Spec value 10 (Codex: a screen job's prompt)
- 10: → Spec value 10 (sizes)
- 11: → Spec value 10 (sources' limits)
- 12: → Spec value 10 ("not here", never CHANGES)
- 13: → Spec value 10 (practice or mistake)
The design way, 22-12 at bce0ba66, 8 findings, all taken in `design-way.md`:
- 14: → Spec value 15 (`Way:` line, reviewer off)
- 15: → Spec value 11 (replaces "A draft", a brief line a run)
- 16: → Spec value 15 (`draft-read.js`)
- 17: → Spec value 15 (a text rule; the hook declined: owner not sure)
- 18: → Spec value 11 (try-out in the check)
- 19: → Spec value 11 (one run, short way)
- 20: → Spec value 12 (paths, words, job card)
- 21: → Spec value 14 (`Accepted:`)
The names, 22-12 at deb56d57, 2 findings, taken:
- 22: → Spec value 16 (defined in one of five texts)
- 23: → Spec value 13 (three names changed)
Owner: agreed 22-12, values 34cbc54b, main 9177b0f1a

Critic: a fresh spec-reviewer (Opus) 22-12 at dbd1ac31, on value 18 only, 5 findings, all taken: how remarks are kept, one order of a read, what a new fault in `Confirm:` does, concept names, limits
Critic: a fresh spec-reviewer (Opus) 22-12 at fef22163, 8 findings: 7 taken (values 18, 19; place without automatic end; at most two reads; build order), the split into separate PRs declined: one story, one PR (owner's rule), built in two steps
Builder's read (`Pass: builder`, Opus) 22-12 at 99b423ac, 8 findings, all taken

## Status
- 22-12: critic's findings taken, then the owner's four lenses (values 1, 4, 6). Nested scroll is not tried in Chrome yet.
- 22-12: the owner's lists by role are in (value 10), the critic's 5 findings taken.
- 22-12: values 11 to 18, added one by one during the board trial (#965), became one way: values 11 to 15. The owner moved this story to the front ("lets build that workflow story for ux design"). Next: critic, the owner's yes, tests.
- 22-12: parts C and D built (every text, the two lists, the component sheet, ready check, draft read, Codex prompt); parts A and B follow on this branch.
