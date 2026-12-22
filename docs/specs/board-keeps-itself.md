<!-- template: spec v4 -->
# A board that keeps itself true (#1151)

Feature: a hook's own question closes when it is settled, and a board check proposes which open stories to keep, shrink or close. The owner confirms.
Targets: none (no screen changes).
Threat model: a sloppy agent, never a hostile one. Bug classes: an open story proposed as finished on weak proof, story or PR text read as an order, a quote or path that escapes the check, an agent or a second clone applying what the owner decides, a stale answer written over a changed story, a round-cap finding lost when its question closes.

## Goal

| Today | After |
|---|---|
| Of 98 open stories checked by hand 22-12, 17 are finished or double and 32 partly done | The check runs before each next plan and proposes keep, shrink or close, with evidence |
| "No verdict" and "Round cap" questions stay open after the merge | The merge closes them, their findings are filed first |

Known as backlog grooming. Preparing the next plan (#1169) belongs to #1172 value 17. A problem that finds its waiting fix stays its own open story (#852).

## What exists and is reused

| Piece | Reuse |
|---|---|
| Triage pass (`scripts/story/triage-pass.js`, `triage-proofs.js`, `triage-state.js`) | Pack, one agent, `check`, rounds of 20, fingerprint, one undo. The board check is a second pile through it |
| `scripts/story/round-cap.js` | Writes both hook questions |
| `scripts/story/verdict-lows.js` `fileLows` | Files one line per finding on the track's punch list, no line twice |
| `scripts/story/links.js` `staleMerge` | An old PR never touches a reopened story |

## Measured, 22-12

The hand check has 118 rows: 24 done, 10 double, 3 close, 32 shrink, 49 keep. 20 of the done ones already had stage Done; 98 were open.

- Of those 20, 5 hold an open "No verdict" question (#756, #1005, #1020, #1089, #1116), #1020 also a round cap. The other 15 have no open step.

Script rules on the 98 open ones:

| Rule | Right | Wrong | Use |
|---|---|---|---|
| Part merged with its main story, or exact twin (values 4, 5) | 3 (#1122, #1123, #1071) | 0 | Listed first |
| A merged code PR has the story in its branch or title | 2 of 8 | 6 (#20, #84, #327, #689, #965, #973) | Evidence only |
| Another open story's spec names it | 3 (#1091, #1152, #1169) | 1 (#973) | Evidence only |

- The other 14 finishable stories and all 32 shrinks need an agent that reads code.
- Limits: the first rule was applied by hand to printed, partly cut texts, and chosen on this same data. The build repeats the count in code.

## Use cases
- A reviewer's verdict arrives after the hook asked for it → Spec value 1
- A story merges with a hook question still open → Spec value 2
- A round cap with open findings is overtaken by the merge → Spec value 3
- A story was built inside its main story's PR → Spec value 4
- The same idea was filed twice → Spec value 5
- A PR names a story it did not finish → Spec value 6
- A story is partly done → Spec value 9
- An agent claims something is built that is not → Spec value 8
- The owner is away or has triage off → Spec value 11
- A story was closed wrongly → Spec value 10

## User journeys
First and daily: 1. The next plan is due. 2. The check packs a group, the agent reads it. 3. The triage round shows the proposals with evidence. 4. The owner says yes. → test: board-check
Failure and recovery: a quote that is not on the base turns the answer into keep; a wrong close is undone or reopened. → test: board-check-proof, board-check-undo
Another person or machine: a story changed in between is dropped and named; an agent's call is refused. → test: board-check-undo
Leaving and off: `triage: off` turns the check off. → test: board-check-modes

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

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Hook questions close themselves | 2 |
| B | A small attended board check | 3 |

One branch, one PR, in this order:
- A1 the verdict closes it (1) · A2 the merge and `--fix` close it, findings filed first (2, 3)
- B1 the pile and its evidence (4, 5, 6, 7) · B2 `shrink` and the quoted line (8, 9) · B3 modes, moments and skill texts (10, 11)

## Touches
**Files and callers**:
- A: `scripts/story/round-cap.js`, `scripts/hooks/agent-gates.js` (stop hook), `scripts/story/sync.js` (`applyFact`, before `mergeEntries`), `scripts/story/store.js` (files the findings in the same locked write), `scripts/story/verdict-lows.js`, `scripts/story/orchestrate.js`
- B: new `scripts/story/board-check.js`; `scripts/story/triage-proofs.js`, `scripts/story/triage-pass.js`, `scripts/story/triage-state.js`, `scripts/story/call-log.js` (verb list), `scripts/story/batch.js`, `scripts/lib/config-work.js`, `skills/triage/SKILL.md`, `skills/orchestrate/batch.md`
- Note: new `docs/changes/1151-board-keeps-itself.md`

**Old tests**: `test/ship/dropped-verdicts.test.js`, `test/story/triage-pass.test.js`, `test/story/triage-proofs.test.js`, `test/unit/triage-caller.test.js`, `test/unit/triage-extra.test.js`, `test/unit/triage-rules.test.js`, `test/helpers/triage-pass.js`, `test/story/list-notes-batch.test.js`, `test/story/phase4-orchestration.test.js`, `test/unit/work-profiles.test.js`, `test/unit/story-management-skills.test.js`, `test/docs/orchestrate-skill.test.js`
**Lanes**: story, ship, unit, docs
**Build items**: 5
**Route**: risky (a stop hook, review state): security review
**Size**: `batch.md` is near its 6 KB limit: one pointer line; the text goes to `skills/triage/SKILL.md`.
**In flight**:
- #1172 lands first and shares `scripts/story/round-cap.js` (its unattended answer), `scripts/story/call-log.js` (its call text), `scripts/story/batch.js` and `skills/orchestrate/batch.md`. Its start refusal reads the open round cap; value 2 closes it only after a merge.
- #895 (first), #1096: no file shared. #1175 part D: `scripts/lib/config-work.js`, other lines.

## Alternatives and non-goals
- Close on any merged PR that names the story: 6 of 8 wrong. Declined.
- Unattended closing: the strict rules find 3 of 17, too little for the risk. Declined.
- Matching causes to stories by words: 3 shared title words found 1 match in 19 real cause texts, 2 words gave 14 of which 1 useful. Left to #852.
- Not included: the next plan, punch-list notes (their own pass), a dashboard tile, GitHub issues.

## Design probe
Uncovered: a Done story whose problem comes back: Not included.
General form: one pass, one proof check, one undo for every way a story leaves the board.
Wins: leftovers stop at the source; an unchanged story is read once.
Cost: 87 stories to read at first (98 less 11 hand-kept lists), 9 groups of 10; later only changed ones.
Changeability: a new listing rule is one entry in `board-check.js`.

## Rollout
- No config FORMAT change: one optional knob with a default. An older pinned copy ignores the new field in `triage-pass.json`.
- Undo: `triage: off`; part A by reverting.

## Contract
- New: `triage pack --board`, the exit `shrink`, the knob `checkStories`, the note of value 2.
- Kept: `story sweep`, the pass without `--board`, every hook's refusal bytes, the round count and the owner's round-cap answer before a merge.

## Test plan
Journey hook-questions (`test/story/hook-questions.test.js`):
  1. A reviewer stops twice without a verdict, then records one → its question and needs-you line are gone; another role's question stays
  2. The PR merges with both questions open → findings on the track's punch list, then both closed with the note, "Step home" names neither, no approval recorded
  3. A merge outside the gate → closed, the note says no verdict was recorded
  4. A part's PR merges → the main story's question stays
  5. A reopened story, a question asked after the merge, a person's step → stay
  6. Filing fails → the question stays and is named; `orchestrate --fix` run twice → one line per finding
Journey board-check (`test/story/board-check.test.js`):
  1. `triage pack --board` on a store with a built part, a twin and twelve open stories → those two first with PR or story, the group holds the knob's number, the rest is counted
  2. Check and apply after the owner's yes → closed and shrunk stories carry reason and proof; a filled "Done when", title and details unchanged
  3. A second pack → only changed stories
Journey board-check-proof (`test/story/board-check.test.js`):
  1. A quote not on the base, an untracked file, a path outside the repository → keep, named
Journey board-check-undo (`test/story/board-check.test.js`):
  1. Undo and reopen → the story is back
  2. Refused: an agent packs or applies → told why, nothing written
  3. Race: a story changed after the pack → dropped and named
Journey board-check-modes (`test/story/board-check.test.js`): `off` → no pack; `ask` → as `on`; Away → nothing written, the count in the report
Rules (unit tests): `test/unit/board-check-rules.test.js` with `test/fixtures/board-check-22-12.json`, the 98 judged stories: #1122, #1123 and #1071 are listed as built or twin, no `keep` or `shrink` story is. Never listed as built or twin:
  - part A of a multi-PR story without steps
  - a part whose PR was reverted
  - `Fix #12` that means a GitHub issue
  - a branch without an id, and an `ABC-20` branch
  - a merge-train title that names several PRs
  - `fix/a-20-…` while story 20 is about other work
  - a PR that changed only docs or version files
Test files: `test/story/hook-questions.test.js`, `test/story/board-check.test.js`, `test/unit/board-check-rules.test.js`

## Critique
Critic: spec-reviewer 22-12 at 5a05c5d5, 8 findings; decided by the orchestrator (night). Listed as its decisions name them; only the number 5 is the critic's own.
- The merge closes too much (reopened story, later question) and loses round-cap findings → Spec values 2, 3
- "Step home" would still list the closed questions; merge outside the gate and part PR untested → Spec value 2
- A PR that names a story is weak proof; seven invented cases slip through → Spec values 4, 6, and the unit rules
- Finding 5, the check is too big: small version taken, no unattended closing, no `checkDays`, no new state file or undo → Spec values 7, 10
- `shrink` overwrites "Done when" → Spec value 9
- Cause matching does not earn its place (1 of 19) → taken out, stays #852
- `triage: off`, `ask` and Away undefined; "its spec has no part left" has no data behind it → Spec value 11, rule dropped
- Touches miss `call-log.js` and #1172's use of `round-cap.js` → Touches, In flight
Owner: recommended answers, unattended 22-12, values 6f1ca11d, main a1858c810

## Status
Revised 22-12 after the critic, not agreed, not built. Next: the Q&A.
