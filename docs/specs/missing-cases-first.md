<!-- template: spec v4 -->
# Missing cases are found before the code, not in the review (#1424)

Feature: the builder's read lists the missing cases, and they become failing tests first.
Targets: none (no screen changes).
Goal: more stories pass first card review.
Concepts: problem escaped case; design shift left, edge-case analysis; implementation hand-off file; code the `Pass: builder` read
What it is: the cases no test covers are found early, so you get fewer second review rounds.
Why: tests come from the spec's examples, and the card reviewer is the first to try other cases.
How it works for you: nothing to do.
What changes: a case is found while it is cheap.
Who: every story with tests; the builder read adds more.
Use case: tests pass, and the first card review finds a case no test named.
Reuse: extends four texts and the report the hook saves (`scripts/hooks/review-notes.js`, `scripts/story/handoffs.js`).
Not included: a second read by default, a hook or gate on the cases.

First card review passed since 22-12: 4 of 33 with a builder read, 36 of 94 without (critic's count from `.trickster/facts.jsonl`, not re-run).

## Use cases
- A builder wants edge cases as tests → Spec value 1
- The owner is asked when a case changes what was agreed → Spec value 3
- A small story's cases are tried before the review → Spec value 6
- Committed tests are checked too → Spec value 7

## User journeys
First and daily:
- 1. The read lists cases. 2. The writer tests them. → test: cases-to-tests
Failure and recovery: an unclear case is a why not, no report is `Cases: no file`.
Another person or machine: none: the hand-off stays on one PC.
Leaving and off: none: `refinement: never` stops the offer only.

## Spec values
Job card on #1424 and all eight critic recommendations (unattended 27-12):
1. The builder read also reads code and callers, and gives missing cases: input or state, result, why the tests stay green, test file.
2. The cases stand under `## Cases (<spec path> at <sha>)` in the returned report; the writer reads the newest saved report with that heading.
3. A case quotes the value's words that decide its result; without them it is a finding. The writer checks that.
4. When a list or "sure" answer can never be complete, the reader names the simpler design.
5. The writer reports per case: test written, or why not. An unclear case does not stop the job.
6. Small work too, no extra agent: before the tests commit, every Spec values row and condition gets a test, and the case shapes are tried once.
7. With tests already committed, the read checks those; its cases go to a test-writer before the build.
8. Cases have their own limit of 5, beside the 8 findings; the reader names how many it left out.
9. Judged by hand after 20 stories of each kind against the baselines above (first card-reviewer `verdict` in `.trickster/facts.jsonl`).
10. This lands before #1397; the #1283 trial stands under Status.

Value 2 in the code (read, not run): the main checkout keeps the newest 3 `spec-reviewer` reports per story, with no builder mark. Three later reports remove the cases: the writer says `Cases: no file`, and the main conversation briefs a test-writer with them.

## The texts
No new line.

`agents/spec-reviewer.md`, `Pass: builder` paragraph. Replace "read the spec as its builder: what you would guess, build differently or split. Same output;" with:
```
read the spec, its Test plan and the code with its callers as its builder: what you would guess, build
differently or split, and the cases no test covers. Tests committed already: check those, not the Test plan; a test that can never pass is a finding. Same output;
```
After "ends with `pass=builder`.", same line:
```
Cases (normal use, likeliest first, at most 5, then `left out: <n> cases`) stand in full in the returned report under `## Cases (<spec path> at <sha>)`, `none` without one; no `## Critique` line, not in `findings=`. Each: exact input or state; what should happen, quoting the words of the Spec value that decide it, with its number; why the planned tests stay green; the test file. Shapes: another input shape, another caller, a state that outlives its use, a real-sized file, a retry or two at once. A case whose quoted words do not give the result, or that changes or adds a value, is a finding instead. A list that can never be complete: say so and name the simpler design.
```

In its `Report` line, after "details in the hand-off file", add:
```
; `## Cases` excepted, in full
```

`agents/test-writer.md`, step 1, at the end of the "Read the project's team playbook" line:
```
Read the newest `<id>-r*-spec-reviewer.md` in the main checkout's `<handoff-dir>` (main checkout: first line of `git worktree list`) that has `## Cases (<spec path> at …)` for this spec, or the cases in the brief; an older sha is normal. Each case counts as a Test plan line; one that is unclear, or whose quoted words do not give its result (`value <n> does not say it`), is a why not, and the job goes on. Before the commit, give every row and condition of the Spec values a test, then try the case shapes once on the function to change (another input shape, another caller, a state that outlives its use, a real-sized file, a retry or two at once): add what a value decides, report the rest. Any Spec value row, case or shape test that already passes stays, outside `failing=`. The report has `Cases: <written> of <n>; <case>: <why not>`, or `Cases: no file; <case>: <why not>` when no report has that heading and the brief has no cases.
```
In step 4, "Each fails for the missing behaviour" becomes "Each other test fails for the missing behaviour". "A Test plan line that is unclear" becomes "A line of the spec's own Test plan that is unclear".

`agents/builder.md`, step 3, third line, after "Otherwise use the test-writer's commit; none: BLOCKED.":
```
Before your own tests-first commit: test every Spec values row and condition; try once, on the function to change, another input shape or caller, a state outliving its use, a real-sized file, a retry or two at once (add what a value decides); add the cases of the newest `<handoff-dir>/<id>-r*-spec-reviewer.md` (main checkout) with `## Cases` for this spec (unclear or not in its quoted words: why not, go on). Report `Cases: <written> of <n>; <case>: <why not>` (`no file`: none has it).
```
Room (grows 285 of 400 bytes): delete step 6's sentence "A red check is a fix round, together with the findings of the reviewers that run beside it: one brief, one new head, one check and one review." and the last line "Hand-off and processes: rule `agent-reports`."

`skills/feature-build/SKILL.md`, step 3, after "until a started ux-reviewer stops.":
```
The builder read also lists `## Cases` for the tests; tests already committed, or `Cases: no file` after it listed some: `trickster:test-writer` adds them first, the cases in its brief.
```
Room (`test/docs/one-pr-per-story-texts.test.js`: at most 7467 bytes): delete step 4's "Each test fails for the missing feature, not a typo or import." and step 5's "Affected tests on the PC first, plus the final check when the work profile's `builderCheck` says so; the card names PC or GitHub.". Keep "Never the full suite or `npm test`."

## Parts
| Part | One concern | Build items |
|---|---|---|
| read | the builder read lists cases | 1 |
| writers | the writers and the skill use them | 1 |

## Touches
**Files and callers**: the four texts; `test/unit/refinement-round.test.js`; `docs/changes/1424-missing-cases-first.md`.
**Gone or changed**: changed `Pass: builder` (its report gains `## Cases`).
**Old tests**:

| Test file | Do | What |
|---|---|---|
| test/unit/refinement-round.test.js | keep, add | stay as they are |
| test/docs/one-pr-per-story-texts.test.js | keep | `SKILL.md` size |
| test/docs/phase4b-docs.test.js | keep | agents at most 40 lines |
| test/docs/spec-ready-docs.test.js | keep | its `Pass: builder` check |

**Lanes**: as `trickster check` selects.
**Build items**: 2.
**In flight**:

#1397 (same paragraph, only its spec so far): this lands first. #1406 and #1078 touch other steps of `SKILL.md`.

## Alternatives and non-goals
Chosen: the writer reads the saved report, text only. Not taken: cases written into the Test plan (an extra spec commit); a new agent or hook.

## Design probe
Uncovered: no builder read, shapes only: Spec value 6.
General form: a result that needs no decision reaches the next role through its saved report.
Wins: a test instead of a review round.
Cost: more reading and a few more tests; no new start.
Changeability: the shapes are one sentence in three agent files, held by the text test.
Loop: a read with cases opens it; a test or why not closes it; the main conversation notices a missing `Cases:` line.

## Rollout
Text only, no config or state change, no gate weakened. Undo: revert.

## Contract
New: `## Cases` in the read's report; the writer's `Cases:` line. Kept: the saved file's name, `fact:` lines, 8 findings, when the read runs.

## Test plan
Journey cases-to-tests (test/unit/refinement-round.test.js), text tests:
  1. `spec-reviewer.md`: `## Cases`, the quoted words, at most 5 with `left out:`, committed tests checked.
  2. `test-writer.md` and `builder.md`: the saved report's name, every Spec values row, the shapes, the `Cases:` line, `no file`.
  3. feature-build step 3: `## Cases` and the test-writer after committed tests.

Real use: not tried with the new text.

Test files: `test/unit/refinement-round.test.js`

## Critique
Critic: spec-reviewer 27-12 at aa1883e3a, 8 findings
- 1: no builder hand-off file exists → Spec value 2
- 2: small work gets nothing → Spec value 6
- 3: a case can change agreed behaviour → Spec value 3
- 4: a read after the tests loses the cases → Spec value 7
- 5: one unclear case stops the tests job → Spec value 5
- 6: findings can push out every case → Spec value 8
- 7: the baseline does not measure this change → Spec value 9
- 8: two stale lines → Spec value 10
Owner: recommended answers, unattended 27-12, values 9c1a44a1, main c77d41abc

## Open questions
None. Answered by the recommendation, unattended 27-12: finding 2 (small work too) and finding 6 (cases have their own limit of 5).

## Status
Built 27-12: the four texts and the change note; tests first: 9e828594f. Next: check and card review.
Trial on #1283 (job card, not re-run): eight cases in two minutes, one a committed test that cannot pass; it ran after the tests.
Texts applied to a scratch copy: `test/docs` and two related files fail only as the unchanged copy does (no `.git`).
