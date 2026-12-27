<!-- template: spec v4 -->
# Missing cases are found before the code, not in the review (#1424)

Feature: the builder's read lists the missing cases, and they become failing tests first.
Targets: none (no screen changes).
Goal: more stories pass their first card review.
Concepts: problem escaped case; design shift left, edge-case analysis; implementation hand-off file; code the `Pass: builder` read
What it is: the second reader of a plan also names the cases no test covers, so you get fewer second review rounds.
Why: tests come from the spec's examples only, and the card reviewer is the first to try other cases, after the build.
How it works for you: nothing to do; on big or risky work the cases reach the tests before any code.
What changes: a case is found while it is cheap.
Who: every story that gets the builder read (risky, or over 3 build items).
Use case: a builder's tests pass, and the first card review finds a case no test named.
Reuse: extends the `Pass: builder` paragraph (`agents/spec-reviewer.md`), its `<job>-spec-reviewer-builder.md` hand-off, `agents/test-writer.md` step 1 and skill `feature-build` step 3. No new step, agent, setting or code.
Not included:
- A change to when the read runs: small and tiny stories get no cases.
- A hook or gate that checks the cases, and a new number on a screen.
- Code: `trickster next` and `story handoff show` name no reader's file, so the text does.

| Measured since 22-12 (counted by the main conversation from `.trickster/facts.jsonl`, not re-run here) | First card review passed |
|---|---|
| Claude builders | 38 of 117 |
| Codex | 2 of 10 |
| All | 40 of 127 |

## Use cases
- A builder wants edge cases as tests on big or risky work → Spec value 1
- A test-writer wants a clear case without another round when a Spec value already decides it → Spec value 2
- The owner wants to be asked when a case changes what was agreed → Spec value 3
- The owner wants a simpler design named when the cases never end → Spec value 4

## User journeys
First and daily:
- 1. The builder read lists cases. 2. The tests-first writer turns them into failing tests and says so per case. → test: cases-to-tests
Failure and recovery: a case that no longer fits the spec is reported "not written: why"; no file means today's way.
Another person or machine: none: the hand-off stays on one PC, as every hand-off does.
Leaving and off: none: `refinement: never` stops the offer, as today.

## Spec values
As agreed in chat (job card on #1424):
1. The builder read also reads the committed spec, its Test plan and the code with its callers, and gives missing cases. Each: exact input or state, what should happen, why the planned tests would stay green, the test file. Normal use only, likeliest first, at most 8 together with the other findings.
2. A case inside an agreed Spec value goes straight from the reader's hand-off into the tests: no new step, no extra spec commit.
3. A case that changes or adds a value goes back as a finding, as today.
4. When a list or a "sure" answer can never be complete, the reader says so and names the simpler design instead of more cases.
5. The test-writer's report says for each case: test written, or why not.

## The texts
| File | It says (in existing lines, no new line) |
|---|---|
| `agents/spec-reviewer.md`, `Pass: builder` | Besides guess, build differently, split: missing cases (value 1). Shapes to try: another input shape, another caller, a mark or state that outlives its use, a real-sized file, a retry or a second one at once. |
| same paragraph | A case inside a value names that value's number and goes under `## Cases (<spec path> at <sha>)`; it is no finding, gets no `## Critique` line and is not in `findings=`. Any other case is a finding. Value 4. |
| same paragraph | The hand-off is written in the main checkout's `<handoff-dir>` (first line of `git worktree list`), so another worktree finds it. |
| `agents/test-writer.md`, step 1 | Read `<id>-spec-reviewer-builder.md` there when it exists. Each case under `## Cases` for this spec counts as a Test plan line. Its hand-off lists every case with its test or why not; the report has `Cases: <written> of <n>; <case>: <why not>`. |
| `agents/builder.md`, step 3 | Where the builder writes the tests itself, it reads the same file and reports the same line. |
| `skills/feature-build/SKILL.md`, step 3 | One sentence: the builder read also lists missing cases; those inside a value go straight into the tests, the rest are findings. |

| Limit | Today |
|---|---|
| `agents/*.md` 40 lines (`test/docs/phase4b-docs.test.js`) | `spec-reviewer.md` 39 and `builder.md` 39 by `wc -l`, so full; `test-writer.md` 36 |
| A changed doc over 6 KB may grow 400 bytes (rule `doc-templates`) | `SKILL.md` is 7.5 KB |

How we see that it works: the share of stories approved at the first card review, baseline 40 of 127. No existing number gives it (`scripts/story/first-try.js` counts the first full GitHub check). Count each story's first card-reviewer `verdict` in `.trickster/facts.jsonl`.

## Touches
**Files and callers**: the four texts above; `test/unit/refinement-round.test.js`; `docs/changes/1424-missing-cases-first.md`.
**Gone or changed**: changed `Pass: builder` (the read's output gains `## Cases`).
**Old tests**:

| Test file | Do | What |
|---|---|---|
| test/unit/refinement-round.test.js | keep, add | stay: "critic always runs first" (step 3), "work is big", "spec-reviewer with `Pass: builder`" (would guess, build differently, split, `<job>-spec-reviewer-builder.md`) |
| test/docs/gaps-23-12-texts.test.js | keep | `pass=builder` in `spec-reviewer.md` |
| test/docs/phase4b-docs.test.js | keep | line caps |

**Lanes**: those `trickster check` selects for the files above.
**Build items**: 2 (the reader's text; the writers' and skill's texts).
**In flight**:

| Story | Clash | Order |
|---|---|---|
| #1397 | same `Pass: builder` paragraph (adds `values=`); no diff to the file yet | it lands first; this merges `origin/main`, then writes |
| #1406 | `SKILL.md` step 1; this changes step 3 | either; merge `origin/main` |
| #1078 | no skill diff on its branch yet | either |

## Alternatives and non-goals
| Way | Verdict |
|---|---|
| Reader's hand-off read by the test-writer | chosen: text only |
| Main conversation writes cases into the Test plan | no: an extra spec commit |
| A new agent or hook | no: a text does it |

## Design probe
Uncovered: stories without the builder read: Not included.
General form: a reader's result that needs no decision goes to the next role through its hand-off file.
Wins: a test instead of a review round.
Cost: more reading in a read that already runs; no new start.
Changeability: the case shapes are one sentence in `agents/spec-reviewer.md`.
Loop: a builder read with cases opens it; a test or a "why not" per case closes it; the main conversation, reading a report without the `Cases:` line, notices.

## Rollout
Text only: no config or state change. Nothing weakens a gate: the critic, the tests-first gate, the reviews and the merge gate stay, and the owner is still asked about a changed value. Undo: revert.

## Contract
- New: `## Cases` in the builder read's hand-off; the `Cases:` line of the tests-first report.
- Kept: the hand-off's name, the `fact:` lines, the limit of 8, when the read runs.

## Test plan
Journey cases-to-tests (test/unit/refinement-round.test.js), text tests:
  1. `spec-reviewer.md` names missing cases: the four parts of a case, `## Cases`, a changed or added value is a finding, the never-complete answer, the main checkout.
  2. `test-writer.md` and `builder.md` name `spec-reviewer-builder.md` and the `Cases:` line.
  3. feature-build step 3 names the missing cases in the builder read.

Real use: not tried.

Test files: `test/unit/refinement-round.test.js`

## Critique
None yet: not read by a critic.

## Open questions
| Question | Recommendation |
|---|---|
| When is the share judged? | By hand at the retro after 20 stories that had a builder read. |

## Status
Spec written 27-12, not tried: no code, no test. Next: critic, the owner's yes, failing tests.
