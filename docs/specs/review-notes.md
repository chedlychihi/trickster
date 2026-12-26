<!-- template: spec v4 -->
# What an agent hands over is not lost (story #1386, with #1383)

Feature: a reviewer's hand-back is kept for the next review, and a builder's end check does not stop on its own unsent fact.
Goal: a second review starts from the first one's findings, and a small fix passes its end check in one run.
Concepts: problem lost handoff, ordering deadlock; design persisted artifact; implementation lifecycle hook; code `handBack`, `inspectFeatureTests`
What it is: What a reviewer hands back is saved for the next one, and a builder is not stopped by its own unsent report.
Why: Claude Code mostly refuses a reviewer's Write of its notes, and a builder's end check asks for a fact only its last report records.
How it works for you: The next reviewer is told where the earlier notes are, and a builder that wrote its own tests finishes in one go.
What changes: Second reviews check what was found, and nobody starts the end check again by hand.
Who: every review, and every builder that writes its own tests first.
Use case: a builder's end check stops on the `tests-written` fact that its own hand-back would record.
Not included: a command or flag for notes; a new way to record a verdict; any change to what ship or merge ask.
Open questions: none.
Threat model: a sloppy agent, not an attacker; bug classes: a gate that passes without the fact, a secret saved in notes, stale notes taken for this branch's.
## Use cases
- A reviewer or critic whose Write is refused still leaves its findings → Spec value 1
- A second reviewer wants to check exactly what the first one found → Spec value 2
- A builder that wrote its own tests wants a green end check before it reports → Spec value 3
- A builder reports built and forgets the tests line → Spec value 4
## User journeys
First and daily:
- 1. a reviewer hands back CHANGES 2. the next reviewer of that role starts and is told the file → test: notes
- 1. a builder commits tests, then code 2. its end check is green and names the fact to come 3. its report records it → test: fact to come
Failure and recovery: the save fails → the verdict and the stop go on as today → test: notes
Another person or machine: none: same as First and daily above
Leaving and off: none: no setting, the files stay like other hand-offs
## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Reviewer and critic notes survive | 2 |
| B | The end check waits for the builder's report | 2 |
## Checked today
Code read at `71613d839`, 26-12; neither find was run again.

| Find | Today | Where |
|---|---|---|
| A | the hook gets the whole report and keeps its first line, fact lines and finding lines only | `scripts/hooks/agents-entry.js` `keep` |
| A | Claude Code refused 61 Writes in two days: 52 "belongs to a different worktree", 9 "base repo checkout" (critic's count, not rechecked) | #1386 critic |
| B | no fact means `missing tests-written fact`, and `check` stops | `scripts/checks/feature-tests.js:89`, `scripts/checks/cheap-gates.js` |
| B | five builder reports since 12-12 show this stop (critic's count); a diff that fits the hotfix rule already needs no fact (#1314) | #1383, #1333 logs |
## Spec values
1. The agent hook saves the text of a reviewer's or critic's hand-back in the main checkout's hand-off folder.
   - At the hand-back that passes; an agent that stops without one: its `last_assistant_message`. Roles: `reviewersOf` and `spec-reviewer`.
   - `<story>-r<n>-<role>.md`; one file per agent, and a repeat overwrites its own. `roleOf` of `scripts/dashboard/report-results.js` still reads it.
   - First line: role, lens, verdict (`none` without one), full sha, branch, date, and whether the text came from a hand-back or a stop.
   - A stop's last message never replaces a saved hand-back, unless the harness refused that hand-back.
   - The raw input is measured first and clipped at a line end to 32,000 bytes, never refused.
   - Scrubbed before the write by `scrub()`, plus the hidden forms of #1204 once PR 707 is on main. A cleaner that fails writes no text.
   - A failed save never blocks a verdict, a hand-back or a stop.
   - The newest 3 per role and story are kept.
2. At SubagentStart a reviewer or critic is told: `Earlier notes <path>: <verdict> at <sha9>, <date>. Check whether each is fixed, then review the whole diff as usual.`
   - Only its own role and lens; none from another branch (a critic's note saved with no branch counts for its story); none from before the story's last merge or reopen; no line when the brief cannot be read.
   - A file the reviewer wrote itself (`<id>-<role>.md`, moved by `takeHandoffs`) stays. The line names it when it was written during that review (after its start, before its hand-back) and no other lens's or branch's review of that role ran over it, else the saved hand-back.
3. The end check passes `endCheck: true` (default off) to the tests-first gate. Then a missing recorded fact is not a problem when:
   - the story is not on the full chain (`fullChain`, `scripts/story/cards.js`);
   - the missing fact is the only cause; the "counts as a fix" heading line does not count (#1333 and #1285 are chores).
   - It prints: `#<id>: tests-written not recorded yet; your report must end with fact: tests-written branch=<b> commit=<sha> failing=<n>; ship asks for it`.
4. A hand-back that says built, with no stored and no reported `tests-written` fact where one is needed, is asked for the line once.
## Touches
**Files and callers**: `scripts/hooks/agents-status.js` (`handBack`, `begin`, `stopped`); `scripts/hooks/agents-entry.js` (`keep`, caller `handBack`); `scripts/story/handoffs.js` (the saver and lookup); `scripts/checks/cheap-gates.js` (`cheapGates`: `check.js`, `end-check.js`, `check-github.js`, `ship.js`); `scripts/checks/feature-tests.js` (`inspectFeatureTests`, also `merge.js` and `run`, unchanged); `scripts/hooks/fact-refusals.js` (`judge`, caller `handBack`); `rules/agent-reports.md`; `docs/changes/1386-review-notes.md`.
**Gone or changed**: changed `function handBack` (A, B); changed `function cheapGates` (B)
**Old tests**: keep all: `test/story/fact-recording.test.js`, `test/unit/builder-end-check.test.js`, `test/unit/builder-end-check-hook.test.js`, `test/unit/tests-first-test-only.test.js`, `test/story/story-facts-by-check.test.js`, `test/ship/hotfix.test.js`.
**Lanes**: those the files select; the new tests fall under `test/story/**` and `test/unit/**`.
**Build items**: 4: the save; the start line; the end check; the ask once.
**In flight**: PR 704 (`agents-status.js`, `agents-entry.js`, `fact-refusals.js`, `rules/agent-reports.md`) and PR 707 (`agents-status.js`, `secrets.js`); this story is built after both (`gh pr list`, 26-12).
## Alternatives and non-goals
- Rejected: `verdict --notes` and a `handoff notes` command. Every agent would have to learn and run it, and the hook already holds the text.
- Rejected: the builder records the fact mid-run (agents never write facts), and asking whether a builder is running: the `endCheck` flag says who asks, and needs no running list.
## Design probe
Uncovered: an agent that dies before any report; details it could not write anywhere and left out of its report → Not included.
General form: one saver for the hand-back of any agent; another role is one entry in its role list.
Wins: second reviews stop searching again; the end check is not run twice.
Cost: one small file per review, three at most per role and story.
Changeability: the saver holds name, limit and count; `cheapGates` holds the one exemption.
Loop: a hand-back opens it; the next review of that role reads it; the reviewer's start line is where a missing file shows.
## Rollout
No config or state format change. An older pinned copy saves nothing and refuses as today. The SubagentStart text is not tried in trickster. Undo: revert.
## Contract
- New: the saved file, the start line, the end check's "not recorded yet" line, the one ask for the tests line.
- Kept: verdict command, facts and refusals; who records the fact; `missing tests-written fact` in ship, merge, CI, `story check-tests` and every other `check`.

| No weaker gate, proven by test | Result |
|---|---|
| ship's own call, and merge, with the commit but no fact | refused |
| `check` that is not the end check (`--light`, no story) | red (`--lane` skips the gates, unchanged) |
| end check on the full chain, with no qualifying commit, or with a fact naming a wrong commit | red |
## Test plan
Journey notes (test/story/review-notes.test.js):
  1. a reviewer's hand-back → one file, first line right; a repeat overwrites it
  2. the next start of that role is told the path; another role, lens or branch, or after a reopen, nothing
  3. a planted token → `[redacted]`; a 40,000-byte report → clipped and saved
  4. a stop without a hand-back saves the last message; an unwritable folder changes no verdict or exit; a fourth review → three files
Journey fact to come (test/unit/end-check-tests-fact.test.js):
  1. the commit, no fact → the end check is green and prints the line; a chore too
  2. Refused: each row of the Contract table, ship's call included
  3. built without the line → asked once, then passes the hand-back
Test files: `test/story/review-notes.test.js`, `test/unit/end-check-tests-fact.test.js`
## Critique
Critic: spec-reviewer 26-12 at 23f0ef81, 8 findings
- 1 taken: no flag or subcommand; the hook saves the hand-back.
- 2 taken: `Why:` names Claude Code's refused Write, not the deleted copy.
- 3 taken: the save scrubs, clips, never refuses and never blocks.
- 4 taken: the start line is bounded by role, branch, merge and reopen, and says which file wins.
- 5 taken: an explicit `endCheck` flag, default off, on every end-check route.
- 6 taken: the running-builder condition is replaced by the full-chain test.
- 7 taken: the "counts as a fix" heading line is ignored; "four a night" is now five reports since 12-12.
- 8 taken: a built report without the tests line is asked for it once.
Owner: recommended answers, unattended 26-12, values e0db7dc6, main 71613d839
## Status
Drafted and criticised 26-12, not agreed (unattended night run, recommended answers). Tests first: a6dfa5151. Built 26-12.
