<!-- template: spec v4 -->
# Screens get simpler: two answers at the round cap, no look asked when off (#1493)

Feature: Screens get simpler
Targets: `docs/specs/pictures/screens-get-simpler-1.png@74c980a`, `docs/specs/pictures/screens-get-simpler-2.png@d4020ab`, `docs/specs/pictures/screens-get-simpler-3.png@e1a7457` (owner confirmed)
Built: docs/specs/pictures/screens-get-simpler-built-1.png@5981845, docs/specs/pictures/screens-get-simpler-built-2.png@f6b54be (#1493, replaces 74c980a-screens-get-simpler-1.png, d4020ab-screens-get-simpler-2.png, 61dde38-screens-get-simpler-1.html)
Way: short
States: full docs/specs/pictures/screens-get-simpler-1.png; empty none: nothing changes there, with nothing waiting the section is not shown; narrow docs/specs/pictures/screens-get-simpler-2.png
Components: same needs row; same button; same close button of the story window, only enabled (no drawing)
Cases: long title, long finding list cut, two rows at once: -1.png; no findings listed: -1.png, row #4; an answered or refused row looks as today
Goal: The screens carry answers, settings and look requests that the user does not want.
Concepts: problem accidental complexity; design one way to do it; implementation feature removal, config migration; code round cap, look step, removed-keys table
What it is: You get two answers at the round cap, no look request when the look step is off, and three fewer dashboard settings.
Why: Two of four answers repeat other commands, and stories wait for a look that is off.
How it works for you: At the round cap you pick More rounds or Accept as it is; with the look step off, your next steps name the pictures after the merge.
What changes: Fewer buttons and settings; no story waits for a look you switched off.
Who: everyone who builds; screen parts only in projects with `ui` in their config.
Threat model: a careless agent; asks for a look that is off.

Flow:
  1. Two fix rounds fail → the question offers More rounds and Accept as it is.
  2. You type `split` or `drop` → refused; the line names the two answers, how to split and how to stop.
  3. You stop such a story → one command, or "Close as not doing" in its window.
  4. Look step off, screen story merged by anyone → `trickster next` says to send the pictures, until they are sent.

Who can do what: unchanged: you answer; unattended, the orchestrator answers once a story and night.
Created / changed: `trickster update` removes the three dashboard keys from the project file; sending pictures records one fact.
Ends / cleanup: the pictures step closes by its fact, or after `state.retentionDays`; old answers and facts stay readable.
Settings: gone: `dashboard.theme`, `dashboard.wip`, `dashboard.stageHints`.
Notifications: `trickster update` prints one line naming each removed key; the pictures step in `trickster next`.
Reuse: `config-work.js:SHIP_GONE`; `round-cap.js:closeHook` (closing the question); `steps-merge.js:mergedRows` and `sinceMark` (the pictures row); `story look-shown` (the record).
Not included: a pictures step for a story with no `After:` picture (tiny route, `no picture:`) or merged before the update; closing the PR of a stopped story; see "Points moved into the story" in `screens-get-simpler-data.md`.
Open questions:
- None: the user confirmed both pictures with the yes of 02-01.

## Use cases

- You want more fix rounds or to take the work as it is → Spec value 1
- A finding list is too much for this story → Spec value 6
- You want to stop a story at the cap → Spec value 7
- A screen story merged with the look step off and you want its pictures → Spec value 10
- You switched the look step off and a story still waits for you → Spec value 11
- A project with a removed dashboard key updates and keeps working → Spec value 8
- A story answered `split` or `drop` before the update → Spec value 9

## User journeys

First and daily:
- 1. Two fix rounds fail. 2. Pick More rounds or Accept as it is. → test: cap
- 1. A screen story merges with the look step off. 2. `next` names the pictures. 3. They are sent. → test: look-off
Failure and recovery:
- 1. Type `drop: <why>`. 2. Read the refusal. 3. Close the PR and end the story. → test: stop
Another person or machine:
- 1. A clone or branch with the old keys loads. 2. Update removes them. → test: old-keys
Leaving and off:
- 1. The look step goes off while a story waits. 2. The story is free. 3. Step on, or no screens: as today. → test: freed

## Parts

| Part | One concern | Build items |
|---|---|---|
| A | screens and their answers get simpler: cap answers and stopping; look step off; dashboard keys; texts and area pages | 4 |

## Spec values

1. "Split and drop go from the last review round, more and accept stay in place, nothing else moves, picture after the merge"
2. "When the step is off, no text, skill or next line may ask for a look; the pictures are sent after the merge."
3. "Every line under Agreed to go in docs/features/screen-work.md and screens.md is out"
4. "Single source of truth: steps in the one list, refusals in code, fixed rules in one short text, no copies left"
5. "Nothing wanted is lost: the spec lists what the user can still do, each with a test that stays"
6. A story is split with `trickster story idea "follow-up of #<id>: <text>" --from <id>`. `accept` already makes one idea per open finding.
7. Stopping a story at the last review round is one step, by command and by the dashboard's close button (the story window's close works while that question is open). The pull request is closed by hand.
8. A config with a removed key loads; update removes it.
9. A stored `split` or `drop` answer is left as it is and still counts as the ruling it was.
10. With the look step off, `trickster next` names "send the pictures" after the merge until they are sent, whoever merged. The merge prints no line of its own.
11. Turning the look step off also frees stories that already wait for a look, and they leave the needs lists.
12. "Yes, add it": the close question of a story with an open pull request says "Pull request 12 stays open: close it on GitHub.", with the story's own number.

## Compare list

- round-cap row buttons: today More rounds, Accept as it is, Split it, Drop it; target the first two → two buttons, place and look unchanged (owner 02-01)
- story window close button, cap question open: today disabled; target enabled → today's button, enabled (owner 02-01)
- story window close question, pull request line: today none, target one line under the first text → "Pull request 12 stays open: close it on GitHub.", only with a linked pull request not merged or closed; right half of -3.png (owner 02-01)

## UX round

- 1: kept

## The changes

| Change | Detail |
|---|---|
| Answers | `parse` takes `more` and `accept`. The `split` effect, `finish` and `closable` go. One word list, exported by `round-cap.js`, read by `needs.js`. |
| Refusal | `A round-cap question is answered with more or accept. Split: trickster story idea "<text>" --from <id>. Stop: close its PR, then trickster story end <id> dropped --why "<reason>"` |
| Stop | `story end <id> dropped` and the dashboard's not-doing both close an open cap question as `closed: the story was dropped`, with no ruling. The window leaves that question out of its open steps; any other open step disables the button as today. |
| Close question | A linked pull request not known as merged or closed is named (value 12); an unknown state counts as open. |
| Step off | `ui.lookStep` not true, or no `ui`. |
| Freed | Step off: `displayOf` gets no look facts (`store.js`, `story-view.js`) and a read drops a `your look:` needs line. Auto-merge, needs lists and the board follow. |
| `look-shown`, step off | Before the merge: exit 1, `the look step is off (ui.lookStep): ask nothing; send the pictures after the merge`, no fact. After it: records `pictures-sent`, prints the count. Subagents stay refused. |
| Pictures row | `trickster next`, main conversation: `merged, send its pictures, ask nothing: trickster story look-shown <id>`. Also with the profile's `recap` on `ask`. |
| Row opens | step off; a work merge after the first read by this version, within `state.retentionDays`; an `After:` picture; no later `pictures-sent`. A merge the watcher reads from GitHub counts. |
| Texts | One home for pictures after a merge: the row. The "merged on your standing yes" line leaves skill `recap`. Every sentence asking for a look says "with `ui.lookStep`". |
| Dashboard keys | Three `SHIP_GONE` rows; schema, theme output and column limit go. The dark palette stays. A clone cannot set these keys. |

- Unattended, `story end` behaves as today (Away: a proposal).

## What you can still do

| You can | Test that stays, or new |
|---|---|
| Take two more rounds, or accept and keep the findings as ideas | `test/story/guardrails-answers.test.js` |
| Split a story into a follow-up idea; stop a story with a reason | `test/unit/story-management.test.js` |
| Say Look OK where the step is on, and hold the merge until then | `test/story/story-look-shown.test.js`, `test/unit/look-ok-chat.test.js` |
| Have every screen change checked and tried | `test/merge/design-gate.test.js`, `test/story/try-out.test.js` |
| Use the dark dashboard and a project's own stage columns | `test/dashboard/board-columns.test.js` |
| Keep an old config or a saved `autoLook` working | `test/unit/screen-removal.test.js` |

Gone, agreed: the automatic PR close of `drop`; a project's own dashboard colours, column limits and stage hints.

## Touches

**Files and callers**: under `scripts/` unless named.

- Cap: `story/round-cap.js` (`parse`, `answer`, `unattendedRefusal`, `finish`, `closeHook`; callers `story/cli-inbox.js`, `dashboard/actions.js`, `codex/jobs.js`, `hooks/agent-gates.js`), `story/steps.js`, `ship/accept.js` (comment), `dashboard/needs.js`, `dashboard/actions.js` (drop branch).
- Stop: `story/ends.js`, `dashboard/actions-panel.js` (`notDoing`), `dashboard-src/story/Actions.jsx`, `story.css`, `dashboard/story-data.js` (`docs.pr.over`) (covered by the `Targets:` line, which counts for the whole spec).
- Look: `story/look-shown.js`, `story/store.js`, `story/history.js`, `dashboard/story-view.js`, `story/steps-merge.js`, `story/workflow-map-events.js`, `story/facts.js` (kind `pictures-sent`), `hooks/welcome.js`, `hooks/guided-collab.js`.
- Keys: `lib/config.js`, `lib/config-work.js`, `dashboard/tokens.js`, `dashboard/new/page.js`, `dashboard/new/state.js`, `dashboard-src/board/columns/Columns.jsx`, `columns.css`.
- `dashboard-src/board/needs/NeedRow.jsx`; `dashboard/assets/app.js` rebuilt.
- `rules/feature-spec.md`; `skills/orchestrate/SKILL.md`, `notice.md`; `skills/questions/SKILL.md` (the never-outdated line and the Look row); `skills/recap/SKILL.md`; `skills/where/SKILL.md`.
- Docs: area pages `reviews-and-building.md`, `screens.md`, `screen-work.md`, `board.md`; `docs/parity.md` (theme, `stageHints`).

**Gone or changed**: gone `closable` (1); gone `themeCss` (1); gone `isThemeToken` (1); gone `isThemeValue` (1); gone `stageHints` (1); gone `dashboard.wip` (1); gone `dashboard.theme` (1); changed `look-shown` (1)

**Old tests**: the table is in `screens-get-simpler-data.md`.
**Lanes**: not tried.
**Build items**: 4.
**In flight** (both merge first):
- `feature/a-1492-planning-gets-simpler-one-question-round`: `story/steps.js`, `story/facts.js`, `lib/config.js`, `lib/config-work.js`, `rules/feature-spec.md`, skills `feature-build`, `orchestrate` (`SKILL.md`, `notice.md`), `questions`, `where`, `hooks/welcome.js`, `hooks/guided-collab.js`.
- `fix/a-1514-dashboard-clicks-and-lists`: `dashboard/assets/app.js` (rebuild after the merge, never hand-merge).

## Alternatives and non-goals

- Chosen: remove; splitting and stopping use what exists. Auto look and the picture agent went with #1228.

## Design probe

Uncovered: a screen story without an `After:` picture gets no pictures step: Not included
General form: the removed-keys table; one word list for the cap; one place where "waits for a look" is read
Wins: no story stuck on a switched-off look; less code at once
Cost: one part, one CI run, two pictures
Changeability: removed keys are rows; answers are one list; the step is one row
Loop: a screen merge with the step off opens it; `look-shown` closes it; `trickster next` names it

## Rollout

- A new copy reads an old file or branch: `dropOld` drops the keys.
- An old pinned copy reads a repaired file, and skips the new fact kind (not tried).
- No format number change, no migration step.
- Undo: revert the merge.

## Contract

- Changed: `story answer` on a cap takes `more|accept`, as does `/api/stories/<id>/answer`; needs `answers` has two; `story look-shown` with the step off; not-doing with a cap question open.
- Removed config keys: `dashboard.theme`, `dashboard.wip`, `dashboard.stageHints`.
- New: fact kind `pictures-sent`; the pictures line in `trickster next`.
- Kept: `autoMerge`, `ui.*`, the Look OK hold, old facts, the merge output.

## Test plan

Journey cap (`test/story/guardrails-answers.test.js`):
  1. `more` and `accept` → effects as today
  2. Refused: `split`, `drop: x` → the refusal line, question open, no gh call
  3. a story with an old `split` ruling → its round count unchanged
  4. an old page posts `split` or `drop: x` to `/api/stories/<id>/answer` (`test/dashboard/dashboard-needs.test.js`) → as 2 (value 1)
  5. night run, `split` or `drop` with `--unattended` (`test/story/gaps-run-22-12-unattended.test.js`) → as 2; no forced `approved`, the night's one answer unused (value 1)
  6. `split` before the update, PR open at the same head → the old forced `approved` still lets it merge (value 9)
Journey stop (`test/story/guardrails-answers.test.js`):
  1. question open, `story end <id> dropped --why` → ended, question closed with no ruling, no gh call
  2. question open, the window's close → the same; another open step → button disabled
  3. the close question (`test/story/guardrails-stop.test.js`) → names the open pull request; none without one, merged or closed (value 12)
Journey look-off (`test/story/story-look-shown.test.js`):
  1. step off, `look-shown` before the merge → refused, no fact
  2. merged by `trickster merge`, by the watcher, `recap: ask` → `next` names the pictures
  3. `look-shown` → one `pictures-sent`, the line is gone
  4. no `After:` picture, step on, or a merge from before the first read → no line
Journey freed (`test/story/story-look-shown.test.js`):
  1. a story waiting for a look, step turned off → not at look, no needs line, not in `needs you`, auto-merge may start
Journey old-keys (`test/unit/screen-removal.test.js`):
  1. the three keys → loads; update removes each and names it; a second run changes nothing
Rules (unit tests):
- the new row opens and closes on its facts (`test/unit/workflow-map-events.test.js`)
- no text under `rules/`, `skills/` or the two hooks asks for a look without naming `ui.lookStep` (`test/docs/ui-rules.test.js`)

Test files: `test/story/guardrails-answers.test.js`, `test/story/story-look-shown.test.js`, `test/unit/screen-removal.test.js`, `test/unit/workflow-map-events.test.js`, `test/docs/ui-rules.test.js`, `test/dashboard/dashboard-needs.test.js`, `test/story/gaps-run-22-12-unattended.test.js`

## Critique

Critic: spec-reviewer at 09ec004ec, 6 findings
- 1: the picture line was printed where nobody reads it → Spec value 10
- 2: a waiting story stayed stuck with the step off → Spec value 11
- 3: stopping needed a false answer and was lost on the dashboard → Spec value 7
- 4: three wrong rows in Old tests → Spec value 5
- 5: places missing from Touches → Spec value 4
- 6: notice is one joined line; a clone cannot set the keys → Spec value 8
Owner: agreed 02-01, values f4a96b76, main aade011d4

## Status

- Critic findings taken; no test run.
- tests first: bf62da0b5
