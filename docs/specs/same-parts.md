<!-- template: spec v4 -->
# Screens from the same parts, rough looks first, looked at again after use (#1187)

Feature: a new screen starts from research and three rough looks, then rough sections made of the parts that exist; the builder puts them together; after a week of use the user is asked once what is wrong.
Targets: none (this story changes no screen; only how screens are made).
Threat model: a sloppy agent, never a hostile one. Bug classes: real data in the repository, a part drawn twice under two names, a question that comes back, a rough look taken for the accepted one, a fault between two sections.
Goal: today a screen looks good in the drawing, and weeks after the build it is drawn again.
Who: the user, for each new or replaced page; whoever draws, builds or reviews a screen. Notifications: value 7. Settings: none.
Grouped in: none. The closed story on screens that stay good (#1130) is taken over.
Not included: projects without screens (no `ui.files`): nothing of this runs there; scores by judges.

## What exists and stays

The table is in `docs/specs/same-parts-data.md`.

## Use cases
- Draws a new page and finds the row, the panel and the chip that exist → Spec value 1
- Needs a part a bit different → Spec value 2
- Wants to choose between ideas before one is worked out → Spec value 3
- Says "make it better", or "redesign it" → Spec value 3
- Starts a new project, or is away when the looks are ready → Spec value 3
- Wants each look to come from a product that works → Spec value 4
- Builds a page from rough sections → Spec value 5
- Wants to try it with real rows → Spec value 6
- Is asked after a week what is wrong with it → Spec value 7
- Says "I never look at the right side" → Spec value 8

## User journeys
First and daily:
- 1. "A page for invoices" 2. three rough looks, each with its product and pattern 3. "the second, with the sum row of the first" 4. its sections come: "8 parts: 6 same, 1 variant, 1 new (a sum row: no part shows a total)" 5. "3 is off", drawn again 6. the builder puts the page together. → test: same-parts
- 1. A week after the page is in use one line asks about it 2. "I never use the filter bar" 3. a taste line and an idea stand there. → test: look-back
Failure and recovery:
- 1. A section has a second list row under a new name 2. the draft read names the row that exists 3. it is used, or becomes a variant with its reason. → test: same-parts
- 1. Two built sections stand too close 2. the read of the built screen names the gap 3. the builder fixes it before the user looks. → test: same-parts
Another person or machine:
- 1. A teammate draws the next page 2. the same list. → test: same-parts
Leaving and off:
- 1. No answer to the look back 2. never asked again. → test: look-back

## Spec values
1. **One file for look and parts** (**design system**), in every project with screens. New core rule `screen-look`: the form, with an example. The project's own file overrides it; `trickster rule rule:screen-look` prints the right one.

   | Section | Holds |
   |---|---|
   | Look | where colours, type sizes, spacing steps and corners stand (the style or token file), each by its name; light, dark or both |
   | Parts | one row a part: name, use for, code |
   | Patterns | what belongs together, in a few lines |

   - A component library: one line with its address; a row only for what differs.
   - No column for places, variants or pictures: they grow old; `trickster map uses <code>` gives the places.
   - The PR that builds a new part adds its row, a renamed or deleted one changes it; the card-reviewer checks.
   - Here the file is `docs/rules/dashboard-look.md`, as it is: the config gets the one override line.
2. **A screen starts from the list.** Each entry of `Components:` begins with one of three words:

   | Word | Means | Needs |
   |---|---|---|
   | `same` | used as it is | the name in the list; its picture when one exists |
   | `variant` | the same part, one thing different | what and why; a sheet |
   | `new` | no part does this job | the nearest part and why it does not fit; a sheet |

   - The ready check asks only that the word is there. Whether "new" is true the **draft read** sees: it compares each `new` part with the list by its job and looks, not its name.
   - The message that shows the sections counts them: "8 parts: 6 same, 1 variant, 1 new (why)".
3. **Rough looks first** (**diverge, then converge**). A rough look is one picture of the screen's most important part, with real content, no states, no polish.

   | Asked | First | Then |
   |---|---|---|
   | a new project, page or section | 3 rough looks side by side, different in idea, not in colour | the user picks one or mixes; only its sections are drafted (value 5) |
   | a new part inside an existing page | a part that exists | none fits: 1 draft that names the nearest part and why it does not fit |
   | "redesign it" | 3 rough looks | as a new page |
   | "make it better" | none | 1 draft of the sections that change |
   | unclear | one question with an example: "Better: calmer rows, all stays in place. Redesign: three new ideas for the page." | as answered |

   - A new project: the picked look also gives its style file, written with the first build. One exists: the looks use it.
   - One run makes all three, as working files, without a draft read; the message says so. The pick is a line in `## Screen brief`; the draft read asks for it, no script does.
   - Night or Away: the three looks are made, the pick waits in the return report, no section is drafted.
4. **Research before looks** (**design patterns**). The order: problems, research, looks.
   - No section in `ux-references`, or its newest line is older than `referenceMaxAgeDays`: research first (skill `ux-research`, 3 to 5 products).
   - Three looks: 3 patterns from 3 products, each look names both: "2: Linear, grouped list". One draft: at least 2 patterns, as today.
5. **Sections, never a full page** (**wireframe**), for every kind of screen.
   - The runs, in order: `Problems:` → the user's round → `Research:` (content and real products) → `Looks:` (three, or none by the table in value 3) → the pick → `Sections:` (one sheet a section, `docs/specs/pictures/<spec>-<n>.png`; a `variant` or `new` part also gets its part sheet) → one critique by another agent → one `Improve:`, self-checked against its list → the user's yes to the sections → `## Layout note` → the yes to the spec. `Parts:` and `Screen:` go.
   - "Draw it at once" skips the looks, never the sections: one draft of each section.
   - The draft read judges each section alone, then the sheets side by side for one look and facts shown twice. It puts no page together.
   - A sheet may be rough: what stands where, how it behaves, its data cases.
   - The **layout note**, `## Layout note` in the spec, tells the builder what no sheet shows:

     | Row | Example |
     |---|---|
     | Order of the sections | header, sum row, list; the panel at the right |
     | Width and height | list takes the rest, panel 360 px |
     | Scrolls inside | the list; the page does not |
     | Folds when narrow | under 900 px the panel goes below |
     | Space between | step 4 of the spacing steps |

   - `Targets:` names the section sheets, confirmed by the user as today; `States:` names the sheets with those cases, `narrow none: layout note` is allowed. That is enough for "ready". `Way: long` without the note is named by the ready check.
   - The builder puts the page together from the real shared parts. Builder and reviewers measure so: the sheet decides which pieces there are, their order, words, behaviour and data cases. The note decides place, width, height and space between. The list and the style file decide colour, type, spacing and corners. A colour or size in a rough sheet is never measured, unless a line under the sheet names it. A whole-page target keeps today's measuring.
   - The read of the built screen has three steps: each section with its sheet; the page with the note; then **what lies between**: gaps, edges in one line, heights side by side, two scrollbars, a fact shown twice, what the eye meets first. Nobody saw the page before, so a fault here is CHANGES. An improvement is drawn for its section only.
   - A whole-page target accepted earlier stays valid; `## Layout note` may then say `the accepted page`. The board (#965) has no `Way:` line and is asked for nothing.
   - Compare its cost with the board's drawing run (about 750,000 tokens, twelve drawings of the whole board).
6. **The trial** (**usability test** with real data) is an offer after the layout note, before the yes to the spec: "try it first / build it". It is the only page put together before the build, only when the user asks, and never a target.
   - "Try it first": one file, `.trickster/handoffs/<id>-drafts/trial-<screen>.html`: the accepted sections in the note's order, with real rows. No server, no outside address.
   - It opens, closes and scrolls; filter, sort or search only when asked. At the top: "Trial, data of 23-12 14:00". Never a secret or token.
   - Deleted at the yes to the spec, or with the story's folder. No clock, setting or gate; at night "not tried" is noted.
7. **The look back**: one line at the first session with the user, 7 days after the page is in use:
   "Ask the user: In use for a week: invoices page. What annoys you, what do you never look at, what is missing?"
   - The days count from the `merged` fact. Where `branches.live` differs from the base, it must also hold the merge on the day of asking.
   - Printing the line writes the fact `look-back` on each named story, under the coordinator lock `orchestrate` already takes. Only the clone that holds the `merged` fact asks.
   - Only `Way: long`. All due pages in one line, asked once; silence ends it.
   - Never at night or in Away, nor for a page replaced, dropped or in use for over 35 days.
8. **What an answer does.** The words are kept as said, on the story.

   | The answer | Becomes |
   |---|---|
   | a taste ("too much colour") | a dated line in `taste.md` |
   | never looked at | an idea "take <part> off <screen>" |
   | missing or annoying | an idea, or a fix story when it hurts now |
   | a fault a read let through | the critic's log entry of today (`retro log --signal correction`) |

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The ready check: the word, the layout note, `States:` with several sheets; the trial goes at the yes | 4 |
| B | The look back line; its fact | 2 |
| C | Rule `screen-look`, config line, texts; the two night finds (data file) | 4 |
| D | Faults are found before the critic: `docs/specs/early-findings.md` | 3 |

One PR.

## Touches
**Files and callers**:
- A: `scripts/story/ready-check.js`; `scripts/story/spec-agree.js` (deletes the trial). `ui-targets.js`: not changed
- B: new `scripts/story/look-back.js` (all logic, behind `lines(store, { list, facts, cwd, env })`); `scripts/story/facts.js` (the kind); `scripts/story/orchestrate.js` (one call, no other change there)
- C: `trickster.config.json` (one override line, merged by the user after the update); `scripts/hooks/guided-collab.js`, `scripts/hooks/welcome.js` ("one drawing for screens"); `scripts/hooks/references-write.js`, `scripts/story/draft-read.js`

**Texts**, new: `rules/screen-look.md`, `docs/changes/1187-same-parts.md`. Changed: the Texts table in `docs/specs/same-parts-data.md`, with the old tests; most in `skills/orchestrate/ux-*.md`
**Lanes**: story, docs, install, unit
**Build items**: 13
**Route**: risky (the config line, two hook texts)
**In flight**: the new board (#965, `dashboard-look.md`) goes first; #1174 changes the same skill files

**Reuse**: the form of `docs/rules/dashboard-look.md`; rule overrides; `Targets:`; `trickster map uses`; `unattendedSince()` of `round-cap.js`; the hand-off folder's clean-up. New: only `look-back.js`.

## Alternatives and non-goals
| Rejected | Why |
|---|---|
| The pick drawn as a full page | paid twice: the builder puts it together anyway |
| A gate for the three looks | the pick line shows it; the draft read asks |
| The ready check compares names | the same part under a new name passes it |

## Design probe
Uncovered: a phone app without a browser drawing → follow-up of "screenshots of non-web screens" (#963).
General form: rough ideas, one pick, small pieces, one read of the whole.
Wins: a wrong idea costs a rough look.
Cost: one run for the looks; a fault between sections shows only after the build.
Changeability: a new request is one row in value 3.

## Rollout
- The three looks are tried by hand on the workflow picture (#1188) in the night of 23-12; what it teaches goes into value 3.
- One PR, and the config line after the update. The override line is merged by the user after the version with `rules/screen-look.md` is installed (`trickster update`). Before that, session start would say the override is refused.
- Before the merge: the old and new draft-read text each read 3 logged drawings (team playbook); the one that finds more is kept.
- No state or config format change. A spec agreed before passes as it is; one not agreed yet is asked for the words and the note.
- No look file: the first screen story makes it; nothing is refused.
- Undo: the older version.

## Contract
| Item | Change |
|---|---|
| `Components:` entry | `same <name> [<picture>@<sha7>]`, `variant <name> <picture>@<sha7> (<what, why>)` or `new <name> <picture>@<sha7> (nearest <part>: <why not>)`; entries separated by `;`, no `;` inside the brackets; `none: <reason>` as today |
| `States:` | `full` and `empty` take one or more sheets, separated by commas, each one of `Targets:` |
| `## Layout note` | new, asked with `Way: long` |
| rule `screen-look` | new, can be overridden |
| fact `look-back` | new |
| `trickster story orchestrate` | one more line, at most once a page |

## Test plan
Journey same-parts (`test/story/same-parts.test.js`):
  1. An entry without a word → named; with each word, `none:`, a `same` without a picture → ready; the draft read's gate still finds the pictures behind the words
  2. Two section sheets in `Targets:` and a note → ready; no note, an empty one → named; `Way: short`, or no `Way:` line → not asked; `the accepted page` with a whole picture → ready; `full` with two sheets → ready; one that is not in `Targets:` → named
  3. A spec agreed before → passes
  4. A trial file, then the yes, by day or at night → gone; other files and another story's trial stay
  5. An override of `screen-look` → its text is printed; none → the core form
Journey look-back (`test/story/look-back.test.js`):
  1. Two pages in use for seven days → one line with both, once, a `look-back` fact on each; also when it runs twice at the same moment
  2. Night, Away → none; the next session with the user → asked
  3. `branches.live` does not hold the merge → not yet; held → asked; a clone without the `merged` fact → none
  4. `Way: short`, a dropped story, six days, 36 days → none
Texts (`test/docs/same-parts-texts.test.js`): the rows are in `docs/specs/same-parts-data.md`
Test files: `test/story/same-parts.test.js`, `test/story/look-back.test.js`, `test/docs/same-parts-texts.test.js`

## Status
- 23-12: answered 23-12, ready to agree. Changed by the answers: value 3 (rough looks first; the base look of a project is part of it), value 4 (research before looks) and value 5 (sections and a layout note, no full page) are new; the trial, the look back and the answers are now values 6 to 8. Built after the story model and the new board.
- 23-12: tests first: the commit "Tests first: same parts and early findings (failing)".
- 23-12: parts A to D built. The trial of the old and new draft-read text on 3 logged drawings: a tie (12 and 6 findings each), the new text stays. Open: the config override line, in its own PR after the update.

## Critique
Critic: spec-reviewer 2026-12-23 at 671db788, 8 findings, all taken
- 1: the run order in one list; `Parts:` and `Screen:` go; "draw it at once" skips the looks only → value 5, Texts.
- 2: `States:` takes several sheets; the form of a `Components:` entry → Contract, part A, test 2.
- 3: no full page before the build; the trial is offered after the note → values 5 and 6, Texts.
- 4: what the sheet, the note and the list each decide; a rough sheet's colours and sizes are not measured → value 5, Texts.
- 5: when research comes first; 3 patterns for looks, 2 for one draft → value 4, Texts.
- 6: the days, the live branch, the fact, the lock, the one clone; #1101 is merged → value 7, Touches B, Contract, In flight.
- 7: the text test names its phrases and orders; three texts added → Test plan, Texts.
- 8: the config line comes after the update; the draft-read text is tried on 3 logged drawings → Rollout, Parts.

Decided for the user, unattended: "draw it at once" skips the looks, never the sections (value 5).
Not in the user's decisions, so changed: "none fits: 3 small sketches" for a new part is now one draft that names the nearest part and why it does not fit (value 3).

First read, with the old value numbers (4 the trial, 5 the look back): spec-reviewer at de39f45ee60c63fb7b824e8e9d83943b7697b611, 7 findings
- 1 taken: the list and the look exist here; that form becomes general, one file → value 1, Reuse.
- 2 taken: the trial is an offer, no clock, setting or gate → value 4.
- 3 taken: a row holds name, use for, code; places are asked when needed → value 1.
- 4 taken: the draft read finds a part drawn twice, not the ready check → value 2, journeys.
- 5 taken: one line a week after use, asked once → value 5.
- 6 taken: the trial opens, closes and scrolls first; deleted at the yes; cost corrected → value 4, Design probe.
- 7 taken: the message counts same, variant and new → value 2.
Critic: spec-reviewer 2026-12-23 at 18842859, 6 findings, all taken
- 1: a correction the user asked for passes the gate without a new read → data file, Texts and part C lines.
- 2: old tests that hold the removed runs and phrases are rewritten → tests.
- 3: which `Draft read:` line wins; `at` holds a picture; the refusal names the form → data file, part C lines.
- 4: the screen story rule is smaller: text only → data file, Texts.
- 5: two promised text checks cut; old phrases searched by hand → data file, Test plan.
- 6: how `data-part` splits into part and state; one real run → `early-findings.md` value 3.
Owner: recommended answers, unattended 23-12, values 54e93a3f, main 571073bcd
