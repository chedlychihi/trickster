<!-- template: spec -->
# Screens get simpler: old tests

Belongs to `screens-get-simpler.md`.

## Spec values

None: they are in the spec.

## Test plan

None: it is in the spec.

## Status

The old-tests table of the spec.

## Old tests

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/story/guardrails-answers.test.js` | update | `split`, `drop` cases become one refusal case | 1 |
| `test/story/guardrails-threats.test.js` | update | `drop` PR-close cases go; word list is two | 1 |
| `test/story/gaps-run-22-12-unattended.test.js` | update | loops over two words; `split`, `drop` cases go | 1 |
| `test/story/questions-round.test.js` | update | skill `questions` names two answers | 1 |
| `test/dashboard/dashboard-needs.test.js` | update | two answers | 1 |
| `test/helpers/new-board-sample.js` | update | question text | 1 |
| `test/unit/workflow-map-events.test.js` | update | the pictures row | 1 |
| `test/unit/look-ok-chat-guards.test.js` | update | its step-off case no longer expects `look-shown` to pass | 1 |
| `test/story/story-pictures.test.js` | update | the look record needs `ui.lookStep` | 1 |
| `test/story/story-look-shown.test.js` | update | step off: refusal, pictures row, freed story | 1 |
| `test/unit/screen-removal.test.js` | update | gets the dashboard keys case | 1 |
| `test/dashboard/dashboard-part1.test.js` | drop | theme is gone | 1 |
| `test/dashboard/new-config-rules.test.js` | update | `wip`, `stageHints`, theme rules go; palette stays | 1 |
| `test/dashboard/new-base.test.js` | update | no project theme | 1 |
| `test/dashboard/board-columns.test.js` | update | no limit cases | 1 |
| `test/unit/story-management-rules.test.js` | update | no `dashboard.wip` | 1 |
| `test/helpers/new-api-sample.js` | update | no `dashboard.wip` | 1 |
| `test/docs/phase4b-docs.test.js` | keep | names the command only | 1 |
| `test/helpers/look-ok-chat.js` | keep | step on by default | 1 |
| `test/story/story-caller-verbs.test.js` | keep | refused before the step is read | 1 |
| `test/story/story-facts-by-tool.test.js` | keep | refused before the step is read | 1 |
| `test/story/try-out.test.js` | keep | `look-shown` only with the step on | 1 |
| `test/install/fast-hooks-words.test.js` | keep | step on | 1 |
| `test/merge/design-gate.test.js` | keep | its step-off case calls no `look-shown` | 1 |
| `test/merge/look-ok-stale-merge.test.js` | keep | step on | 1 |
| `test/unit/chat-sender.test.js` | keep | step on | 1 |
| `test/unit/look-ok-chat-words.test.js` | keep | step on | 1 |
| `test/unit/look-ok-chat.test.js` | keep | step on | 1 |
| `test/unit/offers.test.js` | keep | its step-off case calls no `look-shown` | 1 |

## Points moved into the story

| Point | Verdict |
|---|---|
| Round-cap `split`, `drop` and their buttons | in |
| `dashboard.theme`, `wip`, `stageHints` (`screens.md`) | in |
| `screen-work.md` Agreed to go | already out: the list is gone |
| `autoLook` in `switches.js` | not in: keeps a saved answer readable |
| `screens-checker` in `config-work.js` | not in: lets old configs load |
| `look-standing` in `facts.js` and its readers | not in: old facts stay readable |
| Look step off, no look asked (28-12) | in |
| #1510 drag and reload; #1364 temporary home | already built (`browser-steps.js`, `browser.js`) |
| #1510 zoom | not in: no freeze shown that `--width` misses |
| #1323 element boxes, #1332 other targets on a card, #1043 a screenshot lane | not in: `shoot.js measure` gives values; drawing time; this repo's config |
