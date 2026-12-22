<!-- template: spec v4 -->
# A board that keeps itself true (#1151)

Feature: a hook's own question closes when it is settled, and a triage round proposes which open stories and small findings (punch-list notes) to keep, shrink or close. The owner confirms.
Targets: none (no screen changes).
Threat model: a sloppy agent, never a hostile one. Bug classes: a story or note proposed as finished on weak proof, story, note or PR text read as an order, a quote or path that escapes the check, an agent or second clone applying what the owner decides, a stale answer over a changed story or note, a round-cap finding lost when its question closes.

## Goal

| Today | After |
|---|---|
| Of 98 open stories, 17 are finished or double and 32 partly done | The check runs before each next plan and proposes keep, shrink or close, with evidence |
| "No verdict" and "Round cap" questions stay open after the merge | The merge closes them, findings filed first |
| 442 notes are open on 17 punch lists, none was ever closed | Each triage pack brings a group out, each close has proof |

The next plan (#1169) is #1172 value 17.

## What exists and is reused

| Piece | Reuse |
|---|---|
| Triage pass (`scripts/story/triage-pass.js`, `triage-proofs.js`, `triage-state.js`) | Pack, one agent, `check`, rounds of 20, fingerprint, one undo; the board check is a second pile |
| `scripts/story/round-cap.js` | Writes both hook questions |
| `scripts/story/verdict-lows.js` `fileLows` | Files one line per finding on the track's punch list, no line twice |
| `scripts/story/list-notes.js` | Packs, proves, closes and reopens notes: exits `fix`, `outdated`, `keep` |

## Measured, 22-12

Stories: 118 judged by hand. 20 already had stage Done, 5 of them with an open "No verdict" question. Script rules on the 98 open ones:

| Rule | Right | Wrong | Use |
|---|---|---|---|
| Part merged with its main story, or exact twin (values 4, 5) | 3 (#1122, #1123, #1071) | 0 | Listed first |
| A merged code PR has the story in its branch or title | 2 | 6 | Evidence only, closing on it declined |
| Another open story's spec names it | 3 | 1 | Evidence only |

- The other 14 finishable stories and all 32 shrinks need an agent.
- Limits: every rule was chosen on this same data, the first applied by hand. The build repeats the counts in code.

Notes: 286 of 442 judged by hand: 44 done, 11 gone, 8 covered, 38 double, 114 real, 66 refused, 5 unsure.
- Today's pack takes 33 of the 442, those older than the batch start.
- 28 name a file that is gone; about 20 of these only moved: `outdated` is wrong.
- Same file and 60% shared words: 34 of 35 pairs right.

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
- Small findings pile up unread → Spec value 12
- The file of a finding moved → Spec value 13
- A finding was fixed along the way → Spec value 14
- A finding is filed again in other words → Spec value 15

## User journeys
First and daily: the check packs a group, the agent reads it, the round shows proposals with evidence, the owner says yes. → test: board-check, small-findings
Failure and recovery: a quote not on the base means keep; a wrong close is undone or reopened. → test: board-check-proof, board-check-undo
Another person or machine: a story or note changed in between is dropped and named; an agent is refused. → test: board-check-undo
Leaving and off: `triage: off`. → test: board-check-modes

## Spec values

Hook questions that close themselves
1. A recorded verdict of the same role, APPROVED or CHANGES, closes that role's open "No verdict" question and its needs-you line; the log names the verdict. Another role's question stays.
2. A merge of the story's own PR closes the questions the hook wrote on that story before the merge, with the note `closed by the merge of PR #<n>`. It records no ruling, verdict or approval.
   - Never on a reopened story (`staleMerge`), never a question asked after the merge.
   - It runs before the merge's log entries are written, so "Step home" does not name them.
   - A merge outside the gate closes them too; for "No verdict" the note adds `no verdict was recorded`.
   - A part's PR closes only that part's questions, not the main story's.
   - `trickster story orchestrate --fix` does the same for earlier merges. A person's or agent's question or task stays.
3. Open findings of a round cap are filed first, one line each on the track's punch list, never as stories. If filing fails, the question stays open and is named. A second run files nothing twice.

The board check
4. Listed first, "built with its main story": the main story has a linked, merged PR that changed a file outside `docs/` and the version files; its text names the part's id, not only behind `Fix`, `Close` or `Resolve`; no later merge reverts it; the part has no open step, agent, hold, open PR or reopening.
5. Listed first, "twin": word for word the same title or first details sentence as a Done story with a merged code PR. Punch lists, session-problem lists and parts of one main are not compared.
6. Everything else is evidence, never a reason to close: a merged PR or another open story's spec that names the story, its age.
7. `trickster story triage pack --board` packs up to `checkStories` stories (work-profile knob, 1 to 50, default 10), listed ones first, then those with evidence, then the oldest; it says how many wait. Done, running or held stories and hand-kept lists never. An answered story is packed again only when it or its evidence changed (fingerprint in `triage-pass.json`).
8. The pass's agent reads the code and answers `keep`, `duplicate`, `close` or `shrink`. Each "done" claim gives a tracked file and an exact line of it; `triage check` looks it up on the base, else the answer is `keep`. The owner decides whether that is enough.
9. `shrink` writes what is done, with proof, and what is left (1 to 5 lines) to the log. "Done when" is set to those lines only when it is empty. Title and details keep the user's words.
10. Proposals come in the existing triage round: 20 a round, all, all but, or none. Nothing is closed or shrunk without that yes, at night too. `triage undo` takes back the last round, `story reopen` a later one.
11. The check runs unasked before the next plan is drafted and at Batch done, and on "check the board". `triage: off`: it does not run. `ask`: as `on`, every proposal is asked anyway. Away: nothing is packed or written, the return report counts what waits.

Small findings come back out
12. Every triage pack carries up to `checkNotes` open notes (work-profile knob, 0 to 100, default 20, 0: none), however new. The oldest note picks a file, its other open notes follow, then the next file; notes without a file are one group per list. The pack counts the rest. A note answered `keep` comes back only when its text or file changed, after the unread ones (fingerprint as in value 7).
13. A note follows its file: git's rename history gives the new path, else the only tracked file with the same name. The pack shows both, groups use the new one. `outdated` is confirmed only for a deleted file with no new path; several candidates or unreadable history mean `keep`.
14. New exit `fixed` for notes on one file: a tracked file and an exact line of it, looked up on the base as in value 8, else `keep`. After the owner's yes the notes close as `fixed`; `triage undo` reopens them.
15. When a low is filed, an open note on the same file (value 13) that shares `nearNotes` percent of the shorter note's words (work-profile knob, 50 to 100, default 60) is named with list, number and text. The low is still filed. The pack shows both as one group.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Hook questions close themselves | 2 |
| B | A small attended board check | 3 |
| C | Small findings come back out | 3 |

One branch, one PR:
- A1 the verdict closes it (1) · A2 the merge and `--fix` close it, findings filed first (2, 3)
- B1 the pile and its evidence (4, 5, 6, 7) · B2 `shrink` and the quoted line (8, 9) · B3 modes, moments and skill texts (10, 11)
- C1 the notes pack; the moved file, a bug with its own red test (12, 13) · C2 the exit `fixed` (14) · C3 near-identical notes (15)

## Touches
**Files and callers**:
- A: `scripts/story/round-cap.js`, `scripts/hooks/agent-gates.js` (stop hook), `scripts/story/sync.js` (before `mergeEntries`), `scripts/story/store.js` (same locked write), `scripts/story/verdict-lows.js`, `scripts/story/orchestrate.js`
- B: new `scripts/story/board-check.js`; `scripts/story/triage-proofs.js`, `scripts/story/triage-pass.js`, `scripts/story/triage-state.js`, `scripts/story/call-log.js` (verb list), `scripts/story/batch.js`, `scripts/lib/config-work.js`, `skills/triage/SKILL.md`, `skills/orchestrate/batch.md` (near 6 KB: one pointer line)
- C: new `scripts/story/note-proofs.js`; `scripts/story/list-notes.js`, `scripts/story/verdict-record.js`; also the lows, triage, knob and triage-skill files above
- Note: new `docs/changes/1151-board-keeps-itself.md`

**Old tests**: `test/ship/dropped-verdicts.test.js`, `test/story/triage-pass.test.js`, `test/story/triage-proofs.test.js`, `test/unit/triage-caller.test.js`, `test/unit/triage-extra.test.js`, `test/unit/triage-rules.test.js`, `test/helpers/triage-pass.js`, `test/story/list-notes-batch.test.js` (newer notes are packed now), `test/story/list-notes-guards.test.js`, `test/unit/list-notes-rules.test.js`, `test/story/verdict-lows.test.js`, `test/story/phase4-orchestration.test.js`, `test/unit/work-profiles.test.js`, `test/unit/story-management-skills.test.js`, `test/docs/orchestrate-skill.test.js`
**Lanes**: story, ship, unit, docs
**Build items**: 8
**Route**: risky (a stop hook, review state): security review
**In flight**:
- #1172 lands first and shares `scripts/story/round-cap.js`, `scripts/story/call-log.js`, `scripts/story/batch.js` and `skills/orchestrate/batch.md`.
- #895, #1096: no file shared. #1175 part D: `scripts/lib/config-work.js`, other lines.

## Alternatives and non-goals
- Unattended closing: strict rules find 3 of 17 stories. Declined.
- Close a note when a merge changed its file: 240 of 259 notes hit, only 39 done. Declined.
- Close a note when its named symbol is gone: 2 hits, both wrong. Declined.
- Not included: an exit for double or refused notes, a dashboard tile, GitHub issues.

## Design probe
Uncovered: a Done story whose problem comes back: Not included.
General form: one pass, one proof check, one undo for every way a story or note leaves the board.
Wins: an unchanged story or note is read once.
Cost: at first 9 packs for 87 stories, about 23 for 442 notes; later only changed ones.
Changeability: a new listing rule is one entry in `board-check.js`.

## Rollout
- No config FORMAT change: three optional knobs with defaults. An older copy ignores the new fields in `triage-pass.json`.
- Undo: `triage: off`; part A by reverting.

## Contract
- New: `triage pack --board`, the exits `shrink` and `fixed`, the knobs `checkStories`, `checkNotes` and `nearNotes`, the note of value 2.
- Changed: the batch-start filter on notes goes (`docs/specs/triage-pass.md` value 11).
- Kept: `story sweep`, the story pile without `--board`, hook refusal bytes, the round count and the owner's round-cap answer before a merge.

## Test plan
Journey hook-questions (`test/story/hook-questions.test.js`):
  1. A reviewer stops twice, then records a verdict → its question and needs-you line are gone; another role's stays
  2. The PR merges with both open → findings on the punch list, both closed with the note, not in "Step home", no approval recorded
  3. A merge outside the gate → closed, the note says no verdict was recorded
  4. A part's PR merges → the main story's question stays; so do a reopened story's, one asked after the merge, a person's step
  5. Filing fails → the question stays and is named; `orchestrate --fix` run twice → one line per finding
Journey board-check (`test/story/board-check.test.js`):
  1. `triage pack --board` with a built part, a twin and twelve open stories → those two first with PR or story, the knob's number packed, the rest counted
  2. Apply after the yes → closed and shrunk stories carry reason and proof; a filled "Done when", title and details unchanged
  3. A second pack → only changed stories
Journey board-check-proof (same file):
  1. A quote not on the base, an untracked file, a path outside the repository → keep, named
Journey board-check-undo (same file):
  1. Undo and reopen → the story is back
  2. An agent packs or applies → refused, nothing written
  3. A story changed after the pack → dropped and named
Journey board-check-modes (same file): `off` → no pack; `ask` → as `on`; Away → nothing written, the count in the report
Journey small-findings (`test/story/small-findings.test.js`):
  1. More notes than the knob, some newer than the batch → by file, oldest first, the rest counted; 0 → none
  2. Red first: `outdated` for a moved file → keep, new path shown; a deleted file → proposed; two candidates or no history → keep
  3. `fixed` with a real line, after the yes → closed, undo reopens; a line not on the base → keep; a note changed or taken since → dropped and named
  4. A kept note → back only when changed
  5. A near-identical low → filed, the open note named, one group; below the knob or on another file → not named
Rules (unit tests): `test/unit/board-check-rules.test.js` with `test/fixtures/board-check-22-12.json`, the 98 judged stories: #1122, #1123 and #1071 are listed first, no `keep` or `shrink` story is. Never listed first:
  - part A of a multi-PR story without steps; a part whose PR was reverted
  - `Fix #12` that means a GitHub issue; a branch without an id; an `ABC-20` branch
  - a merge-train title naming several PRs; `fix/a-20-…` while story 20 is other work; a PR of only docs or version files

## Critique
Critic: spec-reviewer 22-12 at 5a05c5d5, 8 findings, as the orchestrator's decisions name them.
- The merge closes too much, loses findings → Spec values 2, 3
- "Step home" lists closed questions; two merge kinds untested → Spec value 2
- A PR naming a story is weak proof, seven cases → Spec values 4, 6, unit rules
- The check is too big: small version, no unattended closing → Spec values 7, 10
- `shrink` overwrites "Done when" → Spec value 9
- Cause matching finds 1 of 19 → out, stays #852
- `triage: off`, `ask`, Away undefined → Spec value 11; a rule without data → dropped
- Touches miss `call-log.js` and #1172 → Touches, In flight
- Part C (values 12 to 15) was added after this critic, asked by the owner 22-12; no critic read it
Owner: recommended answers, unattended 22-12, values 6f1ca11d, main a1858c810

## Status
Part C added 22-12, not built. Next: a critic for part C.
