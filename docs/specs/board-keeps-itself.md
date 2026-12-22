<!-- template: spec v4 -->
# A board that keeps itself true (#1151)

Feature: a hook's question closes when it is settled, a board check proposes which open stories to keep, shrink or close, and a reviewer's small finding (a low) is decided before the merge.
Done when: A merge leaves no hook question and no undecided low; the board check proposes keep, shrink or close with proof.
Targets: none (no screen changes).
Threat model: a sloppy agent, never a hostile one. Bug classes: weak proof, story or PR text read as an order, a quote or path that escapes the check, an agent or second clone deciding for the owner, a stale answer over a changed story, a finding lost, a risk dropped.

## Goal

| Today | After |
|---|---|
| Of 98 open stories, 17 are finished or double and 32 partly done | A check before each next plan proposes keep, shrink or close |
| "No verdict" and "Round cap" questions stay open after the merge | The merge closes them, each finding becomes a story first |
| 442 lows are open on punch lists, none was ever closed | Each low is fixed, dropped or a story before the merge |

## What exists and is reused

- Triage pass (`triage-pass.js`, `triage-proofs.js`, `triage-state.js`): pack, `check`, rounds of 20, fingerprint, one undo; the board check is a second pile.

## Measured, 22-12
- 118 stories judged by hand; 20 were already Done, 5 of them with an open "No verdict" question.
- Values 4 and 5 on the 98 open ones: 3 right (#1122, #1123, #1071), 0 wrong.
- A merged code PR naming the story: 2 right, 6 wrong. Another open story's spec: 3 right, 1 wrong. Evidence only.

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
- A small finding is a risk → Spec value 13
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
3. When a merge closes a round-cap question, each of its open findings is first recorded as a `low` fact with risk set and answered `story` (values 12, 13). If that fails, the question stays open and is named. A second run makes nothing twice.

The board check
4. Listed first, "built with its main story": the part's main story has a linked, merged PR that changed a file outside `docs/` and the version files; that PR's text names the part's id, not only behind `Fix`, `Close` or `Resolve`; no later merge reverts it (GitHub's own `Revert "…"` title or `Reverts <repo>#<n>` line in a PR's text); the part has no open step, running agent, hold, open PR or reopening.
5. Listed first, "twin": word for word the same title or first details sentence as a Done story with a merged code PR. Punch lists, session-problem lists and parts of one main are not compared.
6. Everything else is evidence, never a reason to close: a merged PR whose branch, title or text names the story, another open story's spec that names it, its age.
7. `trickster story triage pack --board` packs up to `checkStories` stories (work-profile knob, 1 to 50, default 10), listed ones first, then those with evidence, then the oldest; it says how many wait. Done, running and held stories and hand-kept lists are never packed. A story answered before is packed again only when it or its evidence changed: its fingerprint is kept in the pass's own `triage-pass.json`.
8. The pass's agent reads the code and answers `keep`, `duplicate`, `close` or `shrink`. Each "done" claim gives a tracked file and an exact line of it; `triage check` looks it up on the base, else the answer is `keep`. The line proves that the code exists, the owner decides whether it is enough.
9. `shrink` writes what is done, with proof, and what is left (1 to 5 lines) to the log. "Done when" is set to those lines only when it is empty. Title and details keep the user's words.
10. The proposals come in the triage round that exists: 20 a round, all, all but, or none. Nothing is closed or shrunk without that yes, at night too. `triage undo` takes back the last round, `story reopen` a later one.
11. The check runs unasked before the next plan is drafted and at Batch done, and on "check the board". With `triage: off` it does not run. With `ask` it runs as with `on`: every proposal is asked anyway. In Away nothing is packed or written; the return report counts what waits, as the pass does today.

Small findings are decided at once
12. `trickster verdict` writes each low as its own `low` fact (story, file, text, sha, risk), also when the verdict itself is a duplicate, and prints how to answer it. Its id is its order among them; a repeat (same file and text) is new only after `fixed`. `--risk "<file>: <text>"` marks a low that can lose data or let a gate be passed; Codex answers `risks`.
13. The main conversation answers once with `trickster story low <id>.<n> "<answer>"`, one answer fact per low; undecided means no answer. A subagent is refused.
   - `fixed <sha>`: the sha must be in `git rev-list --no-merges <low sha>..<branch head>`, checked when answered.
   - `drop <reason>`: refused for a risk.
   - `story`: makes one accepted story in the same track.
14. `fixed` is refused for a low that is no risk when the sha it was reported on already contains an earlier `fixed` commit of the story: drop it or make a story. On the risky route such a low is fixed only in a round that runs anyway (skill text).
15. A merge (single, train, auto) waits while a low has no answer and names each with its command, at night too; it reads them once more right before `mergePr`. No default answer: the main conversation decides, so nobody has to be awake. After a merge outside the gate `story status` names the undecided lows.
16. Punch lists end. Precondition: the old notes are cleared by hand before this part merges. `story log <list> --kind note` is refused for everyone; triage packs and counts no notes (its waiting line says "n stories" alone); `triage check` and `undo` skip a round that holds notes and say so in one line. The one exception: the list of slow and flaky tests (`tests.onFinding`).

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Hook questions close themselves | 2 |
| B | A small attended board check | 3 |
| C | Small findings are decided at once | 3 |

One branch, one PR:
- A1 the verdict closes it (1) · A2 the merge and `--fix` close it, findings to stories first (2, 3)
- B1 the pile and its evidence (4, 5, 6, 7) · B2 `shrink`, the quoted line (8, 9) · B3 modes, moments, skill texts (10, 11)
- C1 lows and answers (12, 13) · C2 round rule, the merge waits (14, 15) · C3 punch-list code and texts go (16)

## Touches
**Files and callers**:
- A: `scripts/story/round-cap.js`, `scripts/hooks/agent-gates.js`, `scripts/story/sync.js` (`applyFact`, before `mergeEntries`), `scripts/story/store.js`, `scripts/story/orchestrate.js`
- B: new `scripts/story/board-check.js`; `scripts/story/triage-proofs.js`, `scripts/story/triage-pass.js`, `scripts/story/triage-state.js`, `scripts/story/call-log.js`, `scripts/story/batch.js`, `scripts/lib/config-work.js`, `skills/triage/SKILL.md`, `skills/orchestrate/batch.md`
- C: new `scripts/story/lows.js`; `scripts/story/verdict.js`, `scripts/story/verdict-record.js`, `scripts/story/verdict-lows.js`, `scripts/codex/review.js`, `skills/codex/SKILL.md`, `scripts/story/facts.js`, `scripts/story/cli-more.js`, `scripts/story/cli-inbox.js`, `scripts/story/status.js`, `scripts/ship/review-refusal.js`, `scripts/ship/merge.js`, `scripts/ship/train.js`, `scripts/hooks/fact-guard.js`, `rules/review-buckets.md`, `rules/agent-reports.md`, the three reviewer agents, `skills/orchestrate/notice.md`, `skills/feature-build/SKILL.md` (its `story notes` line goes, as in the help of `cli-more.js`), `docs/rules/team-playbook.md`
- Deleted (C3): `fileLows`; in `scripts/story/list-notes.js` all but `isPunch`, `notesOf`, `openNotes`, `showText`, `punchList`; the note branches of the triage files; `punchText` in `scripts/story/handoffs.js`; both punch-note refusals in `fact-guard.js`
- Note: new `docs/changes/1151-board-keeps-itself.md`

**Old tests**: `test/ship/dropped-verdicts.test.js`, `test/story/triage-pass.test.js`, `test/story/triage-proofs.test.js`, `test/unit/triage-caller.test.js`, `test/unit/triage-extra.test.js`, `test/unit/triage-rules.test.js`, `test/helpers/triage-pass.js`, `test/story/verdict-lows.test.js`, `test/codex/codex-reviews.test.js`, `test/story/list-notes.test.js`, `test/unit/list-notes-rules.test.js`, `test/unit/loosen-reviewers.test.js`, `test/story/phase4-orchestration.test.js`, `test/unit/work-profiles.test.js`, `test/unit/story-management-skills.test.js`, `test/docs/orchestrate-skill.test.js`; deleted: `test/story/list-notes-batch.test.js`, `test/story/list-notes-guards.test.js`
**Lanes**: story, ship, merge, codex, unit, docs
**Build items**: 8
**Route**: risky (hooks, review state, merge gate): security review
**In flight**:
- #1172 lands first: `round-cap.js`, `call-log.js`, `batch.js`, `verdict.js`, `batch.md`, `review-buckets.md`, the reviewer agents.
- #934: `call-log.js`, `batch.md`, `notice.md`. #1096: `status.js`. #1175 part D: `config-work.js`.

## Alternatives and non-goals
- Unattended closing: finds 3 of 17. Declined.
- Not included: #1169 (next plan), #852 (cause matching).

## Design probe
Uncovered: a Done story whose problem comes back: Not included.
General form: one pass, one proof check, one undo for every way a story leaves the board.
Wins: leftovers stop at the source.
Cost: 9 groups of 10 stories at first; at most one small round per story.
Changeability: a new listing rule is one entry in `board-check.js`.

## Rollout
- No config FORMAT change: one optional knob with a default. Older verdicts have no lows to decide.
- Undo: `triage: off`; parts A and C by reverting.

## Contract
- New: `triage pack --board`, the exit `shrink`, `story low`, `--risk`, the facts `low` and `low-answer`, the knob `checkStories`, the note of value 2.
- Gone: `docs/specs/triage-pass.md` values 10 and 11.
- Kept: `story sweep`, the pass without `--board`, other hook refusal bytes, the round count, the owner's round-cap answer.

## Test plan
Journey hook-questions (`test/story/hook-questions.test.js`):
  1. A reviewer stops twice, then records a verdict → its question and needs-you line are gone; another role's stays
  2. The PR merges with both open → one story per finding, both closed with the note, not in "Step home", no approval recorded
  3. A merge outside the gate → closed, the note says so
  4. A part's PR merges → the main story's question stays, as do a reopened story's, a later one, a person's step
  5. A finding not recorded → the question stays and is named; `orchestrate --fix` twice → one story per finding
Journey board-check (`test/story/board-check.test.js`):
  1. `triage pack --board` with a built part, a twin and twelve open stories → those two first, the knob's number packed, the rest counted
  2. Apply after the yes → stories carry reason and proof; a filled "Done when", title and details stay; a second pack → only changed ones
Journey board-check-proof (same file):
  1. A quote not on the base, an untracked file, a path outside the repository → keep
Journey board-check-undo (same file):
  1. Undo and reopen → the story is back
  2. An agent packs or applies → refused; a story changed since → dropped and named
Journey board-check-modes (same file): `off` → no pack; `ask` → as `on`; Away → nothing written, the count in the report
Journey lows (`test/story/lows.test.js`):
  1. APPROVED with ten long lows and a risk → each whole and numbered; run again → only a missing one is added; Codex `risks` → risk
  2. Each answer; a second answer, `drop` of a risk or without a reason, a subagent → refused
  3. `fixed` with a sha before the low, a merge commit or another branch's → refused; a low reported after a `fixed` commit → refused, a risk passes
  4. A note on a punch list → refused; check and undo of an old round with notes → skipped, one line
Journey low-gate (`test/merge/low-gate.test.js`):
  1. Undecided → merge and train refuse and name it, at night too; answered → merges; a low that arrives during the wait → refused
  2. Merged on GitHub → status names it until answered
Rules (unit tests): `test/unit/board-check-rules.test.js` with `test/fixtures/board-check-22-12.json`: #1122, #1123 and #1071 are listed first, no `keep` or `shrink` story is. Never listed first:
  - part A of a multi-PR story without steps; a reverted part PR; a PR of only docs or version files
  - `Fix #12` meaning a GitHub issue; a branch without an id; an `ABC-20` branch
  - a train title naming several PRs; `fix/a-20-…` while story 20 is other work

## Critique
Critic: spec-reviewer 22-12 at 5a05c5d5, 8 findings.
- The merge closes too much, loses findings → Spec values 2, 3
- A PR naming a story is weak proof → Spec values 4, 6
- The check is too big, cause matching → Spec values 7, 10
- "Done when" overwritten, modes undefined → Spec values 9, 11
Critic of part C, 22-12 at 305929f1, 5 findings:
- Lows inside the verdict fact are clipped, lost on a duplicate → Spec value 12
- "Done when a later commit" proves nothing → Spec value 13
- A knob too many → Spec value 14
- A low can arrive while the merge waits → Spec value 15
- Lists still grow by value 3 → Spec values 3, 16
Owner: recommended answers, unattended 22-12, values e863da4b, main 2e4a88fd3

## Status
Revised after both critics. Test-writer's open points settled 22-12. Next: the build, after #1175.
Tests first: 9449c455.
