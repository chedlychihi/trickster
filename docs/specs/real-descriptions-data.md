<!-- template: spec -->
# The story window explains the story: data (#1356)

## Spec values
In `real-descriptions.md`.

## Test plan
In `real-descriptions.md`. The old tests it changes:

**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/story/spec-ready-facts.test.js` | keep | the message gains words after the matched ones | 1 |
| `test/story/real-description.test.js` | update | the three expects of "No description yet." become an empty text | 2 |
| `test/dashboard/window-read.test.js` | update | tables and lists: open "Notes for the builders" first | 2 |
| `test/dashboard/window-words.test.js` | keep | an agreed spec with no `about` still shows its Feature | 2 |
| `test/story/next-start.test.js` | update | line 132: the idea gets `--why` before it is accepted | 3 |
| `test/story/test-audit-offer.test.js` | update | line 134: the same | 3 |
| `test/story/track-todo.test.js` | update | line 36: the same | 3 |
| `put-into`, `findings`, `plan-features`, `work-router-journey`, `story-management`, `gaps-run-22-12-unattended`, `guardrails-answers`, `guardrails-threats`, `start-list`, `story-pipeline`, `story-management-skills`, `story-agent-guard` (`.test.js`) | keep | they file with `--why`, only name the command, or `accept` asks them nothing | 3 |
| `test/dashboard/plan-panel-tiles.test.js` | update | lines 128 to 135: no "without a description" drift row | 3 |

## Status
In `real-descriptions.md`.
