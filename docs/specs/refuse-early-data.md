<!-- template: spec -->
# Refuse early: the search and the old tests (#1208)

Belongs to `refuse-early.md` (#1208).

## Spec values

### What counts as a hit (value 3)

| Kind | Counts | Does not count |
|---|---|---|
| Sub-command | a whole string (`"sweep"`) as the first argument of a call or the first item of an argument array; the word right after `story` | after `.on(` or `.once(`; in a title or a comment |
| Flag | on the same line as its sub-command: `p.ok("set", "9", "--tag", …)` | the flag alone |
| Route, field, text | the exact text in backticks | a longer word that holds it |

Tried: `sweep` on the story model's branch: 22 files, all 22 changed. A plain whole-string search for `end` gives 37 files, most of them `res.on("end", …)`. A search over all 861 test files takes 0.5 s.

### Old tests

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/helpers/spec-ready.js` | update | sample spec gets the entries and the loop row | B, C |
| `test/story/ready-check.test.js` | update | samples over 3 build items get the entries | C |
| `test/unit/mechanical-end-check.test.js` | keep | silent without entries | D |
| `test/unit/work-profiles.test.js` | update | one more setting | E |
| `test/install/hook-timeouts.test.js` | update | one more shell gate | E |
| `test/docs/faster-stories-rules.test.js` | update | a moved branch: new read | F |
| `test/story/fact-refusals.test.js` | update | reports carry "Not run" | G |
| `test/unit/design-probe-lint.test.js` | update | the optional label | B |
| `test/helpers/probe-spec.js` | update | the sample gets the loop row | B |
| `test/story/story-agent-guard.test.js` | keep | the old verb stays, and the guard still refuses it | A |
| `test/story/story-pipeline.test.js` | keep | the old verb still answers with the new one | A |
| `test/helpers/parts-board.js` | update | the sample over 3 build items gets the entry | C |
| `test/merge/merge-waits.test.js` | update | the same | C |
| `test/story/gaps-run-22-12-loops.test.js` | update | reports carry "Not run" | G |
| `test/unit/lost-worktree-journey.test.js` | update | `npm test` may read the project | E |
| `test/docs/phase4b-docs.test.js` | update | one more story command | A |

### Alternatives per value

| Taken | Tune what exists | Another way | Drop it |
|---|---|---|---|
| 1: one collector, hook and command | hook lists all: brief already written | checklist in the skill: goes stale | refused one by one |
| 3, 4: list, rows per part, search | today's line: unchecked, three slipped | all affected tests on the PC: minutes | a GitHub round lost |
| 5: fixed line, asked once | free words: left out | hook lists refused calls: misses the never tried | seen only as red |
| 6: own copy, new read | `git show`: no test runs there | the builder waits: time lost | reads moving files |
| 7: refuse, the user's terminal is free | a line in the rules: broken again and again | a chat pass: new hook, guarded file, clock | the PC slows, time lost |
| 8: one row, checked | a line in the playbook only | a doctor check per part: written each time | the same gap found by the user |

### How the one list is built (value 1)

- Built as: a list function that `gateRefusal` wraps by taking the first, so its other callers print as today; a read-only `wouldTake` that `take` uses; the held fact only when the cap is the sole reason. Outside the list, each with its own gate: Away's time is up, a brief that names no story, the review gate.

### What the search cannot find (value 4)

- A word search cannot find what the spec did not name, a call built from pieces, a changed count or order, a sub-command kept in a variable. Cover: the spec-reviewer compares the entry with the Contract; listed files really run; last, GitHub.
- Nor a new requirement (an old sample lacks the word): name in the entry what old samples already hold. Nor a list of every command, skill or file that a new one must join.

## Touched files
Touches: the changed agent, skill and test files
  `agents/builder.md`
  `agents/card-reviewer.md`
  `agents/pr-shipper.md`
  `agents/security-reviewer.md`
  `agents/spec-reviewer.md`
  `agents/test-writer.md`
  `skills/orchestrate/notice.md`
  `skills/ship-a-branch/SKILL.md`
  `skills/worktree/SKILL.md`
  `test/dashboard/old-steps-aside.test.js`
  `test/docs/faster-stories-rules.test.js`
  `test/docs/phase4b-docs.test.js`
  `test/helpers/built-hook.js`
  `test/helpers/fact-refusals.js`
  `test/helpers/parts-board.js`
  `test/helpers/probe-spec.js`
  `test/install/wide-run.test.js`
  `test/merge/builder-check-github.test.js`
  `test/merge/merge-waits.test.js`
  `test/ship/review-copy.test.js`
  `test/story/fact-recording-profiles.test.js`
  `test/story/gaps-run-22-12-loops.test.js`
  `test/story/gaps-run-22-12-starts.test.js`
  `test/story/next-start.test.js`
  `test/story/old-tests-reviews.test.js`
  `test/story/old-tests.test.js`
  `test/story/ready-check.test.js`
  `test/story/start-list.test.js`
  `test/story/story-facts-by-tool.test.js`
  `test/story/story-screens.test.js`
  `test/unit/builder-end-check-hook.test.js`
  `test/unit/design-probe-lint.test.js`
  `test/unit/early-rules.test.js`
  `test/unit/early-small-gates.test.js`
  `test/unit/lane-folders.test.js`
  `test/unit/lost-worktree-journey.test.js`
  `test/unit/ready-sets-rules.test.js`
  `test/unit/work-profiles.test.js`

## Test plan

The tests and journeys are in `refuse-early.md`, `## Test plan`.

## Status

Built 23-12; state in `refuse-early.md`.
