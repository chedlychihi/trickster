<!-- template: spec v4 -->
# Screens get simpler: two answers at the round cap, no look asked when off (#1493)

Feature: Screens get simpler
Targets: `docs/specs/pictures/screens-get-simpler-1.png@74c980a`, `docs/specs/pictures/screens-get-simpler-2.png@d4020ab`
Way: short
States: full docs/specs/pictures/screens-get-simpler-1.png; empty none: nothing changes there, with nothing waiting the section is not shown; narrow docs/specs/pictures/screens-get-simpler-2.png
Components: same needs row; same button
Goal: The screens carry answers, settings and look requests that the user does not want.
Concepts: problem accidental complexity; design one way to do it; implementation feature removal, config migration; code round cap, look step, removed-keys table
What it is: You get two answers at the round cap, no look request when the look step is off, and three fewer dashboard settings.
Why: Two of four answers repeat other commands, and texts ask for a look where the step is off.
How it works for you: At the round cap you pick More rounds or Accept as it is; with the look step off, pictures arrive after the merge.
What changes: Fewer buttons and settings; a finished screen story no longer waits for a look you switched off.
Who: everyone who builds; screen parts only in projects with `ui` in their config.
Threat model: a careless agent; asks for a look that is off, or answers a cap with a gone word.

Flow:
  1. Two fix rounds fail → the question offers More rounds and Accept as it is.
  2. You type `split` or `drop` → refused; the line names the two answers, where to split and how to stop.
  3. Look step off, screen story: `story look-shown` refuses and records nothing; `trickster merge` says to send the pictures.

Who can do what: unchanged: you answer; unattended, the orchestrator answers once a story and night.
Created / changed: `trickster update` removes the three dashboard keys from the project file and the clone's settings.
Ends / cleanup: nothing new is created; old answers and facts stay readable.
Settings: gone: `dashboard.theme`, `dashboard.wip`, `dashboard.stageHints`.
Notifications: `trickster update` prints a notice per removed key; one line after a screen merge with the look step off.
Reuse: `config-work.js:SHIP_GONE` (three rows); `round-cap.js:parse` (the refusal); `ship/merge.js` (the look condition it has); `story idea --from` (splitting).
Not included: see "Points moved into the story".
Open questions:
- 1: The two buttons go in a file that counts as a screen, and a job card there needs a confirmed picture. Recommended: one picture of that row with two buttons, confirmed with your yes to this spec (a `Targets:` line and a draft read first); the built screen still comes after the merge. Other: you name another way; the gate is not loosened.

## Use cases

- You want more fix rounds or to take the work as it is → Spec value 1
- A finding list is too much for this story → Spec value 6
- You want to stop a story at the cap → Spec value 7
- You switched the look step off and want no waiting → Spec value 2
- A project with a removed dashboard key updates and keeps working → Spec value 8
- A story answered `split` or `drop` before the update → Spec value 9

## User journeys

First and daily:
- 1. Two fix rounds fail. 2. Pick More rounds or Accept as it is. → test: cap
- 1. A screen story is built with the look step off. 2. It merges. 3. The pictures arrive. → test: look-off
Failure and recovery:
- 1. Type `drop: <why>`. 2. Read the refusal. 3. Answer `more`, close the PR, end the story. → test: stop
Another person or machine:
- 1. A clone or branch with the old keys loads. 2. Update removes them. → test: old-keys
Leaving and off:
- 1. No `ui`, or the look step on: merge and look behave as today. → test: look-off

## Parts

| Part | One concern | Build items |
|---|---|---|
| 1 Removal | screens and their answers get simpler | 4: round-cap answers; look step off; dashboard keys; texts and area pages |

## Spec values

1. "Split and drop go from the last review round, more and accept stay in place, nothing else moves, picture after the merge"
2. "When the step is off, no text, skill or next line may ask for a look; the pictures are sent after the merge."
3. "Every line under Agreed to go in docs/features/screen-work.md and screens.md is out"
4. "Single source of truth: steps in the one list, refusals in code, fixed rules in one short text, no copies left"
5. "Nothing wanted is lost: the spec lists what the user can still do, each with a test that stays"
6. A story is split with `trickster story idea "follow-up of #<id>: <text>" --from <id>`. `accept` already makes one idea per open finding.
7. A story is stopped by answering `more`, closing its PR (`gh pr close <pr>`), then `trickster story end <id> dropped --why "<reason>"`.
8. A config or clone setting with a removed key loads; update removes it.
9. A stored `split` or `drop` answer is left as it is and still counts as the ruling it was.

## Compare list

- round-cap row buttons: today More rounds, Accept as it is, Split it, Drop it; target the first two → two buttons, place and look unchanged (owner 02-01)

## The changes

| Change | Detail |
|---|---|
| Answers | `parse` takes `more` and `accept`. The `split` effect, `finish` and `closable` (closing the PR) go. One word list, exported by `round-cap.js`, read by `needs.js`. |
| Refusal | `A round-cap question is answered with more or accept. Split: trickster story idea "<text>" --from <id>. Stop: answer more, close its PR, trickster story end <id> dropped --why "<reason>"` |
| Old rulings | `route.js` keeps reading all four words, so the round count of an old story does not move. Old `approved` facts of a split stay valid. |
| `look-shown`, step off | `ui.lookStep` not true (or no `ui`): exit 1, `the look step is off (ui.lookStep): ask nothing; send the pictures after the merge`, no fact. The subagent refusal stays first. |
| After the merge | `trickster merge`, screen change, `ui` set, step off: `#<id> changed a screen and the look step is off: send its pictures now, ask nothing` |
| Texts | Every sentence asking for a look says "with `ui.lookStep`": rule `feature-spec`, skills `orchestrate`, `questions`, `where`, `welcome.js`, the tour in `guided-collab.js`. |
| Dashboard keys | Three `SHIP_GONE` rows; schema, theme output and column limit go. The built-in dark palette stays. |

- A story already waiting for a look with the step off: nothing to do, its merge is not held.
- A pick on a dashboard page loaded before the update gets the refusal line.
- `trickster merge` run by hand is the only place with the after-merge line.

## Points moved into the story

| Point | Verdict |
|---|---|
| Round-cap `split`, `drop` and their buttons | in |
| `dashboard.theme`, `wip`, `stageHints` (`screens.md`) | in |
| `screen-work.md` Agreed to go | already out: the list is gone |
| `autoLook` skipped in `switches.js` | not in: it keeps a saved answer from reading as an unknown switch |
| `screens-checker` in `config-work.js` | not in: the repair that lets old configs load |
| `look-standing` in `facts.js` and its readers | not in: old facts in the log stay readable |
| Auto look, the picture agent | already gone (#1228) |
| Look step off, no look asked (28-12) | in |
| #1510 drag and reload | already built (`browser-steps.js`) |
| #1510 zoom | not in: no freeze shown that `--width` misses |
| #1364 no answer under a temporary home | already fixed (`browser.js` `withBrowser`) |
| #1323 element boxes in `shot` | not in: `shoot.js measure` gives the values |
| #1332 other stories' targets on a card | not in: adds drawing time |
| #1043 this repo's screenshot lane | not in: this repo's config, not the product |
| Assess the result (#1228) | not a build item: judged on the first screen story that uses the try-out |

## What you can still do

| You can | Test that stays, or new |
|---|---|
| Take two more rounds, or accept and keep the findings as ideas | `test/story/guardrails-answers.test.js` |
| Split a story into a follow-up idea | `test/unit/story-management.test.js` |
| Stop a story with a reason | `test/unit/story-management.test.js` |
| Say Look OK where the step is on, and hold the merge until then | `test/story/story-look-shown.test.js`, `test/unit/look-ok-chat.test.js` |
| Have every screen change checked and tried | `test/merge/design-gate.test.js`, `test/story/try-out.test.js` |
| Use the dark dashboard and a project's own stage columns | `test/dashboard/board-columns.test.js` |
| Keep an old config or a saved `autoLook` working | `test/unit/screen-removal.test.js` |

Gone, agreed: one-step stop with an automatic PR close; a project's own dashboard colours, column limits and stage hints.

## Touches

**Files and callers**: under `scripts/` unless named.

- `story/round-cap.js`: `parse`, `answer`, `unattendedRefusal`, `finish`; callers `story/cli-inbox.js`, `dashboard/actions.js`, `codex/jobs.js`, `hooks/agent-gates.js`.
- `story/steps.js` (`capRefusal`), `ship/accept.js` (comment), `dashboard/needs.js`.
- `dashboard-src/board/needs/NeedRow.jsx` (`CHOICES`); `dashboard/assets/app.js` rebuilt.
- `story/look-shown.js`, `ship/merge.js`, `hooks/welcome.js`, `hooks/guided-collab.js`.
- `lib/config.js`, `lib/config-work.js`, `dashboard/tokens.js`, `dashboard/new/page.js`, `dashboard/new/state.js`, `dashboard-src/board/columns/Columns.jsx`.
- `rules/feature-spec.md`; `skills/orchestrate/SKILL.md`, `notice.md`; `skills/questions/SKILL.md`; `skills/where/SKILL.md`.
- Area pages: `reviews-and-building.md` (list and round-cap lines), `screens.md` (list), `screen-work.md` (look step off), `board.md` (`wip` row).

**Gone or changed**: gone `closable` (1); gone `themeCss` (1); gone `isThemeToken` (1); gone `isThemeValue` (1); gone `stageHints` (1); gone `dashboard.wip` (1); gone `dashboard.theme` (1); changed `look-shown` (1)

**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/story/guardrails-answers.test.js` | update | `split`, `drop` cases become one refusal case | 1 |
| `test/story/guardrails-threats.test.js` | update | `drop` PR-close cases go; word list is two | 1 |
| `test/dashboard/dashboard-needs.test.js` | update | two answers | 1 |
| `test/helpers/new-board-sample.js` | update | question text | 1 |
| `test/story/story-pictures.test.js` | update | the look record needs `ui.lookStep` | 1 |
| `test/story/story-look-shown.test.js` | update | adds the step-off refusal | 1 |
| `test/dashboard/dashboard-part1.test.js` | drop | theme is gone | 1 |
| `test/dashboard/new-config-rules.test.js` | update | `wip`, `stageHints`, theme rules go; palette stays | 1 |
| `test/dashboard/new-base.test.js` | update | no project theme | 1 |
| `test/dashboard/board-columns.test.js` | update | no limit cases | 1 |
| `test/unit/story-management-rules.test.js` | update | no `dashboard.wip` | 1 |
| `test/helpers/new-api-sample.js` | update | no `dashboard.wip` | 1 |
| `test/docs/phase4b-docs.test.js` | keep | step on, or refused before the step is read | 1 |
| `test/helpers/look-ok-chat.js` | keep | step on, or refused before the step is read | 1 |
| `test/story/questions-round.test.js` | keep | step on, or refused before the step is read | 1 |
| `test/story/story-caller-verbs.test.js` | keep | step on, or refused before the step is read | 1 |
| `test/story/story-facts-by-tool.test.js` | keep | step on, or refused before the step is read | 1 |
| `test/unit/look-ok-chat-guards.test.js` | keep | step on, or refused before the step is read | 1 |
| `test/story/try-out.test.js` | keep | step on, or refused before the step is read | 1 |
| `test/install/fast-hooks-words.test.js` | keep | step on | 1 |
| `test/merge/design-gate.test.js` | keep | step on | 1 |
| `test/merge/look-ok-stale-merge.test.js` | keep | step on | 1 |
| `test/unit/chat-sender.test.js` | keep | step on | 1 |
| `test/unit/look-ok-chat-words.test.js` | keep | step on | 1 |
| `test/unit/look-ok-chat.test.js` | keep | step on | 1 |
| `test/unit/offers.test.js` | keep | step on | 1 |
| `test/unit/screen-removal.test.js` | keep | gets the dashboard keys case | 1 |

**Lanes**: not tried.
**Build items**: 4.
**In flight** (both merge first):
- `feature/a-1492-planning-gets-simpler-one-question-round`: `story/steps.js`, `lib/config-work.js`, `rules/feature-spec.md`, `skills/orchestrate/SKILL.md`, `notice.md`, `skills/questions/SKILL.md`, `skills/where/SKILL.md`, `hooks/welcome.js`, `hooks/guided-collab.js`.
- `fix/a-1514-dashboard-clicks-and-lists`: `dashboard/assets/app.js` (rebuild after the merge, never hand-merge).

## Alternatives and non-goals

- Chosen: remove; splitting and stopping use commands that exist.
- Rejected: `story end` closing an open cap question and the PR by itself: new code for a rare case.
- Rejected: deleting the old `autoLook` and `look-standing` readers: saves a few lines, breaks old clones.

## Design probe

Uncovered: a merge not run by `trickster merge` prints no picture line: Not included
General form: the removed-keys table; one word list for the cap; the look condition the merge already has
Wins: no wait for a switched-off look; less code at once
Cost: one part, one CI run, one picture
Changeability: removed keys are rows; answers are one list
Loop: none: a one-time removal; every update runs the key repair

## Rollout

- A new copy reads an old file or branch: `dropOld` drops the keys.
- An old pinned copy reads a repaired file: the keys were optional.
- No format number change, no new migration step.
- Undo: revert the merge.

## Contract

- Changed: `story answer` on a cap takes `more|accept`; `story look-shown` refuses with the step off; `/api/stories/<id>/answer` the same words; needs `answers` has two.
- Removed config keys: `dashboard.theme`, `dashboard.wip`, `dashboard.stageHints`.
- New output line: after a screen merge with the look step off.
- Kept: `autoMerge`, `ui.*`, the Look OK hold, old facts.

## Test plan

Journey cap (`test/story/guardrails-answers.test.js`):
  1. `more` and `accept` → effects as today
  2. Refused: `split`, `drop: x` → the refusal line, question open, no gh call
  3. a story with an old `split` ruling → its round count unchanged
Journey stop (`test/story/guardrails-answers.test.js`):
  1. `more`, then `story end <id> dropped --why` → ended
  2. Refused: `end` with the question open → the open-question line
Journey look-off (`test/story/story-look-shown.test.js`):
  1. step off → `look-shown` refuses, no fact, story not in its look
  2. step off, screen change → `trickster merge` prints the picture line
  3. step on, or no `ui` → no line after the merge
Journey old-keys (`test/unit/screen-removal.test.js`):
  1. the three keys in config and clone settings → loads; update removes each with a notice; a second run none
Rules (unit tests):
- no text under `rules/`, `skills/` or the two hooks asks for a look without naming `ui.lookStep` (`test/docs/ui-rules.test.js`)

Test files: `test/story/guardrails-answers.test.js`, `test/story/story-look-shown.test.js`, `test/unit/screen-removal.test.js`, `test/docs/ui-rules.test.js`

## Status

- Draft; not read by the critic; no test run.
