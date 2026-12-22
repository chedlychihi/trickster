<!-- template: spec v4 -->
# A board that keeps itself true (#1151, with #852)

Feature: finished and double stories leave the board, a hook's own question closes when it is settled, a problem finds its waiting fix. The owner only confirms.
Targets: none (no screen changes).
Threat model: a sloppy agent, never a hostile one. Bug classes: an open story closed on weak proof, story or PR text read as an order, a quote or path that escapes the check, an agent or a second clone applying what the owner decides, a stale answer written over a changed story, a hook question closed while a review is still missing.

## Goal

| Today | After |
|---|---|
| Of 98 open stories checked by hand 22-12, 17 are finished or double and 32 partly done | The check runs before each next plan and proposes keep, shrink or close, with a proof |
| "No verdict" questions stay open after the verdict and the merge | The verdict or the merge closes them |
| 5,641 refusals since 01-12, and nobody looks whether a fix waits | One line names the waiting story |

Known as backlog grooming. Preparing the next plan (#1169) belongs to #1172 value 17.

## What exists and is reused

| Piece | Reuse |
|---|---|
| Triage pass (`scripts/story/triage-pass.js`, `triage-proofs.js`, `triage-state.js`) | Pack, one agent, proof check, rounds of 20, story fingerprint, undo. The board check is a second pile through it |
| `scripts/story/round-cap.js` `askNoVerdict` | Writes the question; nothing closes it today |
| `scripts/story/lessons.js` `normalize`, `scripts/lib/causes.js` | Cause key and records |
| `scripts/story/tracks.js` `move … --first` | Front of the track |
| `scripts/lib/source.js` `VERSION_FILES` | Every merge changes the version files: ignored as proof |

## Measured, 22-12

The hand check (`old-stories.md`) has 118 rows: 24 done, 10 double, 3 close, 32 shrink, 49 keep. 20 of the done ones already had stage Done; 98 were open.

| The 20 already Done | Count |
|---|---|
| Held by an open "No verdict" question | 5 (#756, #1005, #1020, #1089, #1116); #1020 also by a round cap |
| No open step at all | 15 |

Script rules on the 98 open ones:

| Rule | Right | Wrong | Use |
|---|---|---|---|
| Strict: values 2 and 3 | 3 (#1122, #1123, #1071) | 0 | Settles |
| Loose: a merged code PR has the story in its branch or title | 2 of 8 | 6 (#20, #84, #327, #689, #965, #973) | Evidence only |
| Another open story's spec names it | 3 (#1091, #1152, #1169) | 1 (#973) | Evidence only |

- The script settles 3 of the 17 finishable stories. The other 14 and all 32 shrinks need an agent.
- Same first sentence as a Done story without a PR: wrong for #1045, so value 3 asks for the PR.
- Limits: the strict rules were applied by hand to printed, partly cut texts, and chosen on this same data. The build repeats the count in code.

19 real cause texts against 109 stories:

| Rule | Matches |
|---|---|
| Words in the whole story text | The same long stories for nearly every cause: useless |
| 2 shared title words | 14, of which 1 useful |
| 3 shared title words | 1, right (codex review guard, #1147) |
| Missed by 3 words | #779 ("declares no Touches"): only a cause key finds it |

## Use cases
- The owner wants finished stories gone before the next plan → Spec value 1
- A story was built inside another story's PR → Spec value 2
- The same idea was filed twice → Spec value 3
- A story is partly done → Spec value 7
- An agent claims something is built that is not → Spec value 6
- A night run meets finished stories → Spec value 8
- A story was closed wrongly → Spec value 9
- A reviewer's verdict arrives after the hook asked for it → Spec value 11
- A story merges with a hook question still open → Spec value 12
- A refusal comes back whose fix waits on the board → Spec value 13

## User journeys
First and daily: 1. The next plan is due. 2. The check runs, the agent reads its group. 3. One round with the close and shrink lists. 4. The owner says yes. → test: board-check
Failure and recovery: a quote that is not on the base turns the answer into keep; a wrong close is undone or reopened and not proposed again on that proof. → test: board-check-proof, board-check-undo
Another person or machine: a story changed in between is dropped and named; an agent's call is refused. → test: board-check-undo
Leaving and off: a knob at 0 turns its part off. → test: board-off

## Spec values

The check (#1151)
1. Runs unasked once per plan: before the next plan is drafted (#1172 value 17), at Batch done if it did not run, and on "check the board". Never at session start or after each merge.
2. Settled as built, no agent: a merged PR on the base changed a file outside `docs/` and the version files, and either
   - its branch or title carries this story alone, or
   - it is the PR of the story's own main story and its text names this part.
   And the story has no open step, open sub-story, running agent, hold or open PR, was not reopened after that merge, and its spec has no part left.
3. Settled as duplicate, no agent: the same title, or the same first sentence of the details, as a Done story whose own merged PR passes value 2. Punch lists, session-problem lists, main stories and parts of one main are never compared.
4. A story whose stage is Done is never read, proposed or counted as open. Its leftover hook questions fall under value 12.
5. Everything else goes to one read-only agent in groups of `checkStories` (default 10), evidence first, then oldest. The rest waits for the next run and is counted. A group line holds title, details, open steps and the script's evidence. Answers: `keep`, `duplicate`, `close`, `shrink` with what is done and 1 to 5 lines left.
6. Proof: each done item gives a tracked file and an exact line of it. The script finds that line in the file on the base, else the answer becomes `keep`. The line shows the code exists; the owner's yes says it is enough. A close because the story is no longer wanted names the merged PR or story that replaced it, as in the pass today.
7. Shrink writes the lines left as "Done when" and what is done, with proof, to the log. Title and details keep the user's words.
8. Attended: one numbered list, settled first, each with its reason and proof; answers as in the triage pass (all, all but, none). Unattended (as #1172 value 16 defines it): only values 2 and 3 are written, by `trickster story triage settled`; the rest waits in the return report.
9. Undo: `trickster story triage undo` for the last round, `trickster story reopen <id> "<why>"` later. A reopened or refused proposal never returns on the same proof.
10. A story answered `keep` or `shrink` is read again only when the story changed, new script evidence appeared, or `checkDays` (default 14) passed and a merge touched a file it names. One that names no file: after `checkDays`. Hand-kept lists, running and held stories are never read.

Hook questions that close themselves (#1151)
11. A recorded verdict of the same role, APPROVED or CHANGES, closes that role's open "No verdict" question and its needs-you line. The log says which verdict. Another role's question stays.
12. A merge of the story's own PR closes every question the hook wrote on it, "No verdict" and "Round cap", with the note `closed by the merge of PR #<n>`. It records no ruling and no approval. A question or task by a person or agent stays, as today. `trickster story orchestrate --fix` does the same for stories merged before this.

A problem finds its fix (#852)
13. Exact match: a story keeps the cause it fixes as a key, command plus `normalize`d reason; for a red lane, command plus failing test name; for a slow test, its file. `trickster story idea "<text>" --cause "<cause line>"` stores it. The same key prints `Waiting on the board: <title> (#id)`.
14. Word match: `causeWords` (default 3) different words shared by the cause and the story's title, after the stop list. Prints `Maybe waiting on the board: …`. More than one story: none is printed.
15. Where: for `check`, `ship`, `merge` and `codex`, under the cause line. For a hook refusal never in the hook (time, noise): the next `trickster story orchestrate` names it. A story is named once per plan; a word match only for a cause that repeated (`lessonMin`).
16. The line carries `trickster story track move <id> <track> --first`. The orchestrator runs it for an exact match, and for a word match after reading the story. The story joins the open plan only if it blocks work now (`batch add --why`). An agent only reports it.

Knobs
17. Per work profile, settable per clone: `checkStories` (0 to 50; 0: no check), `checkDays` (1 to 90), `causeWords` (2 to 10; 0: exact only). The same defaults in every profile.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Hook questions close themselves | 2 |
| B | The board check | 4 |
| C | A problem finds its waiting fix | 3 |

One branch, one PR, in this order:
- A1 the verdict closes it (11) · A2 the merge and `--fix` close it (12)
- B1 evidence and settled rules (2, 3, 4) · B2 who is read, the knobs (5, 10, 17) · B3 `shrink`, the quote proof, undo (6, 7, 9) · B4 `settled`, skill text (1, 8)
- C1 key and `--cause` (13) · C2 matcher with the real texts (14) · C3 the lines (15, 16)

## Touches
**Files and callers**:
- A: `scripts/story/round-cap.js`, `scripts/hooks/agent-gates.js` (stop hook), `scripts/story/sync.js` (merged fact), `scripts/story/orchestrate.js`
- B: new `scripts/story/board-check.js`; `scripts/story/triage-proofs.js`, `scripts/story/triage-pass.js`, `scripts/story/triage-state.js`, `scripts/story/cli-inbox.js`, `scripts/story/batch.js`, `scripts/lib/config-work.js`, `skills/triage/SKILL.md`, `skills/orchestrate/batch.md`
- C: new `scripts/story/cause-match.js`; `scripts/lib/causes.js`, `scripts/story/lessons.js`, `scripts/story/inbox.js`, `scripts/story/cli-inbox.js`, `scripts/story/orchestrate.js`, `scripts/lanes/history.js`
- Note: new `docs/changes/1151-board-keeps-itself.md`

**Old tests**: `test/ship/dropped-verdicts.test.js`, `test/story/triage-pass.test.js`, `test/story/triage-proofs.test.js`, `test/unit/triage-caller.test.js`, `test/unit/triage-extra.test.js`, `test/unit/triage-rules.test.js`, `test/helpers/triage-pass.js`, `test/story/list-notes-batch.test.js`, `test/story/phase4-orchestration.test.js`, `test/unit/work-profiles.test.js`, `test/unit/story-management-skills.test.js`, `test/docs/orchestrate-skill.test.js`
**Lanes**: story, ship, unit, docs
**Build items**: 9
**Route**: risky (a stop hook, review state): security review
**Size**: `batch.md` is near its 6 KB limit: one pointer line; the check's text goes to `skills/triage/SKILL.md`.
**In flight**:
- #1172 first: shares `scripts/story/batch.js`, `scripts/story/cli-inbox.js`, `skills/orchestrate/batch.md`; its value 14 reads the open round cap that value 12 closes only after a merge.
- #895 first: no file shared.
- #1096: no file shared. #1175 part D: `scripts/lib/config-work.js`, other lines.

## Alternatives and non-goals
- An agent reads all stories each time: mostly unchanged ones. Declined.
- Close on any merged PR that names the story: 6 of 8 wrong. Declined.
- Not included: the next plan, punch-list notes (their own pass), a dashboard tile for the check (needs a target), GitHub issues, backfilling cause keys.

## Design probe
Uncovered: a Done story whose problem comes back: Not included.
General form: one pile, one proof check, one undo.
Wins: a story is read once; leftovers stop at the source.
Cost: the first pass is 84 stories (98 less 3 settled and 11 hand-kept lists), 9 runs at 10.
Changeability: a new settled rule is one entry in one file.

## Rollout
- No config FORMAT change: optional knobs with defaults. Answers live in `triage-pass.json`; an older pinned copy ignores the new fields.
- The first check in a clone is attended. Undo: the knobs at 0; part A by reverting.

## Contract
- New: `triage pack --board`, `triage settled`, `idea --cause`, the exit `shrink`, three knobs, two printed lines, the note of value 12.
- Kept: `story sweep`, the pass without `--board`, the text of the cause line, every hook's refusal bytes, the round count and the owner's round-cap answer before a merge.

## Test plan
Journey hook-questions (`test/story/hook-questions.test.js`):
  1. A reviewer stops twice without a verdict, then records one → its question and needs-you line are gone, the log names the verdict
  2. Another role's question, or a person's step → stays
  3. The PR merges with "No verdict" and "Round cap" open → both closed with the note, no approval or ruling recorded; before the merge the cap still refuses
  4. A story merged earlier with such a step → `orchestrate --fix` closes it, a second run changes nothing
Journey board-check (`test/story/board-check.test.js`):
  1. Main runs `triage pack --board` on a store with a built part, a twin and ten open stories → the settled ones are listed with PR or story, the group holds at most the knob, no Done story is in it
  2. The answer is checked and applied → closed and shrunk stories carry reason and proof; title and details unchanged
  3. A second run without changes → nothing to read; a changed story → that one only
Journey board-check-proof (`test/story/board-check.test.js`):
  1. A quote not on the base, an untracked file, a path outside the repository → keep, named
  2. Refused as settled: a docs-only PR, a version-only PR, an open step, an open part, a title naming two stories, a reopened story
Journey board-check-undo (`test/story/board-check.test.js`):
  1. Undo and reopen → the story is back and not proposed on that proof
  2. Refused: an agent runs apply or `settled` → told why, nothing written
  3. Race: a story changed after the pack → dropped and named
  4. Unattended → only settled ones written, the rest counted in the report
Journey cause-match (`test/story/cause-match.test.js`):
  1. A red check whose key a story holds → the line under the cause, once per plan
  2. A repeated hook refusal → no line in the hook, the line at the next `orchestrate`
  3. An unreadable story store → the command ends as before
Journey board-off (`test/story/board-check.test.js`): the knobs at 0 → no check, no word match
Rules (unit tests): `test/unit/board-check-rules.test.js` with `test/fixtures/board-check-22-12.json`, the 98 judged stories: no `keep` or `shrink` story is settled, at least #1122, #1123 and #1071 are. `test/unit/cause-match-rules.test.js` with the 19 real cause texts: at 3 words exactly one match, #1147; at 2 the false ones appear; stop words and two equal hits print nothing.
Test files: `test/story/hook-questions.test.js`, `test/story/board-check.test.js`, `test/story/cause-match.test.js`, `test/unit/board-check-rules.test.js`, `test/unit/cause-match-rules.test.js`

## Decisions

| Question | Recommendation |
|---|---|
| May a night run close stories? | Yes, only values 2 and 3: none of the 98 was wrong, and undo exists |
| May the merge close a round-cap question? | Yes: the PR is in, the question decides nothing any more |
| Word matches shown, or exact only? | Shown as "Maybe", at 3 words and only for a repeated cause |
| Which agent reads? | `trickster:tracker` as in the pass, on a stronger model at medium effort: judging code is more than sorting |

## Critique

## Status
Drafted 22-12, not reviewed, not built. Next: the critic, then the Q&A.
