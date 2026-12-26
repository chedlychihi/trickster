<!-- template: spec v4 -->
# What an agent hands over is not lost (story #1386, with #1383)

Feature: a reviewer's notes are kept for the next review, and a builder's end check counts its own tests-first commit.
Goal: a second review starts from the first one's notes, and a small fix passes its end check in one run.
Concepts: problem lost handoff, ordering deadlock; design persisted artifact; implementation CLI file argument; code `handoffDir`, `inspectFeatureTests`
What it is: Reviewers hand their notes to a command that keeps them, and builders are not stopped by their own unsent report.
Why: A reviewer's copy is deleted with its notes, and a builder's end check asks for a fact that only its last report records.
How it works for you: The next reviewer is given the notes file, and a builder that wrote its own tests finishes in one go.
What changes: Second reviews check exactly what was found, and the end check is not started a second time by hand.
Part of: none
Who: every review, and every builder that writes its own tests first.
Use case: a builder's end check stops on the `tests-written` fact that its own hand-back would record.
Not included: a new way to record a verdict; any change to what ship or merge ask; removing old notes files.
Open questions: none.
Threat model: a sloppy agent, not an attacker; bug classes: a gate that passes without the fact, a secret saved in notes, notes of one role shown to another.
## Use cases
- A reviewer in a deleted copy wants its notes kept when it gives its verdict → Spec value 1
- A critic, or a reviewer that is BLOCKED, has notes and no verdict → Spec value 2
- A second reviewer wants to check exactly what the first one found → Spec value 3
- A builder that wrote its own tests wants a green end check before it reports → Spec value 4
## User journeys
First and daily:
- 1. a reviewer says CHANGES with its notes file 2. the next reviewer of that role starts and reads the named file → test: notes
- 1. a builder commits tests, then code 2. its end check is green and names the fact to come 3. its report records it → test: fact to come
Failure and recovery: notes missing or too big → nothing recorded, the reviewer runs the command again → test: notes
Another person or machine: none: same as First and daily above
Leaving and off: none: no setting, without `--notes` the verdict is as today
## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Reviewer and critic notes survive | 3 |
| B | The end check counts the builder's own commit | 1 |
## Checked today
Code read at `71613d839`, 26-12; neither find was run again.

| Find | Today | Where |
|---|---|---|
| A | `verdict` takes no notes; an unknown flag is refused | `scripts/story/verdict.js` `FLAGS`, `main` |
| A | a later review's start names the earlier classes only, and that line goes to the caller, not the reviewer | `scripts/hooks/agents-status.js` `start`, `say` |
| A | Claude Code refuses Write on the main checkout from a worktree session (seen about ten times, not tried here) | #1386 log |
| B | no fact means `missing tests-written fact`, and `check` stops | `scripts/checks/feature-tests.js:89`, `scripts/checks/cheap-gates.js` |
| B | the builder's fact is recorded from its report's last lines | `agents/builder.md` step 3, `scripts/story/fact-lines.js` |
| B | a diff that fits the hotfix rule already needs no fact (#1314), so only a larger one stops | `feature-tests.js` `inspectFeatureTests` |
| B | a builder ended `DONE_WITH_CONCERNS` on this, with nothing pushed | #1333 log, 26-12 08:42 |
## Spec values
1. `trickster verdict … --notes <file|->` saves the text of the file, or of stdin, beside the verdict.
   - Saved as `<handoff-dir>/<id>-<role>-notes-r<n>.md` (a lens review: `<role>-<lens>`) in the main checkout; `n` is the next free number, never overwritten.
   - Secrets are removed by `scrub()` of `scripts/checks/secrets.js`; 32,000 bytes at most.
   - Missing, empty or too big: refused before anything is recorded, naming the reason.
   - Saved after the verdict is recorded; a failed save warns and keeps the verdict; a repeated command adds no second file for the same text.
   - A CHANGES without `--notes` prints one line: no notes saved for the next round.
2. `trickster story handoff notes <id> --as <role> --notes <file|->` saves the same way, records no fact and no verdict: for the critic and a BLOCKED reviewer.
3. A reviewer that starts is told, itself, the newest notes file of its own role (and lens) on its story: at SubagentStart, never another role's notes.
4. In the end check only (`isEndCheck`, `scripts/lanes/end-check.js`), a missing `tests-written` fact is not a problem when all of these hold:
   - a builder of this story is in the running list and not stopped;
   - the story is not on the risky route;
   - the branch has a qualifying `Tests first:` commit, and it is the only thing missing.
   - It prints: `#<id>: tests-written not recorded yet, counting <sha9> "<subject>"; your report must end with fact: tests-written branch=<b> commit=<sha> failing=<n>; ship asks for it`.
## Touches
**Files and callers**: `scripts/story/verdict.js` (`main`, caller `bin/trickster.js`); `scripts/story/handoffs.js` (the saver and the newest-file lookup); `scripts/story/cli-more.js` (`handoff`); `scripts/hooks/agents-status.js` (`begin`); `scripts/checks/cheap-gates.js` (`cheapGates`: callers `check.js`, `end-check.js`, `check-github.js`, `ship.js`); `scripts/checks/feature-tests.js` (`inspectFeatureTests`, also called by `merge.js` and `run`, both unchanged); `rules/agent-reports.md` ("Verdicts"); `agents/spec-reviewer.md`; `docs/changes/1386-review-notes.md`.
**Gone or changed**: changed `trickster verdict` (A); changed `trickster story handoff` (A); changed `function cheapGates` (B)
**Old tests**: keep all: `test/story/verdict-command.test.js`, `test/story/verdict-lows.test.js`, `test/story/story-facts-by-check.test.js`, `test/ship/hotfix.test.js`, `test/unit/tests-first-test-only.test.js`, `test/unit/builder-end-check.test.js`.
**Lanes**: those the files select; the new tests fall under `test/story/**` and `test/unit/**`.
**Build items**: 4: the saver with `verdict --notes`; `handoff notes`; the start line with the two texts; the end-check count.
**In flight**: PR 704 (`rules/agent-reports.md`, `agents-status.js`) and PR 707 (`agents-status.js`, `secrets.js`); this story is built after both (`gh pr list`, 26-12).
## Alternatives and non-goals
- Rejected: the stop hook copies notes from the review copy. It needs a new report line, and the copy may already be gone.
- Rejected: the builder records the fact itself mid-run. Agents never write facts (`agents/builder.md` step 3).
- Rejected: `check` records the fact as in Light mode. It would count tests as failing that nothing ran, and ship would accept it.
## Design probe
Uncovered: notes of a reviewer that dies before its command → Not included.
General form: one saver in `handoffs.js` for any agent whose copy is deleted.
Wins: a second review reads findings instead of looking for them again; four hand-run checks a night go away.
Cost: one file per review. A wrong `n` or a large file costs nothing beyond disk.
Changeability: the saver holds the name and the limit; `cheapGates` holds the one exemption.
Loop: a CHANGES opens it; the next review of that role reads the file; the "no notes saved" line shows a verdict that left none.
## Rollout
No config or state format change. An older pinned copy refuses `--notes` as an unknown flag, so the rule text ships with the code. Undo: revert.
## Contract
- New: `verdict --notes`, `story handoff notes`, the SubagentStart notes line, the end check's "not recorded yet" line, the "no notes saved" line.
- Kept: the verdict's flags, facts and refusals; `missing tests-written fact` in ship, merge, CI, `story check-tests` and every other `check`; who records the fact.

No gate is weaker, and these tests prove it:

| Case | Result |
|---|---|
| ship, and merge, with the commit but no fact | refused |
| `check` without `--no-post --story`, or `--light`, or `--lane` | red |
| end check with no running builder of that story | red |
| end check on the risky route | red |
| end check with no qualifying commit, or a recorded fact that names a wrong commit | red |
## Test plan
Journey notes (test/story/review-notes.test.js):
  1. a reviewer's CHANGES with a notes file → one `r1` file in the main checkout, the verdict fact as today
  2. a second one, by stdin → `r2`; the next start of that role is told `r2`, another role nothing
  3. Refused: missing, empty, 32,001 bytes → no fact, no file
  4. a planted token → `[redacted]` in the file
  5. `story handoff notes` as the critic → a file, no fact
  6. Race: two saves at the same second → two files
Journey fact to come (test/unit/end-check-tests-fact.test.js):
  1. a running builder, the commit, no fact → the end check is green and prints the line
  2. Refused: each row of the Contract table, ship and merge through their own entry
Rules (unit tests): the next free number; a lens name in the file name is made safe.
Test files: `test/story/review-notes.test.js`, `test/unit/end-check-tests-fact.test.js`
## Status
Drafted 26-12, not criticised, not agreed. Tests and build not started.
