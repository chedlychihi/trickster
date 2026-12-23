<!-- template: spec v4 -->
# Screens from the same parts, tried before the build, looked at again after use (#1187)

Feature: every new screen starts from the parts that already exist; a new page is used with real data before it is built; some days after it is live the user is asked what is wrong with it.
Targets: none (this story changes no screen; it changes how screens are made).
Threat model: a sloppy agent, never a hostile one. Bug classes: real data in the repository, a part drawn twice under two names, a question that comes back again and again, a trial taken for the built page.
Goal: a screen looks good in the drawing, is built, and weeks later its faults show and it is drawn again.
Who: the user, for each new or replaced page; whoever draws, builds or reviews a screen. Notifications: value 6. Settings: value 8.
Grouped in: none. The closed story on screens that stay good (#1130) is taken over; what of it exists already stands below.
Not included: projects without screens (no `ui.files`): nothing of this runs there; more research before a drawing; several finished designs to choose from; scores by judges (tried on 23-12 and dropped: they found plain faults, not the user's taste).

## What exists and stays

| Wish | Exists as | Gap this story closes |
|---|---|---|
| Parts drawn alone, in all data cases | rule `component-sheet`, `Components:` | each sheet stays with its spec: nobody finds it for the next screen |
| Empty, many, long texts | `States:`, the row "Any data" | none |
| Named lenses, another round until the user is content | `ux-read`, `ux-round` | none |
| The user's taste | `docs/rules/taste.md` | nothing asks for it after real use |
| A drawing as a page | `<spec>-<n>.html`, sample data, no script | it cannot be used |
| Reuse in code | `trickster map uses` | the drawer does not know the part exists |

Checked on 23-12: main holds 142 picture files of specs and not one part sheet; the first ones come with the new board (#965).

## Use cases
- Draws a new page and finds the row, the panel and the chip that exist → Spec value 1
- Needs a part a bit different → Spec value 2
- Starts the first screen of a new project → Spec value 3
- Works with the new page for a day before anyone builds it → Spec value 4
- Has no time to try it → Spec value 5
- Is asked after a week what is wrong with it → Spec value 6
- Says "I never look at the right side" and sees it change something → Spec value 7
- Has a project without screens → Not included

## User journeys
First and daily:
- 1. "A page for invoices" 2. the drawing uses the list row and the panel of the orders page, one new part is marked new 3. the user opens the trial with their real invoices 4. next day: "the sum is missing" 5. it is drawn in, then built. → test: same-parts
- 1. Seven days after the merge one question comes 2. "I never use the filter bar" 3. a taste line and an idea stand there. → test: look-back
Failure and recovery:
- 1. The drawing has a second list row under a new name 2. the ready check names the existing one 3. it is used, or becomes a variant with its reason. → test: same-parts
- 1. The real data cannot be read 2. the trial is not offered as real: "sample data only". → test: screen-trial
Another person or machine:
- 1. A teammate draws the next page 2. the same list of parts, from the repository. → test: same-parts
Leaving and off:
- 1. `lookBackDays` is 0 2. no question is ever asked. → test: look-back
- 1. The story ends or is dropped 2. the trial and its data are gone. → test: screen-trial

## Spec values
1. **One list of parts** (**design system**): `docs/rules/screen-parts.md`, one row a part. It links the sheet and copies nothing.

   | Part | Answers | Sheet | Code | Used in | Variants |
   |---|---|---|---|---|---|
   | list row | what is it, how is it? | `orders-part-row.png@3f2a91c` | `src/ui/row.js` | orders, customers | small: in a panel |

   - `trickster map screen-parts` prints it; `--write` adds or updates the rows of the branch's spec from `Components:` and `## Components`. A row goes only when its code is gone.
   - The builder writes it once the part is built and adds the code file. The ready check, the card-reviewer and the cheap check read it.
   - A sheet named there stays when its spec is folded away.
2. **A screen starts from the list.** The brief of `Parts:` carries the rows. In the spec each entry of `Components:` says one of three:

   | Word | Means | Needs |
   |---|---|---|
   | `same` | used as it is | the row's picture |
   | `variant` | the same part, one thing different | what and why; a sheet of the difference |
   | `new` | no part answers this question | the nearest existing part and why it does not fit; a full sheet |

   - The ready check refuses `Way: long` with an entry without its word, and a `new` part with the name of a row.
   - Drawing and trial take `same` parts from the sheet's own page, not from memory.
   - No list yet: every part is `new`, and the first screen makes the list.
3. **The base look** (**design tokens**): `docs/rules/look.md`, at most 40 lines: colours, type sizes, spacing steps, corners, light and dark, each with its value.
   - A project with screens: read off its own style files, shown once, corrected by the user.
   - A new project: before its first screen the user picks from three looks (question 1). The picked one is written there.
   - It is the first thing a drawing reads after `taste.md`. A value outside it is named in the hand-off with a reason.
   - A project that has such a file under another name names it as an override; nothing is written twice.
4. **The trial** (**usability test** with real data): for `Way: long`, after the drawing is accepted and before the spec is agreed.
   - One file, `<handoff folder>/<id>-trial/<screen>.html`: the accepted drawing, filled with the project's real data of that moment. It opens from the disk: no server, no outside address.
   - What only shows works: open, close, filter, sort, search, scroll. What would change something says "not in the trial".
   - A strip at the top says "Trial, data of 23-12 14:00", so nobody takes it for the page.
   - "New data" makes the file again. The way to read the data stands in the spec's `## Content` (field, source).
   - It is never committed, never a picture of a spec, and goes when the story ends. Secrets, passwords and tokens are left out; the drawer lists the fields it took.
5. **A day, not a wait without end.** The trial ends when the user says what is off or "build it", at the latest after `trialHours`.
   - Then the points are improved as a round with the user (`ux-round`), and the spec is agreed as always. The yes to the spec stays the user's.
   - "No trial" for this screen is a full answer, noted on the story.
   - Other stories go on meanwhile. Night or Away: the trial is made ready and waits; nothing is built without the yes.
6. **The look back**: `lookBackDays` after the merge of a new or replaced page, one question, with the picture of the page:
   "You have used the invoices page for a week. What annoys you, what do you never look at, what is missing?"
   - It stands under "Needs you" and is asked once when the user is there, never at night, at most one a day.
   - "Not used yet" asks once more after the same days, then never again. No answer: it goes after `waitDays`.
   - Dropped or replaced meanwhile: no question.
7. **What an answer does.** The words are kept as said, on the story.

   | The answer | Becomes |
   |---|---|
   | a taste ("too much colour") | a dated line in `taste.md`, with its concept |
   | never looked at | an idea "take <part> off <screen>"; it names the parts row |
   | missing or annoying | an idea, or a fix story when it hurts now |
   | a fault the draft read let through | the critic's log entry of today (`retro log --signal correction`) |
   | "all good" | nothing |

   Each drawing run reads `taste.md` already, so the answer reaches the next design without a new file.
8. **Settings**, a clone's own, in `work.profiles.<name>`:

   | Key | Default | 0 means |
   |---|---|---|
   | `trialHours` | 24, up to 168 | no trial |
   | `lookBackDays` | 7, up to 90 | no question |

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The list of parts, its command, the ready check | 2 |
| B | The base look | 1 |
| C | The trial: its file, its end, its clean-up | 2 |
| D | The look back in the daily run | 1 |
| E | Texts | 1 |

One PR. The parts are its checklist.

## Touches
**Files and callers**:
- A: new `scripts/map/screen-parts.js`; the map command in `scripts/map/`; `scripts/story/ready-check.js`; `scripts/story/draft-read.js` (reads `Components:`); `scripts/checks/cheap-gates.js`
- B: new `rules/look.md` (template); `rules/screens.md`; `skills/setup/SKILL.md` (one line: the look is picked at the first screen)
- C: `scripts/story/ready-check.js`; `scripts/story/cleanup-kinds.js`; `scripts/story/handoff-folder.js`
- D: `scripts/story/daily.js`; `scripts/story/needs-you.js`; `scripts/story/waits.js`
- All: `scripts/lib/config-work.js`

**Texts**: `skills/orchestrate/ux-draw.md`, `skills/orchestrate/ux-round.md`, `rules/component-sheet.md`, `rules/screen-building.md`, `agents/ux-reviewer.md`, `agents/card-reviewer.md`; new `docs/changes/1187-same-parts.md`
**Old tests**: those of the ready check, the draft read, the daily run, the profile settings and the design texts; the list by file comes with `trickster map touches` at the critic's read
**Lanes**: story, unit, lib, docs
**Build items**: 7
**Route**: normal
**In flight**: the new board (#965) brings the first part sheets, so it goes first; the structured texts (#1174) edit the same skill files

**Reuse**: `pictures()` of `draft-read.js`, `trickster map uses`, the daily run, the "Needs you" notes, `taste.md`. New: none exists that lists parts across specs.

## Alternatives and non-goals
| Rejected | Why |
|---|---|
| A page in the dashboard with all parts | a table with pictures in the repository is seen by everyone, also without the dashboard |
| A ready component library for every project | it would decide a project's look and its code |
| The trial on the project's own server with live data | it needs code of the page, which is the build |
| The look back for every small change | a question a day for nothing |

## Design probe
Uncovered: a phone app without a browser drawing → follow-up of "screenshots of non-web screens" (#963).
General form: one row a part, linked by drawing, build and review; a base look as values.
Wins: fewer new parts to draw, read and build; faults found before code exists.
Cost: one trial file a new page, about one drawing run; one question a week at most.
Changeability: a new kind of entry is one word in value 2; the questions of value 6 are one text.

## Rollout
- No state or config format change; both settings are optional.
- First list: `map screen-parts --write` over the merged specs with `Components:`, one docs PR, read by the user once.
- A spec agreed before this passes as it is.
- Undo: both settings 0; the list and the look are plain files.

## Contract
| Item | Change |
|---|---|
| `Components:` entries | new first word `same`, `variant` or `new`; older specs stay valid |
| `trickster map screen-parts [--write]` | new |
| `docs/rules/screen-parts.md`, `docs/rules/look.md` | new, only in projects with screens |
| "Needs you" | new kind: look back |
| `trialHours`, `lookBackDays` | new, optional |

## Test plan
Journey same-parts (`test/story/same-parts.test.js`):
  1. A spec with two parts, `--write` → two rows, sheet and places; again → the file is the same
  2. The next spec: an entry without a word, a `new` part named like a row → refused with the row; `same`, `variant` with its reason → ready
  3. The code of a part is deleted → its row goes; a sheet named by a row stays when its spec is folded
  4. No list in the repository → every part `new` passes
Journey screen-trial (`test/story/screen-trial.test.js`):
  1. `Way: long`, drawing accepted, no trial and no "no trial" → the yes to the spec waits and says so; with either → it passes; `trialHours` over → it passes
  2. The trial file is staged for a commit → the cheap check refuses it
  3. The story ends, or is dropped → the folder is gone; a file of another story stays
  4. `Way: short`, or `trialHours` 0 → never asked
Journey look-back (`test/story/look-back.test.js`):
  1. A new page merged seven days ago → one note, once, also after two daily runs at the same second
  2. "Not used yet" → once more, then never; no answer → gone after `waitDays`
  3. Night, Away → not asked; two pages due → one a day
  4. `lookBackDays` 0, a short change, a page replaced meanwhile → none
Rules (`test/unit/screen-parts.test.js`): the entry's words; a part name with accents or in other case; a broken row is named, never dropped
Texts (`test/docs/same-parts-texts.test.js`): the drawing step names the list and the look before anything is drawn
Test files: `test/story/same-parts.test.js`, `test/story/screen-trial.test.js`, `test/story/look-back.test.js`, `test/unit/screen-parts.test.js`, `test/docs/same-parts-texts.test.js`

## Decided, not asked
| Decision | Because |
|---|---|
| The trial is a file, not a server | nothing to start, stop or protect |
| Answers go into `taste.md` and Ideas | a separate "design memory" would be read by nobody |
| The list is written at the build, not at the yes | an agreed part that is never built would be offered to others |
| Three rough directions before a drawing are not brought back | the brief, the content and the offers of the design way came after that wish and do its work |

## Status
- 23-12: draft, not read by a critic, not agreed. Next: critic, then the questions. Built after the story model and the new board.

## Questions for the user
1. **How does a new project get its base look?**
   - Its own first screen, drawn in three looks; you pick one (Recommended). Example: the invoices list once calm and grey, once dense like a table, once with large cards.
   - One of three ready looks that are the same for every project. Faster, but projects look alike.
   - You name a website you like and the look is read from it. Example: "like our shop".
2. **The day of the trial is over and you said nothing. What then?**
   - The spec is shown for your yes, with "not tried" on it (Recommended). Nothing is built behind your back, nothing waits unseen.
   - It waits until you tried it. Safer for a page you use all day; it can stand still for a week.
3. **After which screens are you asked again?**
   - New or replaced pages, after 7 days (Recommended). Example: the invoices page, not a changed button.
   - Every screen change. Finds more, and asks several times a week.
