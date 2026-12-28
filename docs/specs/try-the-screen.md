<!-- template: spec v4 -->
Feature: Screens are tried in the real app (#1228, #1493)
Targets: none
Goal: A screen change that does not work in the running app is found before the user looks at it.
Concepts: problem untested behaviour; design exploratory testing; implementation browser automation; code picture check, design gate
What it is: The reviewer of a built screen uses it in the running app, and two unused screen parts go.
Why: A screen can pass every test and still freeze or cut text, and some checks have holes.
How it works for you: You look at a screen only after someone used it, or you read why nobody could.
What changes: Broken steps are fixed before your look, and there is one switch and one agent less.
Who: every project with `ui` in its config, on every screen change; a project without it sees no change
Flow:
  1. The builder builds the screen → its report says `App: <start command> → <address>`, or `App: none: <reason>`
  2. The ux-reviewer starts that app from the reviewed commit → it does the story's steps, reload, a narrow window, zoom
  3. Something is broken → CHANGES with the steps and a picture; the builder fixes it and adds a test
  4. The app cannot run → "Not tried in the real app: <reason>" on the story, printed when the pictures are shown
  5. The main conversation shows the pictures → only after the check passed
Who can do what: the ux-reviewer records the check; only the user says Look OK or "Skip design check #<id>"
Created / changed: at the check, one story log line when not tried, one idea per finding that does not block
Ends / cleanup: the reviewer stops the app and its browser before its report
Settings: none new; `autoLook` goes
Notifications: none
Reuse: `trickster shot` (`scripts/lib/browser-steps.js`:runSteps, `scripts/lib/browser.js`:main); the lens check (`scripts/story/verdict-lens.js`:parse, check); the builder's live preview (`agents/builder.md`); `ui.screenshotLane` command and url; ideas (`scripts/story/inbox.js`:idea)
Not included: a new agent; a browser tool besides `trickster shot`; Quick look, the status line and the pane (kept); guards reading only plain commands (#1494); the five screen rules (unchanged); recording a result when a reviewer cannot (#1480)
Open questions: see Open questions

## Use cases

- A user wants to hear that a button does nothing before the look, when tests are green → Spec value 1
- A user of an app with a login or database wants it tried without risk to real data → Spec value 3
- A user wants to know when nobody could try it → Spec value 3
- A user wants small findings kept and not in the way → Spec value 4
- A user wants less to read and switch → Spec value 6

## User journeys

First and daily:
- 1. build 2. try in the app 3. fix what is broken 4. look → test: tried
Failure and recovery:
- 1. the app does not start 2. not tried, with the reason 3. the user decides at the look → test: not-tried
Another person or machine: none: same as First and daily above
Leaving and off:
- 1. `ui.uxReviewer: false` or no `ui` 2. nothing runs → test: off

## Parts

| Part | One concern | Build items | Deletes |
|---|---|---|---|
| 1 Removal | auto look and the picture agent go | 5 | switch, tip, standing yes, agent |
| 2 Shot | the steps a try-out needs | 4 | none |
| 3 Try-out | the reviewer uses the screen; the result is recorded | 6 | the "answers only" try in `ux-built`; refusal of a late proposal |
| 4 Measure | alignment and jump finds; this repo's screen list | 4 | the "out of line" note rule |
| 5 Holes | three gate holes | 3 | "rounds 0 turns the check off" |

Order: 1, 2, 3; 4 and 5 any time after 1.

## Spec values

1. "Every screen change (Recommended)": an agent tries every screen change in the real running app, for every project; only what the story changed, plus reload, narrow window, zoom; text-only or colour-only changes skip it.
2. Who: "The design reviewer (Recommended)": the ux-reviewer that already looks at the built screen also uses it. No new agent, one report.
3. App won't run: "Say so, you decide (Recommended)": the story says "not tried in the real app" with the reason; the user sees it at their look; the merge is not blocked for good.
4. What blocks: "Only what is broken (Recommended)": a step of the story does not work, the page freezes, something is cut off or out of reach. The builder fixes it and adds a test. The rest becomes an idea on the story.
5. Older gaps: "All of them": every gap noted on #1228 stays in, #1337 too.
6. For #1493: "Delete only auto look" (auto look and its switch go); picture agent "Remove it"; Quick look "Keep it"; status line "keep pane and terminal"; hidden commands "Plain commands only"; the five screen rules stay as written.

## The try-out (parts 2 and 3)

How the app is found, first that works:

| Source | Holds |
|---|---|
| Builder's `App:` line | how it served its live preview |
| `ui.screenshotLane` | `command` and `url` |
| The project's own files | run scripts, README, CLAUDE.md, `.claude/launch.json` |

Limits for the reviewer:

- Only an address on this machine, on a free port; never the owner's running server.
- No deploy, no migration, no production or shared database, no secret file.
- A login uses only a test account the project's files or seed data name. None: not tried, with that reason.
- Narrow is 700 px and zoom is 80 %, the two sizes where faults were seen; the story may name others.

`trickster shot`:

| Need | Today | Part 2 adds |
|---|---|---|
| Click, key, wait, window width, freeze as a time-out | yes (20 steps) | the time-out names the last step |
| Type into a field | one key a step | step `{"type": "<text>"}` |
| Drag, resize by a handle | no | step `{"drag": "<selector>", "by": [x, y]}` |
| Reload, keeping what was saved | no (each run is a new browser) | step `{"reload": true}` |
| Zoom | no | `--zoom <factor>` (wider layout, scaled down) |

Not tried: whether `--zoom 0.8` reproduces the tile freeze of #1411; HTML5 `draggable` under a mouse drag. Part 2's builder tries both on a real page and reports.

The record is a fifth lens, `--lens "Try: <text>"`, needed like the other four:

| Text | When | Effect |
|---|---|---|
| `done: <steps tried>` | it works | none |
| `not tried: <reason>` | the app cannot run | story log "Not tried in the real app: <reason>"; `look-shown` prints it; APPROVED is allowed |
| `skipped: only words or colours` | the diff changes nothing else | none |
| `fix <part>: Broken: <what>` | value 4 | CHANGES only; steps and picture in the hand-off and the fix brief |

- A try-out finding that is not broken: `trickster story idea` naming the story.
- Drawing differences and `break:` lines stay as today.
- A proposal after the screen's round is used up is saved as an idea, not refused.

## The older gaps (parts 4 and 5)

| Gap | Today | Here |
|---|---|---|
| Words proof skipped for a spec whose heading lacks the story (1076:124) | closed: `scripts/story/cards.js` refuses the card; `scripts/ship/design-gate.js` then asks a check | none |
| Binary file passes the words proof (1076:125) | closed: `scripts/lib/ui-targets.js`:beyondWords | none |
| Config still version 20 (1112:36,37) | closed: `trickster.config.json` is 25 | none |
| A shell call can feed the Look OK hook (1112:35) | open: `scripts/hooks/fact-guard.js` guards the two other chat hooks only | part 5: same refusal; a test file's name does not count |
| A clone with rounds 0 is refused at merge | open by reading (not tried): merge reads the base config, hooks read the clone's | part 5: `rounds` limits proposals only; the check is off only with `ui.uxReviewer: false` |
| User gets a picture before the reviewer passed it (23-12) | open: `scripts/story/look-shown.js` asks nothing | part 5: refused until `design-gate` passes, on screen stories |
| Edges 1-6 px apart; texts and bars not measured (23-12) | open: note only, one odd row of 4+ | part 4: `break:` for text, bar or icon left edges 1-6 px apart under each other, in like rows (2 or more) or stacked siblings; several rows off count; `data-intended` excuses |
| Alignment lens not applied to built screens | open | part 4: `ux-built` reads line 3 of `screen-drafting` |
| Clicked row moves when another closes (#1337) | open: `scripts/lib/shot-align.js`:head measures inside the row's parent | part 4: page place before and after the click; the step's own scroll not counted |
| `ui.files` here misses `hooks/band/` | open | part 4: add `hooks/band/**` to this repo's config (waits for the owner) |
| `verdict --lens` drops lenses and prints success | open: `verdict-lens.js`:check | part 3: refused, saying no built screen is judged |
| A later idea cannot be recorded (25-12) | open: same function | part 3 |

## Removal (part 1)

| Goes | Where |
|---|---|
| Switch `autoLook`, its chat words and question | `scripts/lib/switches.js`, `asks.js`, `scripts/hooks/switch-chat.js` |
| Its tip | `scripts/lib/offers.js`, `scripts/story/look-shown.js` |
| Standing yes | `scripts/ship/look-gate.js`, `merge.js`, `review-refusal.js`, `ui-targets.js`:targetSpecs |
| Its exceptions | `picture-hold.js`, `verdict-lens.js`, `steps-review.js`, `night-status.js`, `recap.js` |
| Picture agent | `agents/screens-checker.md`, `scripts/lib/config-work.js`, `hooks/band/rows.mjs`, `scripts/story/workflow-map-others.js` |
| Texts | the rules, skills and `docs/features/` pages that name either |

- The builder takes the before pictures before its first edit and the after pictures at the end.
- Old `look-standing` facts stay readable; nothing writes them.

## Safety gates that change

| Gate | Change | Direction |
|---|---|---|
| Design check | needs the `Try` lens; "not tried" and "skipped" pass | tighter |
| Design check | rounds 0 no longer turns it off | tighter |
| Design check | tiny-route screen changes need it (open question 1) | tighter |
| Look | no pictures shown before the check passed | tighter |
| Look OK | a shell call cannot feed the hook | tighter |
| Merge | no standing yes without a Look OK | tighter |

None loosens.

## Touches

**Files and callers**

| File | Callers | Part |
|---|---|---|
| `scripts/lib/browser.js`, `browser-steps.js` | `config-pages.js`, `shoot.js` | 2 |
| `verdict-lens.js` | `verdict.js` | 3 |
| `agents/ux-reviewer.md`, `agents/builder.md`, `skills/orchestrate/ux-built.md`, `notice.md` | agent briefs | 1, 3 |
| `scripts/lib/shot-align.js`, `shot-breaks.js` | `browser.js` | 4 |
| `design-gate.js` | `merge.js`, `picture-hold.js`, `verdict-lens.js`, `steps-review.js`, `agent-gates.js` | 3, 5 |
| `fact-guard.js`, `look-shown.js` | hook `run.js`, CLI `story` | 5 |

**Gone or changed**: gone `autoLook` (1); gone `screens-checker` (1); changed `uxFindings.rounds` (5); gone `out of line` (4)

**Old tests**

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/merge/auto-look-switch.test.js` | drop | the switch is gone | 1 |
| `test/unit/offers.test.js`, `ask-gate.test.js`, `typed-setting-chat.test.js`, `local-gate-switch-registry.test.js`, `test/story/open-steps.test.js` | update | drop auto look cases | 1 |
| `test/docs/switch-part-f.test.js`, `phase4b-docs*.test.js`, `test/unit/agents-*.test.js`, `test/dashboard/status-handoff-folder.test.js`, `test/story/ux-round-texts.test.js` | update | drop the agent | 1 |
| `test/story/design-polish.test.js` | update | five lenses, late idea, rounds 0 | 3, 5 |
| `test/unit/shot-breaks.test.js` | update | new edge and jump rules | 4 |

**Lanes**: unit, story, merge, ship, lib, docs, dashboard
**Build items**: 22
**In flight**: PR 771 (tiles, draft); shared files not compared

## Alternatives and non-goals

| Option | Result |
|---|---|
| Extend `trickster shot` | chosen: in every project, no dependency |
| The session's browser tool | no: not always there |
| A new testing agent | no: value 2 |

## Design probe

Uncovered: native apps and screens with no web address: not tried, with the reason (Spec value 3)
General form: one lens beside four; three shot steps any project's lane pages can use too
Wins: finds freezes and cut text before the look; later screen stories reuse the steps
Cost: a longer reviewer run per screen change (not measured); two text parts and one agent less
Changeability: what is tried is text in `ux-built`; steps are data
Loop: a CHANGES opens it, a re-check closes it, the merge refuses while it is open

## Rollout

- Old checks with four lenses stay valid; new ones need five.
- A config naming `screens-checker` under `agents`, and clone settings for it, get a `REPAIRS` step (`scripts/lib/migrations.js`).
- A saved `autoLook` entry is ignored and must not make the switches unreadable.
- Undo: revert the part's merge.

## Contract

- Added: shot `--zoom`, steps `type`, `drag`, `reload`; lens `Try`; builder line `App:`; `look-shown` refusal and "Not tried" line.
- Removed: `trickster switch autoLook`, chat "auto look on/off", agent `trickster:screens-checker`.
- Changed: `uxFindings.rounds: 0` means no proposals; `--breaks` prints edge finds as `break:`.

## Test plan

Journey tried (`test/story/try-lens.test.js`):
  1. A ux-reviewer records APPROVED with `Try: done` → the merge's design check passes
  2. Refused: APPROVED without `Try` → no check of the built screen
  3. Refused: `Broken` with APPROVED; lenses on a commit with no screen change → told why, nothing recorded
  4. A proposal after the round → one idea; the same again → no second one

Journey not-tried (`test/story/try-lens.test.js`):
  1. `Try: not tried: <reason>` → the log line; `look-shown` prints it
  2. Refused: `look-shown` before an APPROVED check → no `look-asked` fact

Journey off (`test/merge/design-gate.test.js`):
  1. `ui.uxReviewer: false` → no hold; rounds 0 alone → still held

Rules (unit tests):

- `type`, `drag`, `reload`, `--zoom` on a fixture page, and their refusals (`test/unit/picture-steps-shot.test.js`, `test/unit/picture-steps.test.js`).
- Edges 0, 1, 6, 7 px; 2 rows; several rows off; `data-intended`; a row moved by another closing (`test/unit/shot-breaks.test.js`).
- A shell call running the Look OK hook is refused; a test run of its test file is not (`test/unit/look-ok-chat-guards.test.js`).
- The repair drops the agent key once and twice alike; a saved `autoLook` entry reads fine (`test/unit/screen-removal.test.js`).

Test files: `test/story/try-lens.test.js`, `test/merge/design-gate.test.js`, `test/unit/picture-steps.test.js`, `test/unit/picture-steps-shot.test.js`, `test/unit/shot-breaks.test.js`, `test/unit/look-ok-chat-guards.test.js`, `test/unit/screen-removal.test.js`

One real run: the ux-reviewer tries one built screen of this repo and one of a small web app with a dev server.

## Open questions

1. A tiny screen change (a few lines) skips the design check today. **Recommended: check and try it too**, as value 1 says every change; it costs one reviewer run per tiny screen fix.
2. `rounds: 0` turns the whole check off today. **Recommended: the check always runs**; `ui.uxReviewer: false` stays the one off switch.
3. Who says a change is only words or colours? **Recommended: the reviewer, from the diff**; code that judges colours would be a new special case.

## Status

- Done: spec drafted.
- Next: critic, then the Q&A on the open questions.
