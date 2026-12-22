<!-- template: spec v4 -->
# A board that keeps itself true (#1151)

Feature: a hook's own question closes when it is settled, a board check proposes which open stories to keep, shrink or close, and a reviewer's small finding (a low) is decided before the merge.
Done when: A merge leaves no hook question and no undecided low; the board check proposes keep, shrink or close with proof.
Targets: none (no screen changes).
Threat model: a sloppy agent, never a hostile one. Bug classes: a story proposed as finished on weak proof, story or PR text read as an order, a quote or path that escapes the check, an agent or second clone applying what the owner decides, a stale answer over a changed story, a round-cap finding lost, a low forgotten, a risk dropped.

## Goal

| Today | After |
|---|---|
| Of 98 open stories, 17 are finished or double and 32 partly done | A check before each next plan proposes keep, shrink or close |
| "No verdict" and "Round cap" questions stay open after the merge | The merge closes them, their findings are filed first |
| 442 lows are open on punch lists, none was ever closed | Each low is fixed, dropped or a story before the merge |

## What exists and is reused

- Triage pass (`triage-pass.js`, `triage-proofs.js`, `triage-state.js`): pack, `check`, rounds of 20, fingerprint, one undo; the board check is a second pile.
- `verdict-lows.js` `fileLows`: value 3 only, no line twice.
- `review-refusal.js` `reviews`: what a merge still needs, one list for merge and train.

## Measured, 22-12
- 118 stories judged by hand; 20 were already Done, 5 of them with an open "No verdict" question.
- Values 4 and 5 on the 98 open ones: 3 right (#1122, #1123, #1071), 0 wrong.
- A merged code PR with the story in its branch or title: 2 right, 6 wrong. Another open story's spec: 3 right, 1 wrong. Evidence only.
- Rules were chosen on this same data; the build recounts.

## Use cases
- A verdict arrives after the hook asked for it → Spec value 1
- A story merges with a hook question still open → Spec value 2
- A merge overtakes a round cap with open findings → Spec value 3
- A story was built inside its main story's PR → Spec value 4
- The same idea was filed twice → Spec value 5
- A PR names a story it did not finish → Spec value 6
- A story is partly done → Spec value 9
- An agent wrongly claims something is built → Spec value 8
- The owner is away or has triage off → Spec value 11
- A story was closed wrongly → Spec value 10
- A review approves with small findings → Spec value 12
- A small finding is a real risk → Spec value 13
- Small fixes start round after round → Spec value 14
- Nobody decided a finding → Spec value 15
- An old punch list remains → Spec value 16

## User journeys
First and daily: the check packs a group, an agent reads it, the owner says yes to the proposals. → test: board-check
Failure and recovery: a quote not on the base means keep; a wrong close is undone; an undecided low stops the merge. → test: board-check-proof, board-check-undo, low-gate
Another person or machine: a story changed in between is dropped and named; an agent is refused. → test: board-check-undo, lows
Leaving and off: `triage: off`. → test: board-check-modes

## Spec values

Hook questions that close themselves
1. A recorded verdict of the same role, APPROVED or CHANGES, closes that role's open "No verdict" question and its needs-you line. The log says which verdict. Another role's question stays.
2. A merge of the story's own PR closes the questions the hook wrote on that story before the merge, with the note `closed by the merge of PR #<n>`. It records no ruling, verdict or approval.
   - Never on a reopened story, and never a question asked after the merge.
   - It happens before the merge's log entries are written, so "Step home" does not name these questions.
   - A merge outside the gate closes them too; for "No verdict" the note adds `no verdict was recorded`.
   - A part's PR closes only that part's questions, not the main story's.
   - `trickster story orchestrate --fix` does the same for stories merged before this. A question or task by a person or agent stays, as today.
3. Open findings of a round cap are filed first, one line each on the punch list of the story's track, never as separate stories. If filing fails, the question stays open and is named. A second run files nothing twice.

The board check
4. Listed first, "built with its main story": the part's main story has a linked, merged PR that changed a file outside `docs/` and the version files; that PR's text names the part's id, not only behind `Fix`, `Close` or `Resolve`; no later merge reverts it; the part has no open step, running agent, hold, open PR or reopening.
5. Listed first, "twin": word for word the same title or first details sentence as a Done story with a merged code PR. Punch lists, session-problem lists and parts of one main are not compared.
6. Everything else is evidence, never a reason to close: a merged PR whose branch, title or text names the story, another open story's spec that names it, its age.
7. `trickster story triage pack --board` packs up to `checkStories` stories (work-profile knob, 1 to 50, default 10), listed ones first, then those with evidence, then the oldest; it says how many wait. Done, running and held stories and hand-kept lists are never packed. A story answered before is packed again only when it or its evidence changed: its fingerprint is kept in the pass's own `triage-pass.json`.
8. The pass's agent reads the code and answers `keep`, `duplicate`, `close` or `shrink`. Each "done" claim gives a tracked file and an exact line of it; `triage check` looks it up on the base, else the answer is `keep`. The line proves that the code exists, the owner decides whether it is enough.
9. `shrink` writes what is done, with proof, and what is left (1 to 5 lines) to the log. "Done when" is set to those lines only when it is empty. Title and details keep the user's words.
10. The proposals come in the triage round that exists: 20 a round, all, all but, or none. Nothing is closed or shrunk without that yes, at night too. `triage undo` takes back the last round, `story reopen` a later one.
11. The check runs unasked before the next plan is drafted and at Batch done, and on "check the board". With `triage: off` it does not run. With `ask` it runs as with `on`: every proposal is asked anyway. In Away nothing is packed or written; the return report counts what waits, as the pass does today.

Small findings are decided at once
12. `trickster verdict` keeps each low in its own verdict fact, numbered per story, and prints how to answer it; no note is made. `--risk "<file>: <text>"` is a low that can lose data or let a gate be passed. The same file and text again is the same low.
13. The main conversation answers with `trickster story low <id>.<n> "<answer>"`; a subagent is refused.
   - `fix`: done when a later commit of the branch changes the low's file. Reported again after that: undecided again.
   - `drop: <reason>`: refused for a risk.
   - `story`: one accepted story in the same track, never two. A risk that is not fixed here is always one.
14. `fix` joins the running fix round (open CHANGES or a red check). With none running it opens a small round, at most `lowRounds` per story (work-profile knob, 0 to 2, default 1, at night too), never on the risky route; else `fix` is refused: drop it or make a story. A risk may always be fixed.
15. A merge (single, train, auto) waits while a low is undecided or its fix is not done, and names each with its command, at night too. No default answer: the main conversation decides, so nobody has to be awake; an automatic drop would forget silently. After a merge outside the gate `story status` names its lows until each is dropped or a story.
16. Punch lists get no new lows: `story log <list> --kind note` is refused for everyone, triage neither packs nor counts notes. Two writers stay: value 3, and the slow and flaky tests of `trickster check` (`tests.onFinding`). `story show` still prints a list; resolving it clears it.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Hook questions close themselves | 2 |
| B | A small attended board check | 3 |
| C | Small findings are decided at once | 3 |

One branch, one PR:
- A1 the verdict closes it (1) · A2 the merge and `--fix` close it, findings filed first (2, 3)
- B1 the pile and its evidence (4, 5, 6, 7) · B2 `shrink`, the quoted line (8, 9) · B3 modes, moments, skill texts (10, 11)
- C1 lows and answers (12, 13) · C2 round rule, the merge waits (14, 15) · C3 punch-list code and texts go (16)

## Touches
**Files and callers**:
- A: `scripts/story/round-cap.js`, `scripts/hooks/agent-gates.js`, `scripts/story/sync.js` (`applyFact`, before `mergeEntries`), `scripts/story/store.js`, `scripts/story/verdict-lows.js`, `scripts/story/orchestrate.js`
- B: new `scripts/story/board-check.js`; `scripts/story/triage-proofs.js`, `scripts/story/triage-pass.js`, `scripts/story/triage-state.js`, `scripts/story/call-log.js`, `scripts/story/batch.js`, `scripts/lib/config-work.js`, `skills/triage/SKILL.md`, `skills/orchestrate/batch.md`
- C: new `scripts/story/lows.js`; `scripts/story/verdict.js`, `scripts/story/verdict-record.js`, `scripts/story/facts.js`, `scripts/story/cli-more.js`, `scripts/story/cli-inbox.js`, `scripts/story/status.js`, `scripts/ship/review-refusal.js`, `scripts/hooks/fact-guard.js`, `rules/review-buckets.md`, `rules/agent-reports.md`, the three reviewer agents, `skills/orchestrate/notice.md`, `skills/feature-build/SKILL.md`, `docs/rules/team-playbook.md`
- Deleted (C3): in `scripts/story/list-notes.js` the pack, proof, apply and undo of notes and `story notes`; the note branches of the triage files; `punchText` in `scripts/story/handoffs.js`; both punch-note refusals in `fact-guard.js`. Stays: `isPunch`, `notesOf`, `openNotes`, `showText`, `punchList`
- Note: new `docs/changes/1151-board-keeps-itself.md`

**Old tests**: `test/ship/dropped-verdicts.test.js`, `test/story/triage-pass.test.js`, `test/story/triage-proofs.test.js`, `test/unit/triage-caller.test.js`, `test/unit/triage-extra.test.js`, `test/unit/triage-rules.test.js`, `test/helpers/triage-pass.js`, `test/story/verdict-lows.test.js`, `test/story/list-notes.test.js`, `test/unit/list-notes-rules.test.js`, `test/unit/loosen-reviewers.test.js`, `test/story/phase4-orchestration.test.js`, `test/unit/work-profiles.test.js`, `test/unit/story-management-skills.test.js`, `test/docs/orchestrate-skill.test.js`; deleted: `test/story/list-notes-batch.test.js`, `test/story/list-notes-guards.test.js`
**Lanes**: story, ship, merge, unit, docs
**Build items**: 8
**Route**: risky (hooks, review state, merge gate): security review
**In flight**:
- #1172 lands first: `round-cap.js`, `call-log.js`, `batch.js`, `verdict.js`, `batch.md`, `review-buckets.md`, the reviewer agents.
- #934: `call-log.js`, `batch.md`, `notice.md`. #1096: `status.js`. #1175 part D: `config-work.js`.

## Alternatives and non-goals
- Unattended closing: finds 3 of 17. Declined.
- Not included: the next plan (#1169), cause matching (#852), the 442 old notes (cleared by hand).

## Design probe
Uncovered: a Done story whose problem comes back: Not included.
General form: one pass, one proof check, one undo for every way a story leaves the board.
Wins: leftovers stop at the source.
Cost: 9 groups of 10 stories at first; at most `lowRounds` small rounds per story.
Changeability: a new listing rule is one entry in `board-check.js`.

## Rollout
- No config FORMAT change: two optional knobs with defaults. Older copies ignore the new fields; older verdicts have no lows to decide.
- Undo: `triage: off`; parts A and C by reverting.

## Contract
- New: `triage pack --board`, the exit `shrink`, `story low`, `--risk`, the knobs `checkStories` and `lowRounds`, the note of value 2.
- Gone: `docs/specs/triage-pass.md` values 10 and 11, the hand-off's note count.
- Kept: `story sweep`, the pass without `--board`, other hook refusal bytes, the round count, the owner's round-cap answer.

## Test plan
Journey hook-questions (`test/story/hook-questions.test.js`):
  1. A reviewer stops twice, then records a verdict → its question and needs-you line are gone; another role's stays
  2. The PR merges with both open → findings filed, both closed with the note, not in "Step home", no approval recorded
  3. A merge outside the gate → closed, the note says so
  4. A part's PR merges → the main story's question stays, as do a reopened story's, a later one, a person's step
  5. Filing fails → the question stays and is named; `orchestrate --fix` run twice → one line per finding
Journey board-check (`test/story/board-check.test.js`):
  1. `triage pack --board` with a built part, a twin and twelve open stories → those two first, the knob's number packed, the rest counted
  2. Apply after the yes → stories carry reason and proof; a filled "Done when", title and details unchanged; a second pack → only changed ones
Journey board-check-proof (same file):
  1. A quote not on the base, an untracked file, a path outside the repository → keep
Journey board-check-undo (same file):
  1. Undo and reopen → the story is back
  2. An agent packs or applies → refused; a story changed after the pack → dropped and named
Journey board-check-modes (same file): `off` → no pack; `ask` → as `on`; Away → nothing written, the count in the report
Journey lows (`test/story/lows.test.js`):
  1. APPROVED with two lows and a risk → numbered, no list made; the same low again → no new number
  2. Each answer; `story` twice → one story; `drop` of a risk, a drop without a reason, a subagent → refused
  3. `fix`: open CHANGES → joins; none running → one round, the second refused; risky route → refused, a risk passes; `lowRounds` 0 → refused
  4. A note on a punch list → refused; triage packs none
Journey low-gate (`test/merge/low-gate.test.js`):
  1. Undecided → merge and train refuse and name it, at night too; answered → merges; `fix` without a commit on its file → refused
  2. Merged on GitHub → status names it until answered
Rules (unit tests): `test/unit/board-check-rules.test.js` with `test/fixtures/board-check-22-12.json`: #1122, #1123 and #1071 are listed first, no `keep` or `shrink` story is. Never listed first:
  - part A of a multi-PR story without steps; a part whose PR was reverted; a PR of only docs or version files
  - `Fix #12` that means a GitHub issue; a branch without an id; an `ABC-20` branch
  - a merge-train title naming several PRs; `fix/a-20-…` while story 20 is other work

## Critique
Critic: spec-reviewer 22-12 at 5a05c5d5, 8 findings.
- The merge closes too much, loses findings, "Step home" → Spec values 2, 3
- A PR naming a story is weak proof, seven cases → Spec values 4, 6, unit rules
- The check is too big → Spec values 7, 10; cause matching → out (#852)
- "Done when" overwritten; `off`, `ask`, Away undefined → Spec values 9, 11
- Part C, first version: 23 rounds, real notes stuck, risks closable → Spec values 12 to 16, no critic yet
Owner: recommended answers, unattended 22-12, values 6f1ca11d, main a1858c810

## Status
Part C rewritten 22-12, not built. Next: a critic for part C.
