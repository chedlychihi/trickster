<!-- template: spec v4 -->
# Screens from the same parts, tried before the build, looked at again after use (#1187)

Feature: every new screen starts from the parts that already exist and says so; the user may try a new page with real data before it is built; a week after it is in use they are asked once what is wrong with it.
Targets: none (this story changes no screen; it changes how screens are made).
Threat model: a sloppy agent, never a hostile one. Bug classes: real data in the repository, a part drawn twice under two names, a question that comes back, a trial taken for the built page.
Goal: a screen looks good in the drawing, is built, and weeks later its faults show and it is drawn again.
Who: the user, for each new or replaced page; whoever draws, builds or reviews a screen. Notifications: value 5. Settings: none.
Grouped in: none. The closed story on screens that stay good (#1130) is taken over.
Not included: projects without screens (no `ui.files`): nothing of this runs there; more research before a drawing; scores by judges (tried on 23-12 and dropped: they found plain faults, not the user's taste).

## What exists and stays

| Wish | Exists as | Gap this story closes |
|---|---|---|
| One list of parts | here only: `docs/rules/dashboard-look.md`, "Components and patterns", over 20 parts with use and code; "a new element is added here in the same PR" | no other project has the form |
| The base look | the same file, "Panel style", and the project's token file | the same |
| Parts drawn alone, in all data cases | rule `component-sheet`, `Components:` | the entry does not say whether the part is new |
| Where a part is used | `trickster map uses <file>` | none |
| Two parts for one job are noticed | the draft read, part by part | it does not compare with the list |
| "When does it let you down? What may go?" | the screen brief, at a redraw | nobody asks after real use |
| The user's taste | `docs/rules/taste.md`, read before each drawing | none |

## Use cases
- Draws a new page and finds the row, the panel and the chip that exist → Spec value 1
- Has a component library and wants it used → Spec value 1
- Needs a part a bit different → Spec value 2
- Wants to see how much of a drawing is new → Spec value 2
- Wants to try the page with real rows before it is built → Spec value 4
- Has no time to try it → Spec value 4
- Is asked after a week what is wrong with it → Spec value 5
- Says "I never look at the right side" and sees it change something → Spec value 6
- Starts the first screen of a new project → Spec value 3
- Has a project without screens → Not included

## User journeys
First and daily:
- 1. "A page for invoices" 2. the drawing comes with "8 parts: 6 same, 1 variant, 1 new (a sum row: no part shows a total)" 3. "try it first" 4. the user opens it with their real invoices: "the sum is missing" 5. it is drawn in, then built. → test: same-parts
- 1. A week after the page is in use one line asks about it 2. "I never use the filter bar" 3. a taste line and an idea stand there. → test: look-back
Failure and recovery:
- 1. The drawing has a second list row under a new name 2. the draft read names the row that exists 3. it is used, or becomes a variant with its reason. → test: same-parts
- 1. The real data cannot be read 2. the trial is not offered. → test: same-parts
Another person or machine:
- 1. A teammate draws the next page 2. the same list, from the repository. → test: same-parts
Leaving and off:
- 1. The user does not answer the look back 2. it is never asked again. → test: look-back

## Spec values
1. **One file for look and parts** (**design system**), in every project with screens. New core rule `screen-look`: the form, with an example. The project's own file is an override of it, as for every other rule, so `trickster rule rule:screen-look` prints the right one everywhere.

   | Section | Holds |
   |---|---|
   | Look | where the colours, type sizes, spacing steps and corners stand (the style or token file), each used by its name; light, dark or both |
   | Parts | one row a part: name, use for, code |
   | Patterns | what belongs together, in a few lines |

   - A component library instead: the file says so in one line, with its address; a row only for what differs.
   - No column for places, variants or pictures: they grow old. Places come from `trickster map uses <code>` at drawing time.
   - The PR that builds a new part adds its row, a renamed or deleted one changes it. The card-reviewer checks the row in the same PR.
   - Here the file is `docs/rules/dashboard-look.md`, as it is: the config gets the one override line.
2. **A screen starts from the list.** Each entry of `Components:` begins with one of three words:

   | Word | Means | Needs |
   |---|---|---|
   | `same` | used as it is | the name in the list; its picture when one exists |
   | `variant` | the same part, one thing different | what and why; a sheet |
   | `new` | no part does this job | the nearest part and why it does not fit; a sheet |

   - The ready check asks only that the word is there (`Way: long` and `Way: short`). It cannot see whether "new" is true.
   - The **draft read** can: it compares each `new` part with the list, by its job and its looks, not its name. A part that exists already is a finding.
   - The message that shows the drawing counts them: "8 parts: 6 same, 1 variant, 1 new (why)".
3. **The base look of a project without one** (**design tokens**):
   - It has a style file: the first screen story writes the Look section from it.
   - It has none: question 1. The picked values become the project's style file with the first build.
4. **The trial** (**usability test** with real data) is an offer, shown with the drawing of a new or replaced page: "try it first / build it".
   - "Try it first": one file beside the other working files of the story (`.trickster/handoffs/<id>-drafts/trial-<screen>.html`), the accepted drawing with real rows. It opens from the disk: no server, no outside address.
   - It can open, close and scroll. Filter, sort or search only when the user asks for it.
   - At the top: "Trial, data of 23-12 14:00". The drawer names the fields it took; secrets, passwords and tokens are never among them.
   - What the user says is a round like every other. Deleted at the yes to the spec, and with the story's folder when the story ends without one.
   - No clock, no setting, no gate. Night or Away: "not tried" is noted on the story and the work goes on as the night's rules say.
5. **The look back**: one line at the first session with the user, 7 days after the page is in use:
   "In use for a week: invoices page, customer page. What annoys you, what do you never look at, what is missing?"
   - In use: merged; in a project whose releases go to another branch (`branches.live`), when that branch holds the merge.
   - Only `Way: long`. All due pages in the one line. Asked once: the stories note it, silence ends it.
   - Never at night or in Away. A page replaced or dropped meanwhile, or in use for over 35 days, is not asked about. So an update does not ask about the whole past.
6. **What an answer does.** The words are kept as said, on the story.

   | The answer | Becomes |
   |---|---|
   | a taste ("too much colour") | a dated line in `taste.md` |
   | never looked at | an idea "take <part> off <screen>" |
   | missing or annoying | an idea, or a fix story when it hurts now |
   | a fault the draft read let through | the critic's log entry of today (`retro log --signal correction`) |
   | "all good", or nothing | nothing |

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The word in `Components:`; the trial goes at the yes | 1 |
| B | The look back line | 1 |
| C | Rule `screen-look`, the drawing and reading texts, the config line | 1 |

One PR. The parts are its checklist.

## Touches
**Files and callers**:
- A: `scripts/story/ready-check.js`; `scripts/story/spec-agree.js` (deletes the trial); `scripts/story/draft-read.js` is read, not changed: it finds the pictures behind the words
- B: new `scripts/story/look-back.js`; `scripts/story/orchestrate.js` (one line at the session start)
- C: `trickster.config.json` (one override line; a config change, so the user merges it)

**Texts**: new `rules/screen-look.md`; `rules/component-sheet.md`, `rules/screens.md`, `skills/orchestrate/ux-draw.md`, `skills/orchestrate/ux-read.md`, `skills/orchestrate/ux-round.md`, `agents/card-reviewer.md`, `docs/rules/dashboard-look.md` (its first lines); new `docs/changes/1187-same-parts.md`
**Old tests**: `test/story/ready-check.test.js`, `test/story/draft-read-gate.test.js`; `test/story/phase4-orchestration.test.js`, `test/story/drift-lines.test.js`; `test/docs/draft-way-texts.test.js`, `test/docs/ui-rules.test.js`, `test/docs/phase4b-docs.test.js`, `test/docs/phase4b-docs-targets.test.js`, `test/story/ux-round-texts.test.js` (from `trickster map touches` and a search for the texts)
**Lanes**: story, docs
**Build items**: 3
**Route**: normal
**In flight**: the new board (#965) changes `dashboard-look.md`, so it goes first; #1101 also changes `orchestrate.js`; the structured texts (#1174) edit the same skill files

**Reuse**: the form of `docs/rules/dashboard-look.md`, "Components and patterns" (made general); the override of a rule; `componentPictures()`; `trickster map uses`; `unattendedSince()` of `round-cap.js`; the clean-up of the hand-off folder; `taste.md`. New: only `look-back.js`, none exists that asks after use.

## Alternatives and non-goals
| Rejected | Why |
|---|---|
| A second list beside the look file, with a command that writes it | two lists disagree; the form here has worked since 19-12 |
| The ready check compares names | the same part under a new name passes it |
| A trial with a time limit | at night it would let the build start without the yes, or stop the night |
| A trial that filters, sorts and searches from the start | that is a small build, paid before anyone wants it |
| The look back under "Needs you", with a daily job and a setting | much for one question a page |
| A page in the dashboard with all parts | a table in the repository is seen by everyone |

## Design probe
Uncovered: a phone app without a browser drawing → follow-up of "screenshots of non-web screens" (#963).
General form: one row a part, read by drawing, build and review.
Wins: fewer new parts to draw, read and build; faults found before code exists.
Cost: a trial takes about half a drawing run when it only opens and scrolls, more with each thing it must do, and only when the user wants it; one question a page.
Changeability: a new kind of entry is one word in value 2.

## Rollout
- No state or config format change, no setting.
- A spec agreed before this passes as it is; one not agreed yet is asked for the words.
- A project without a look file: the first screen story makes it. Nothing is refused because it is missing.
- Undo: the older version; the look file stays a plain file.

## Contract
| Item | Change |
|---|---|
| `Components:` entries | begin with `same`, `variant` or `new`; `none: <reason>` as today |
| rule `screen-look` | new, can be overridden |
| `trickster story orchestrate` | one more line, at most once a page |

## Test plan
Journey same-parts (`test/story/same-parts.test.js`):
  1. An entry without a word → named by the ready check; with each word, `none:`, a `same` without a picture → ready; the pictures behind the words are still found by the draft read's gate
  2. A spec agreed before → passes
  3. A trial file, then the yes → the file is gone, the other working files stay; another story's trial stays; the yes at night does the same
  4. An override of `screen-look` → its text is printed; none → the core form
Journey look-back (`test/story/look-back.test.js`):
  1. Two pages in use for seven days → one line with both, once, also when it runs twice at the same moment
  2. Night, Away → none; the next session with the user → asked
  3. `branches.live` does not hold the merge → not yet; held → asked
  4. `Way: short`, a dropped story, six days, 36 days → none
Texts (`test/docs/same-parts-texts.test.js`): the drawing step names the list before anything is drawn; the draft read compares new parts with it; the message counts the parts; the trial is offered only for a new or replaced page and when its data can be read
Test files: `test/story/same-parts.test.js`, `test/story/look-back.test.js`, `test/docs/same-parts-texts.test.js`

## Status
- 23-12: second draft after the critic, not agreed. Next: the question. Built after the story model and the new board.

## Critique
Critic: spec-reviewer at de39f45ee60c63fb7b824e8e9d83943b7697b611, 7 findings
- 1 taken: the list and the look exist here; that form becomes general, one file → value 1, Reuse.
- 2 taken: the trial is an offer, no clock, setting or gate → value 4.
- 3 taken: a row holds name, use for, code; places are asked when needed → value 1.
- 4 taken: the draft read finds a part drawn twice, not the ready check → value 2, journeys.
- 5 taken: one line a week after use, asked once → value 5.
- 6 taken: the trial opens, closes and scrolls first; deleted at the yes; cost corrected → value 4, Design probe.
- 7 taken: the message counts same, variant and new → value 2.

## Questions for the user
1. **A project has no style file yet. How does it get its base look?**
   - Its own first screen, drawn in three looks; you pick one (Recommended). Example: the invoices list once calm and grey, once dense like a table, once with large cards.
   - One of three ready looks that are the same for every project. Faster, but projects look alike.
   - You name a website you like and the look is read from it. Example: "like our shop".
