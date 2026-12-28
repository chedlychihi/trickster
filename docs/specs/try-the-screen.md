<!-- template: spec v4 -->
# Screens are tried in the real app (#1228, #1493)

Feature: Screens are tried in the real app
Targets: none
Goal: A screen change that does not work in the running app is found before the user looks.
Concepts: problem untested behaviour; design exploratory testing; code picture check, design gate
What it is: The reviewer of a built screen uses it in the running app, and two unused parts go.
Why: A screen can pass every test and still freeze or cut text.
How it works for you: You look at a screen after it was used, or you read why it could not be.
What changes: Broken steps are fixed before your look; one switch and one agent less.
Who: projects with `ui` in their config, on every screen change
Threat model: a careless agent; writes to real data, a real login, mail or payment sent
Flow:
  1. The builder reports `App: <command> -> <address>, data: <local, test or none>`, or `App: none: <reason>`
  2. The ux-reviewer starts it from the reviewed commit and does the story's steps, reload, narrow, zoom
  3. Broken → CHANGES with steps and picture; the builder fixes it and adds a test
  4. Not possible → "Not tried in the real app: <reason>" at the look and at the merge
  5. `look-shown` passes → only then the pictures
Who can do what: the ux-reviewer records; only the user says Look OK or "Skip design check #<id>"
Created / changed: at the check, a story log line when not tried, ideas for what does not block
Ends / cleanup: the reviewer stops app and browser
Settings: none new; `autoLook` goes
Notifications: "not tried" at each look and merge; one idea per project at its first
Reuse: `browser-steps.js`:runSteps; `verdict-lens.js`:parse; `design-gate.js`:refusal; `inbox.js`:idea; the builder's preview; `ui.screenshotLane`
Not included: a new agent or lens; another browser tool; Quick look, status line, pane (kept); plain-command guards (#1494); the five screen rules; #1480
Open questions: none

## Use cases

- A user wants to hear that a button does nothing although tests are green → Spec value 1
- A user wants an app with real data tried without harm → Spec value 3
- A user wants to know what could not be tried → Spec value 3
- A user wants small findings kept, not in the way → Spec value 4
- A user wants less to switch → Spec value 6

## User journeys

First and daily:
- 1. build 2. try 3. fix 4. look → test: tried
Failure and recovery:
- 1. app does not start 2. reason 3. user decides → test: not-tried
Another person or machine: none: same as First and daily above
Leaving and off:
- 1. `uxReviewer: false` or no `ui` → test: off

## Parts

| Part | One concern | Build items |
|---|---|---|
| 1 Removal | auto look, picture agent | 3: switch; agent and repair; texts |
| 2 Shot | steps to try with | 3: zoom trial; steps; time-out |
| 3 Try-out | the reviewer uses the screen | 4: agent texts; `App:`; lens form; line and idea |
| 4 Measure | alignment | 3: edges; moved row; lens line and `ui.files` |
| 5 Holes | gates | 3: hook guard; rounds 0; `look-shown` |

Order: 1, 2, 3; 4 and 5 after 1.

## Spec values

1. "Every screen change (Recommended)": an agent tries every screen change in the real running app, for every project; only what the story changed, plus reload, narrow window, zoom; text-only or colour-only changes skip it.
2. Who: "The design reviewer (Recommended)": the ux-reviewer that already looks at the built screen also uses it. No new agent, one report.
3. App won't run: "Say so, you decide (Recommended)": the story says "not tried in the real app" with the reason; the user sees it at their look; the merge is not blocked for good.
4. What blocks: "Only what is broken (Recommended)": a step of the story does not work, the page freezes, something is cut off or out of reach. The builder fixes it and adds a test. The rest becomes an idea on the story.
5. Older gaps: "All of them": every gap noted on #1228 stays in, #1337 too.
6. For #1493: "Delete only auto look" (auto look and its switch go); picture agent "Remove it"; Quick look "Keep it"; status line "keep pane and terminal"; hidden commands "Plain commands only"; the five screen rules stay as written.
7. Tiny screen changes: "Yes, small ones too (Recommended)". Without a drawing the reviewer tries the steps, compares `--breaks` with the before picture and judges the four lenses.
8. Rounds 0: "Yes, one off switch (Recommended)": 0 means no suggestions, the check comes back with an update notice, `ui.uxReviewer: false` is the one off switch.

## The try-out

The app comes from `App:`, else `ui.screenshotLane`, else the project's run scripts, README or `.claude/launch.json`.

- Only an address on this machine, a free port, never the owner's server.
- Steps that save, send or delete run only when project files or `App:` call the data local or test. Else only the other steps; the untried ones are reported as not tried.
- No deploy, migration or secret file; a login only with a test account the project names.
- 700 px wide and 80 % zoom, where faults were seen; the story may name others.
- `shot` gets the real environment (a temporary home gave no answer).

The Task lens carries the result (`ux-built.md` step 1):

| Task text | Meaning |
|---|---|
| `nothing found: <steps tried>` | it works; "only words or colours" also goes here |
| `fix <part>: Broken: <what>` | CHANGES; steps and picture in the hand-off and fix brief |
| `not tried: <reason>` (new, Task only) | APPROVED allowed |

- `not tried` needs the start command run and its answer in the hand-off; `App: none` is not enough. The reason is plain words, no path or file ending.
- It goes on the story and the verdict fact; `design-gate` prints it at `look-shown` and at every merge.
- A project's first one raises the idea "give trickster a way to start this app".
- What does not block is saved as an idea; proposals inside the round are asked as today.
- The gate cannot tell a real try from a claimed one; drawing differences and `break:` lines stay.

`shot` already clicks, presses keys, waits, sets the width and fails on a freeze. It gains steps `{"type": "<text>"}`, `{"drag": "<selector>", "by": [x, y]}`, `{"reload": true}` (keeps what was saved), and a time-out that names the last step.

First build item: try `--zoom` and `--width 1600` on `eb409cefe^` or an earlier frozen commit. `--zoom <factor>` is added only if it freezes there and `--width` does not. Zoom trial not done; no `--zoom`. Not tried: either one; HTML5 `draggable` under a mouse drag.

## Alignment and gate holes

| Gap | Fix | Part |
|---|---|---|
| Edges 1-6 px apart | `break:` for start-aligned text, bars, icons under each other (like rows from 2, stacked siblings), several rows off too; right-aligned and centred do not count; `data-intended` excuses | 4 |
| Edges 7-40 px | today's "out of line" note stays | 4 |
| A clicked row moves on the page (#1337) | `note:` with place before and after, the step's own scroll not counted; a one-open list is no fault | 4 |
| Alignment not judged when built | `ux-built` reads line 3 of `screen-drafting` | 4 |
| `ui.files` here misses `hooks/band/` | add it (waits for the owner) | 4 |
| `--lens` dropped, success printed | refused: no built screen judged here | 3 |
| Proposal after the round refused | saved as an idea | 3 |
| A shell call can feed the Look OK hook | `fact-guard` refuses every `WORDS` name of `hooks/run.js`; a `.test.js` name does not count | 5 |
| rounds 0 refused at merge (code reading) | `rounds` limits proposals; only `uxReviewer: false` turns the check off | 5 |
| Picture shown before the check | `look-shown` refuses what `design-gate.refusal` refuses | 5 |

- `look-shown` first, pictures only when it passes: `notice.md`, `feature-build`, `questions`, `ship-a-branch`.
- "Skip design check", `Words:` and `uxReviewer: false` pass as at the merge.
- PR head not in this clone: "git fetch, then run again"; nothing recorded.

## Folded stories

| Story | Here |
|---|---|
| #1510 drag, reload, zoom | covered |
| #1323 element boxes | small extra, not added (`shoot.js measure` gives styles) |
| #1364 no answer under a temporary home | covered by the environment line |
| #1332 other stories' targets on a card | small extra, not added: drawing time |
| #1043 this repo's screenshot lane | unnecessary for the try-out |

## Safety gates that change

| Gate | Change | Direction |
|---|---|---|
| Design check | "not tried" passes | looser, the user's value 3 |
| Design check | rounds 0 and tiny route no longer skip it | tighter (values 7, 8) |
| Look | no `look-asked` before the check | tighter |
| Look OK | a shell call cannot feed the hook | tighter |
| Merge | no standing yes | tighter |

## Touches

| Files (callers) | Change | Part |
|---|---|---|
| `switches.js`, `asks.js`, `offers.js`, `switch-chat.js` (CLI, chat) | switch, tip | 1 |
| `look-gate.js`, `merge.js`, `review-refusal.js`, `ui-targets.js` (merge) | standing yes, `targetSpecs` | 1 |
| `picture-hold.js`, `steps-review.js`, `night-status.js`, `recap.js` | exceptions; old facts stay readable | 1 |
| `agents/screens-checker.md`, `config-work.js`, `migrations.js`, `hooks/band/rows.mjs`, `workflow-map-others.js` | agent gone; builder takes before and after pictures | 1 |
| `browser.js`, `browser-steps.js` (`config-pages.js`, `shoot.js`) | steps, time-out | 2 |
| `agents/ux-reviewer.md`, `builder.md`, `skills/orchestrate/ux-built.md`, `ux-round.md` | try-out, `App:` | 3 |
| `verdict-lens.js`, `verdict.js`, `design-gate.js` (verdict, merge) | form, line, idea, rounds | 3, 5 |
| `shot-align.js`, `shot-breaks.js`, `trickster.config.json` | finds | 4 |
| `fact-guard.js`, `hooks/run.js`, `look-shown.js` | holes | 5 |
| `skills/orchestrate/SKILL.md`, `notice.md`, `skills/feature-build`, `skills/questions`, `skills/ship-a-branch`, `skills/settings`, `skills/where`, `rules/agent-reports.md`, `docs/features/screen-work.md`, `ship-and-merge.md` | texts | 1, 5 |

**Gone or changed**: gone `autoLook` (1); gone `screens-checker` (1); changed `uxFindings.rounds` (5); changed `out of line` (4)

**Old tests**

| Test file | Do | What | Part |
|---|---|---|---|
| `test/merge/auto-look-switch.test.js` | drop | switch gone | 1 |
| `test/unit/offers.test.js` | update | tip | 1 |
| `test/unit/ask-gate.test.js` | update | question | 1 |
| `test/unit/typed-setting-chat.test.js` | update | chat line | 1 |
| `test/unit/local-gate-switch-registry.test.js` | update | switch list | 1 |
| `test/story/open-steps.test.js` | keep | seeds a saved `autoLook`: an old entry stays readable | 1 |
| `test/story/night-status.test.js` | update | standing merges | 1 |
| `test/docs/switch-part-f.test.js` | update | agent | 1 |
| `test/docs/phase4b-docs.test.js` | update | agent | 1 |
| `test/docs/phase4b-docs-targets.test.js` | update | agent | 1 |
| `test/unit/agents-band-rules.test.js` | update | agent | 1 |
| `test/unit/agents-per-profile.test.js` | update | agent | 1 |
| `test/unit/cost-time.test.js` | update | sample name | 1 |
| `test/dashboard/status-handoff-folder.test.js` | update | agent | 1 |
| `test/story/ux-round-texts.test.js` | update | texts | 1, 3 |
| `test/story/design-polish.test.js` | update | late idea, rounds 0 | 3, 5 |
| `test/story/reviewers-once.test.js` | update | rounds 0 holds | 5 |
| `test/lib/ux-findings-migration.test.js` | update | notice | 5 |
| `test/unit/ready-sets-rules.test.js` | keep | knob stays | 5 |
| `test/story/story-look-shown.test.js` | update | check first | 5 |
| `test/unit/shot-breaks.test.js` | update | edges | 4 |

**Lanes**: unit, story, merge, ship, lib, docs, dashboard
**Build items**: 16
**In flight**: PR 771 (tiles, draft); shared files not compared

## Alternatives and non-goals

Extending `shot` won: a session browser tool is not always there; a testing agent breaks value 2.

## Design probe

Uncovered: screens with no web address: not tried, with the reason (Spec value 3)
General form: the Task lens judges use; shot steps any project's lane pages can use
Wins: freezes and cut text found before the look
Cost: a longer reviewer run per screen change (not measured)
Changeability: what is tried is text in `ux-built`; steps are data
Loop: CHANGES opens it, a re-check closes it, the merge refuses meanwhile

## Rollout

- `REPAIRS` step: the `screens-checker` key leaves config and clone settings.
- Format step with an update notice for rounds 0.
- Tiny screen stories open at the update need a check, or the user's skip.
- A saved `autoLook` entry is ignored, never unreadable.
- Undo: revert the part's merge.

## Contract

- Added: steps `type`, `drag`, `reload`; maybe `--zoom`; `not tried:`; `App:`; `look-shown` refusal.
- Removed: `switch autoLook`, chat "auto look on/off", `trickster:screens-checker`.
- Changed: rounds 0 means no proposals; small edge differences print as `break:`.

## Test plan

Journey tried (`test/story/try-out.test.js`):
  1. APPROVED with Task `nothing found` → the merge's design check passes
  2. Refused: `Broken` with APPROVED; lenses with no screen change → told why, nothing recorded
  3. A late proposal → one idea, not two

Journey not-tried (`test/story/try-out.test.js`):
  1. `not tried` → log line, printed at `look-shown` and merge; one idea, none the second time
  2. Refused: `not tried` on another lens or with a path
  3. Refused: `look-shown` before the check or with an unreadable head → no fact

Journey off (`test/merge/design-gate.test.js`):
  1. `uxReviewer: false` → no hold; rounds 0 → still held

Rules (unit tests):

- New steps and their refusals; a freeze names its step.
- Edges 0, 1, 6, 7, 40 px; right-aligned numbers and centred labels give nothing; a one-open list gives a note.
- The Look OK hook run from a shell is refused; its test file run is not.
- The repair runs twice alike; a saved `autoLook` entry reads fine.

Test files: `test/story/try-out.test.js`, `test/merge/design-gate.test.js`, `test/unit/picture-steps.test.js`, `test/unit/picture-steps-shot.test.js`, `test/unit/shot-breaks.test.js`, `test/unit/look-ok-chat-guards.test.js`, `test/unit/screen-removal.test.js`

One real run: one screen of this repo and one of a small web app with a dev server.

## Open questions

None.

## Critique

1. A fifth lens is not needed → Spec value 2: Task carries it; `Try`, its migration and question 3 dropped.
2. `not tried` loosens the check → Spec value 3: in the gates table; command tried; printed at merge; one idea.
3. Writes by default are unsafe → Spec value 3: only on data named local or test; threat model added.
4. Heading, tests, Touches incomplete → Spec value 5: added, one test file a row.
5. Pictures before `look-shown` → Spec value 5: order turned, unreadable head refused.
6. Questions hid their cost → Spec values 7 and 8.
7. Edge break too wide → Spec value 5: start-aligned only, "out of line" kept, moved row is a note.
8. Too large → Spec value 6: tables merged, 16 items, `--zoom` only if needed.

## Status

- Done: drafted; critic's eight findings taken.
- Already closed, not specced: words proof by heading (`cards.js`, `design-gate.js`), binary file (`ui-targets.js`), config version 25.
- Agreed by the user 28-12: "Yes, as written".
- Tests first: the branch's `Tests first:` commit. Next: the build, part by part.
