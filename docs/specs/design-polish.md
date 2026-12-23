<!-- template: spec v4 -->
Replaced in part by `docs/specs/same-parts.md` (rough looks, then sections).
# Design polish: the built screen gets the same design care as its target (story #1181)

Goal: the user gets the best screen, also where they agreed to less because they did not know better. A confirmed target is the floor, not the ceiling.
Done when: A built screen has no cut or crooked part, and every better design was built or shown to the user with a picture.
Not included: app screens outside a browser; a second agent run; one owner's taste in the core; a merge held for an answer at night.
Screens: none changed here. Route: risky (a hook and the merge gate).
Why the round of #892 did not happen, and the decisions: `docs/specs/design-check.md` (1 to 3), `docs/specs/design-way.md` (4 to 18).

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
Values 1 to 7 in full: `docs/specs/design-check.md`.

1. **One run, four lenses.** The picture check is the one look at the result, through the lenses Task, Look, Real content and Better fit, in this order.
2. **`trickster shot … --breaks`** prints a line per find on the page: `break:`, `note:` or, with `--known`, `old:`.
3. **Settings.** `uxFindings: { proposals: 3, rounds: 1 }` in all four profiles; migration, format 21.
4. **The verdict speaks on every lens**: `--lens "<lens>: <text>"` with a proposal, a `fix` or `nothing found`.
5. **Nobody passes unchecked.** The reviewers' start and `trickster merge` wait for the result verdict; only the user's own message lifts it.
6. **The order**: verdict, answers, one fix brief, `built`, the check, the reviewers.
7. **Night or Away: no step 2.** Breaks and `small` proposals are built, `big` ones are drawn and wait.

Values 8 to 10 in full:

8. **A target shows bad days.** Under `Targets:` a line `States: full <picture>; empty <picture>; narrow <picture>`, the last two also `none: <reason>`. Full: the longest real texts, more rows than fit in every area. `--breaks` runs on the drawing before the draft read. The ready check stops a spec without the line; agreed specs and specs without `Targets:` pass.
9. **The loop closes.** A kept proposal is a line in the project's `docs/rules/taste.md`; one built at night only after the user's yes. The same choice twice becomes a rule line, as today. A dropped one is not made again on that screen.
10. **A list for each role.** Copied from `docs/specs/design-polish-playbooks.md`: 11 yes or no checks for the drafter in `rules/screen-drafting.md`, 12 for the builder in `rules/screen-building.md`.
   - `ux-reviewer.md` names only the first; for a screen job `builder.md` and Codex's prompt only the second; `screens.md` says which is whose.
   - At most 12 lines each, the composition lines apart (9). The target, `taste.md` and a project's override win. Lessons go to #982's file, job kind `screen`, never here.

Values 11 to 17 in full: `docs/specs/design-way.md`; 18 to 20: `docs/specs/design-critic.md`.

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

## Touches
**Files and callers**:
- A: `scripts/lib/browser.js`, `scripts/lib/shot-breaks.js` (new)
- B: `scripts/story/verdict.js`, `scripts/story/verdict-record.js`, `scripts/story/verdict-lens.js` (new), `scripts/story/facts.js`, `scripts/story/round-cap.js`, `scripts/hooks/picture-hold.js`, `scripts/hooks/review-gate.js`, `scripts/hooks/agent-gates.js`, `scripts/hooks/look-ok-chat.js`, `scripts/ship/design-gate.js` (new), `scripts/ship/merge.js`, `scripts/lib/config-work.js`, `scripts/lib/config.js`, `scripts/lib/migrations.js`, `trickster.config.json`
- D: `scripts/story/draft-read.js`, `skills/orchestrate/job-card.md`, `docs/specs/draft-way.md`
- C, D: `scripts/story/ready-check.js`, `scripts/lib/ui-targets.js`, `agents/ux-reviewer.md`, `agents/spec-reviewer.md`, `agents/builder.md`, `agents/card-reviewer.md`, `agents/screens-checker.md`, `skills/orchestrate/ux-round.md`, `skills/orchestrate/ux-draw.md` (new), `skills/orchestrate/ux-read.md` (new), `skills/orchestrate/ux-built.md` (new), `skills/orchestrate/list.md`, `skills/orchestrate/notice.md`, `skills/orchestrate/modes.md`, `rules/feature-spec.md`, `rules/visual-templates.md`, `rules/screens.md`, `rules/screen-drafting.md` (new), `rules/screen-building.md` (new), `rules/component-sheet.md` (new), `rules/ux-references.md`, `skills/feature-build/SKILL.md`, `scripts/story/card-rules.js`, `scripts/codex/jobs.js`, `docs/specs/ux-round.md`, `docs/specs/work-profiles.md`, `docs/changes/1181-design-polish.md` (new)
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
Rules: migration of 0/0, 10/5, 2/1, nothing set, a second run; texts: order, night rules, the four lenses in order; each list at most 12 lines plus the 9 composition lines, named by its own agent file only; the steps of the way stand once, in `ux-draw.md`; every kind in `ux-references` has an `offer:` line in the file's line shape; each line of the lists opens with a bold concept, each concept of value 16 is bold under a `(named concepts)` heading in its own one of the texts, no other word is bold there, and in no other of them; a Codex screen job's prompt has the builder's, a code job's not.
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
Owner: recommended answers, unattended 23-12, values 072c4967, main ae6445f01

Critic: a fresh spec-reviewer (Opus) 22-12 at dbd1ac31, on value 18 only, 5 findings, all taken: how remarks are kept, one order of a read, what a new fault in `Confirm:` does, concept names, limits
Critic: a fresh spec-reviewer (Opus) 22-12 at fef22163, 8 findings: 7 taken (values 18, 19; place without automatic end; at most two reads; build order), the split into separate PRs declined: one story, one PR (owner's rule), built in two steps
Builder's read (`Pass: builder`, Opus) 22-12 at 99b423ac, 8 findings, all taken

## Status
- 22-12: critic's findings taken, then the owner's four lenses (values 1, 4, 6). Nested scroll is not tried in Chrome yet.
- 22-12: the owner's lists by role are in (value 10), the critic's 5 findings taken.
- 22-12: values 11 to 18, added one by one during the board trial (#965), became one way: values 11 to 15. The owner moved this story to the front ("lets build that workflow story for ux design"). Next: critic, the owner's yes, tests.
- 22-12: parts C and D built (every text, the two lists, the component sheet, ready check, draft read, Codex prompt); parts A and B follow on this branch.
