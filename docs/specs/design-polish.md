<!-- template: spec v4 -->
# Design polish: the built screen gets the same design care as its target (story #1181)

Feature: after a build, a script finds what broke on the screen, the ux-reviewer proposes what would fit better, and one round builds it.
Goal: the user gets the best screen, also where they agreed to less because they did not know better. A confirmed target is the floor, not the ceiling.
Done when: A built screen has no cut or crooked part, and every better design was built or shown to the user with a picture.
Not included: app screens outside a browser; a second agent run; design rules of one owner in the core; a round for a screen nobody changed; a hold on the merge at night.
Screens: none changed by this story.

## Why the round of #892 did not happen
The last 8 merged stories that changed a screen's look (16-12 to 21-12):

| Story | Picture check | Known afterwards |
|---|---|---|
| #965 Board | none | four "look" stories two days later: #1015, #1017, #1018, #1020 |
| #1020 Story window, #1160 To do order | none after the build | |
| #1096 part A | 1 change, then matches | this story |
| #1110 Inbox list (night) | 3 changes, then matches | page dropped the same day (#1021) |
| #1115 Column scroll | matches | itself a repair of the Board |
| #1021 No Inbox page, #1127 Tracks list | matches | |

Counts: picture check 5 of 8, design round 0 of 8, one story at night. No spec has a `## UX round`.

| Cause | Answer |
|---|---|
| Only the picture check has a gate (`picture-hold.js`); a skipped round leaves no trace | the round moves into that run (values 1, 4) |
| It was extra: a second run, up to 10 marks, a redraw | one run, at most 3 proposals (values 1, 4) |
| Away skipped it by rule | it runs at night too (value 7) |
| The check asks "does it match?", so a weak target passes | a fifth point: a better fit (value 3) |
| "Draw it with long names" was only a text | the spec names its full picture (value 8) |

## The worked example
Target `dash-35.png` beside the built Plan panel of 22-12:

| Difference | Cause |
|---|---|
| Scrollbars with arrows in four tiles and Steps | the browser's own part: `* { scrollbar-width: thin }` makes Windows draw its own bar; the target used `::-webkit-scrollbar` |
| "9 stories without a home" and a Drift row cut in half | a state the target never showed: a tile with more rows than fit |
| Command cut, with a bar of its own | short sample (`story batch add 1012 --why`) and a spec rule: whole command on one line |
| The bar of "Install" out of line | a state never shown ("nothing left"), and each row sizes its own columns |
| Titles cut after two words | short sample beside a button |
| PR numbers for version tags | a rule of the build |
| Up to six small scroll areas; "3 of 4 done" beside "1 open" | weak in the target itself: the case for value 3 |

## Use cases
- A user wants no cut, crooked or browser-drawn part when a screen is built → Spec value 2
- A user wants to hear of a better design than the one they agreed to when it is built → Spec value 4
- A user wants to decide with a picture and a plain reason when they are there → Spec value 6
- A user wants a better screen, and a way back, when they come back in the morning → Spec value 7
- A user wants the draft to show long titles and full lists when they confirm it → Spec value 8
- A user wants the next draft to start from what they liked when they have accepted improvements → Spec value 9
- A project owner wants more, fewer or no rounds when they tune a profile → Spec value 5

## User journeys
First and daily:
- 1. a screen is built 2. the script's breaks are fixed 3. one picture with at most 3 proposals 4. the user keeps two 5. one fix round, then the reviews → test: polish-round
- 1. a target is drawn full and empty 2. the script checks it 3. the user confirms it → test: target-states
Failure and recovery:
- 1. the ux-reviewer gives a verdict without a proposal line 2. refused with the form to use → test: polish-round
- 1. no browser is installed 2. "not checked", the reviewer looks by eye → test: shot-breaks
Another person or machine: none: the round runs where the screen was built
Leaving and off:
- 1. the user sleeps 2. breaks and small improvements are built 3. a big one waits with its picture 4. the merge goes on → test: polish-texts

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Breaks a script finds | 1 |
| B | The round that cannot be skipped | 2 |
| C | Better targets, and the texts | 2 |

- A1 `--breaks` (value 2). B1 `--better` (1, 4). B2 `rounds` (5). C1 `States:` (8). C2 the texts (1, 3, 6, 7, 9).

## Spec values
1. **One run.** The picture check, which the reviewers already wait for, becomes the one look at the result: matches the target, breaks, better design. The separate `Findings:` run of #892 goes. A proposal alone is never CHANGES.
2. **Breaks are found by a script.** `trickster shot … --breaks` takes the picture and prints a line per break, then `breaks: <n>`.

   | Break | How it is seen |
   |---|---|
   | `scrollbar` | a scrolling area whose bar takes room and is the browser's own: no `::-webkit-scrollbar` size, or a standard scrollbar property is set |
   | `cut row` | the lower edge of a scrolling or clipping area crosses a line of text or a box with a border or fill, 3 px or more on both sides |
   | `cut text` | text wider than its box and clipped: without an ellipsis, or with one and no full text in `title` or `aria-label` |
   | `out of line` | of 4 or more like rows, one part starts 1 to 40 px off where the same part starts in at least 70% of them |
   | `nested scroll` | a scrolling area with overflow inside another one with overflow |

   - A line: `break: <kind> <css path> "<first 40 characters>"`. An ellipsis with its full text at hand is a `note:`.
   - The page script only measures; a plain function decides, so tests need no browser. No browser: `breaks: not checked`.
   - The builder runs it for each After picture and fixes what it lists before `built`, without a question; one left is in the hand-off as `left: <break>, <reason>`. The ux-reviewer runs it again; no good reason: CHANGES.
3. **Five points, one new and first: Fit.** "Is there a better form for this content than what was agreed?", judged beside 3 to 5 strong screens of other products (as today). Then Finish, Balance, Lead, Repetition. Drafts are read by the same five.
4. **The verdict asks for the better design.** The first ux-reviewer verdict after `built` on a screen change needs one or more
   `--better "<small|big> <part>: <better form>, because <what the user gains>"`, or `--better "none: <reason of at least 4 words>"`.
   - Missing or malformed: refused with the form, nothing recorded. At most `uxFindings.big` or `.small` proposals; more is refused.
   - `small`: the same parts in the same places (spacing, order in a row, the form of a row, colour, weight). `big`: a new layout, a section moved, added or removed, or a change in what the user does. In doubt `big`.
   - Each becomes an open question on the story: `Design: …`. One without an answer at the merge is asked for a home, as today. Over 10 open steps: verdict kept, a warning lists the rest.
5. **How many rounds is a profile setting.** `uxFindings: { big: 3, small: 3, rounds: 1 }` in all four profiles; `rounds` 0 to 3, per clone too.
   - A round: proposals, answers, one fix round, one check. After `rounds` of them `--better` is refused (`polish rounds used: 1 of 1`); a later idea is a new story.
   - `rounds` 0: picture check and breaks, no proposals. `big` and `small` both 0: all off, as today.
6. **The user is there.** One message: the built screen with numbers, the same screen improved, a plain reason per number. One question: "Keep all (Recommended)", "Drop some", or their own words.
   - The answers close the steps (`kept`, `dropped: <reason>`) and stand in the spec's `## UX round`. The yes makes the drawing the new target, as today.
   - One fix brief holds the breaks and the kept numbers. No proposal: no question.
7. **The user is away (night or Away).** The round runs and is built; nothing holds the merge.
   - Breaks and `small` proposals go into the one fix brief: a commit each, `Polish: <part> (#<id>)`, the step answered `built <sha>`, a line `built unattended <sha>` under `## UX round`.
   - The confirmed target and its SHA stay. The next picture check takes those lines as agreed differences.
   - A `big` proposal is drawn, never built; its question stays open for the user.
   - The return report lists each one built (before and after picture, reason, how to undo it: a new PR reverts its commit), then each big one with its picture.
   - One that turns a test red or reads worse in the check is reverted; its proposal waits.
8. **A target shows bad days.** A screen spec has a line under `Targets:`: `States: full <picture>; empty <picture>; narrow <picture>`, each a picture of `Targets:` or `none: <reason>`; `full` always has a picture.
   - Full: the longest real texts, and more rows than fit in every area. `--breaks` runs on the drawing before the draft read.
   - The ready check stops a spec not agreed yet without the line. Agreed specs, and specs without `Targets:`, pass.
9. **The loop closes.** A kept proposal is a line in the project's `docs/rules/taste.md` (`instead of` = the agreed form). One built at night gets its line only after the user's yes: silence is no taste.
   - The same choice a second time becomes a rule line in the project's look rules, as today. Every draft reads both first. A dropped proposal is not made again on that screen.

## Decisions
| # | Question | Recommendation |
|---|---|---|
| 1 | What may be built at night? | `small` as in value 4: same parts, same places. Everything else waits with a picture. |
| 2 | Proposals per screen: 3 in place of 10 and 5? | Yes: the script now finds the small faults, and three get a careful answer. |

Settled by the owner 22-12: value 5 (default 1) and value 7.

## Touches
**Files and callers**:
- A: `scripts/lib/browser.js` (callers `bin/trickster.js`, `scripts/lanes/shoot.js`), `scripts/lib/shot-breaks.js` (new)
- B: `scripts/story/verdict.js`, `scripts/story/verdict-record.js`, `scripts/story/verdict-better.js` (new), `scripts/hooks/picture-hold.js`, `scripts/lib/config-work.js`
- C: `scripts/story/ready-check.js`, `scripts/lib/ui-targets.js`, `agents/ux-reviewer.md`, `agents/builder.md`, `agents/screens-checker.md`, `skills/orchestrate/ux-round.md`, `skills/orchestrate/notice.md`, `skills/orchestrate/modes.md`, `rules/feature-spec.md`, `rules/visual-templates.md`, `rules/taste.md`, `docs/specs/ux-round.md` (points here), `docs/specs/work-profiles.md`, `docs/changes/1181-design-polish.md` (new)
**Old tests**: `test/story/ux-round-knob.test.js`, `test/story/ux-round-texts.test.js`, `test/docs/draft-way-texts.test.js`, `test/story/ready-check.test.js`, `test/story/verdict-command.test.js`, `test/unit/shot.test.js`
**Lanes**: unit, story, docs, lib, workflow-gaps
**In flight**, all land first:

| Order | Story | Shared files |
|---|---|---|
| 1 | #895 job cards | `ready-check.js`, `builder.md`, `notice.md`, `feature-spec.md` |
| 2 | #934 night stays normal | `notice.md`, `modes.md`, `feature-spec.md` |
| 3 | #1174 structured files | every text of part C: write them in its form |
| 4 | #973 short route | `ready-check.js`, `ui-targets.js`, `config-work.js`; a `Words:` spec has no `Targets:`, so no `States:` |

Absorbed: point 1 of #1130 (full and empty states). Not absorbed: #1086 (After pictures at ship, any order), #933 (inside #973).
**Reuse:** `runSteps`' browser session, `verdict-lows.js`, question steps, `isScreenChange`, `profileOf`.

## Alternatives and non-goals
| Option | Why not |
|---|---|
| Keep #892's round and gate it | two agent runs per screen; the one that runs can do both |

## Design probe
Uncovered: app screens outside a browser: the reviewer looks → Not included
General form: the page measures, a plain function judges; a new kind of break is one row, for drafts and builds alike
Wins: faults found before the user sees them
Cost: one more browser pass a picture; at most one question a screen story
Changeability: rounds and proposals are profile numbers; the five points stand in one file

## Threat model
A sloppy agent, never a forger.

| Threat | Answer |
|---|---|
| `none` to be done quickly | needs a reason, kept in the fact and shown in the report |
| A big change called small at night | in doubt `big`; own commit, pictures in the report, undo |
| Page text steering an agent | control characters out, 40 characters, printed as data |
| A target bent to match the build | only the user confirms a new one |
| Endless polishing | the round count is read from the facts, not from the agent |

## Rollout
No migration: `rounds` is optional and a project's own `big` and `small` stay. An older pin refuses a config that names `rounds`. Undo: `rounds` 0, or the previous version.

## Contract
| Item | Change |
|---|---|
| `trickster shot --breaks` | new flag; lines `break:`, `note:`, `breaks: <n>` or `breaks: not checked` |
| `trickster verdict --better` | new; needed once per round, ux-reviewer only |
| `uxFindings` | `rounds` new; defaults of `big` and `small` become 3 |
| `States:` line of a spec | new |
| Brief line `Findings:`, story `UX round: <screen>` | go; `Keep:` stays |

## Test plan
Journey shot-breaks (`test/unit/shot-breaks.test.js`):
  1. recorded measures of each kind → its line; without the fault → none
  2. an ellipsis with a full title → a note; a bar in the page's own style → nothing; a 1 px cut → nothing
  3. text with control characters and 200 letters → clean, 40 characters
  4. no browser → `breaks: not checked`
Journey polish-round (`test/story/design-polish.test.js`):
  1. first verdict after `built`: without `--better`, malformed, or 4 proposals → refused, no fact, no step
  2. two proposals → fact and two open questions; `none: <reason>` → fact, no question; APPROVED and CHANGES alike
  3. round used → a second `--better` refused, a verdict without it accepted; `rounds` 2 → asked again
  4. not asked: a draft read, a card-reviewer, no screen change, `rounds` 0, `ui.uxReviewer` off
  5. the same command twice → one set of questions; merged with one open → "Step home" names it
Journey target-states (`test/story/ready-check.test.js`):
  1. no `States:`, `full none`, a picture not in `Targets:` → a stop each; a complete line, an agreed spec, no `Targets:` → pass
Journey polish-texts (`test/story/ux-round-texts.test.js`):
  1. five points, Fit first; one run; the night's rules: small built, big waits, target SHA kept, the report's list with undo
Rules: `rounds` 0 and 3 pass, 4 and "one" are refused by name; defaults of all four profiles; a clone's own value wins.
Real run: `--breaks` on the built Plan panel with long data lists its scrollbars.
Test files: `test/unit/shot-breaks.test.js`, `test/story/design-polish.test.js`, `test/story/ready-check.test.js`, `test/story/ux-round-texts.test.js`, `test/story/ux-round-knob.test.js`

## Critique

## Status
- 22-12: drafted. A trial in Chrome read scrollbars, cut text, row edges and a 1 px cut row; nested scroll is not tried.
- Next: critic, then the Q&A on decisions 1 and 2.
