<!-- template: spec v4 -->
# Settled questions close, and every small find is answered before the merge (#1151)

Feature: a hook's question closes when a verdict or a merge settles it; a reviewer's small find is fixed in the story, becomes one idea, or is dropped, before the merge.
Done when: A merge leaves no hook question and no unanswered find, and no list of small finds grows.
Targets: none (no screen changes).
Threat model: a sloppy agent, never a hostile one. Bug classes: a finding lost, a risk dropped, an agent deciding for the main conversation, a question closed that nobody settled, story text read as an order.
Goal: the user, 23-12: the smaller story model (#1191). This story comes first: it stops the pile of small finds that model does not have.
Who: reviewers (Claude and Codex) and the main conversation at each review; the user reads the ideas. Settings: none.
Reuse: `RC.ask` and `askNoVerdict` of `round-cap.js`; `Inbox.idea`; `validate` of `verdict-lows.js`; `changedOn` of `overlap.js`; the refusals of `review-refusal.js`.
Not included: the check of old stories against main (cut by the user 23-12: the clean start of #1191 replaces it); clearing the 392 old finds (the clean start); #852 (cause matching).

| Word | Means |
|---|---|
| Find | something a reviewer saw that is a risk (loses data, passes a gate) or that a user would meet |
| Low | a find in a file this story does not change: `--low`, a risk with `--risk` |

## Use cases
- A verdict arrives after the hook asked for it → Spec value 1
- A story merges with a hook question still open → Spec value 2
- A merge overtakes a round cap with open findings → Spec value 3
- A second review sees one more small fault → Spec value 4
- A find arrives while a train runs → Spec value 6
- A review sees a small fault in the story's own files → Spec value 4
- A review sees one in another file → Spec value 5
- A small find is a risk → Spec value 5
- Nobody answered a find → Spec value 6
- An agent sees something only a picky reader would notice → Spec value 4
- Someone writes on an old punch list → Spec value 7
- A test is slow or flaky → Spec value 8

## User journeys
First and daily:
- 1. A reviewer stops without a verdict, the hook asks 2. it records one 3. the question is gone. → test: hook-questions
- 1. A review names a find in another file 2. the main conversation answers `idea` 3. the merge goes through, one line stands under Ideas. → test: lows
Failure and recovery:
- 1. A find has no answer 2. the merge stops and prints the command, at night too 3. answered, it merges. → test: low-gate
- 1. An older version left questions on merged stories 2. `orchestrate --fix` closes them once. → test: hook-questions
Another person or machine:
- 1. A subagent answers a find 2. refused. → test: lows
- 1. A PR is merged on GitHub by hand 2. `story status` names its unanswered find. → test: low-gate
Leaving and off:
- 1. A note goes to an old punch list 2. refused, its old notes still show. → test: list-notes

## Spec values

Hook questions that close themselves
1. A recorded verdict of the same role, APPROVED or CHANGES, closes that role's open "No verdict" question and its needs-you line. The log says which verdict. Another role's question stays.
2. A merge of the story's own PR closes the questions the hook wrote on that story before the merge, with the note `closed by the merge of PR #<n>`. It records no ruling, verdict or approval.
   - Never on a reopened story, and never a question asked after the merge.
   - It happens before the merge's log entries are written, so "Step home" does not name these questions.
   - A merge outside the gate closes them too; for "No verdict" the note adds `no verdict was recorded`.
   - A part's PR closes only that part's questions, not the main story's. A question or task by a person or agent stays, as today.
   - `trickster story orchestrate --fix` does the same for stories merged before this.
3. The findings of a round-cap question stay readable in the closed question. Neither a merge nor `--fix` makes an idea of them: most were fixed before the merge.

Small finds
4. The same table as in the story model's rules ("A small find"), in rule `review-buckets`:

   | Case | What happens |
   |---|---|
   | Neither a risk nor met in natural use | not reported, not filed |
   | A risk or a fault a user would meet, in files this story changes | fixed in this story, before the approval |
   | The same, in other files | one line under Ideas, with the file; a risk is also told to the user |

   - Reviewers report once, all together. The finds in the same files are one last batch: fixed, checked, then approved.
   - There is one such batch at most. After it only a risk, or a fault the fix itself made, asks for changes again; any other find in the story's own files is written down and answered (idea or drop) before the merge.
   - The script's part: `--low` naming a file the story changed is refused, nothing recorded, while no reviewer's CHANGES stands at an earlier commit: "A/input.txt is changed by this story: name it as a finding with CHANGES". `--risk` for such a file is always refused. A CHANGES at the same commit is the batch still open.
   - Only the reviewer can tell a fault of the fix; it names it as a finding.
   - Codex reads the rule in its prompt. A low or risk of its answer in the story's own files is recorded, the review is never refused.
   - "Changed" is the diff from the base to the verdict's `--sha`. Git failed is not "no changes": the low is recorded with "changed files not read: own files not checked".
5. `trickster verdict` writes each low as its own `low` fact (story, file, text, sha, risk), also when the verdict itself is a duplicate, and prints how to answer it. Its id is its order among the story's lows; the same file and text again is not new. Codex answers with `risks` beside `lows`.
   The main conversation answers once; a subagent is refused by the command and by the guard hook, as for `notes --take`:
   - `trickster story low <id>.<n> idea`: one idea "from #<id>: <file>: <text>". A risk's idea starts with "Risk:" and the command says to tell the user.
   - `trickster story low <id>.<n> "drop <reason>"`: refused for a risk.
   - Never a story, and no `fixed`: what is fixed in the story is a finding, and its answer is the approval.
6. A merge (single, train, auto) waits while a low has no answer and names each with its command, at night too. They are read once more right before the merge: in `mergePr` for a single one, in `stillMay` for a train, where that one PR leaves and the others go on. After a merge outside the gate `story status` names them.
7. Old punch lists are closed to new finds: `fileLows` goes, and `story log <list> --kind note` is refused for everyone with "a find is one line under Ideas: trickster story idea …". Their content stays until the clean start: they show as today, `story notes --for` still offers and takes them, the triage pass packs and counts none.
8. Slow and flaky tests stay as they are: the runs and what was reported live in the test history file. Its script still copies them to "Punch list: tests"; that copy goes with the lists (#1191, second story).

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Hook questions close themselves | 2 |
| B | Small finds are answered before the merge | 4 |

- A1 the verdict closes it (1) · A2 the merge and `--fix` close it (2, 3)
- B1 lows recorded, own files refused, `--risk`, Codex `risks` (4, 5) · B2 `story low`, its guard (5) · B3 the merge waits, status (6) · B4 old lists closed, texts, change note (4, 7)
- One branch, one PR. A and B share no file and can be built side by side; B1 to B4 one after the other.

## Touches
**Files and callers**:
- A: `scripts/story/round-cap.js`, `scripts/hooks/agent-gates.js` (inside `judge`'s list change), `scripts/story/sync.js` (`applyFact` before `mergeEntries`), `scripts/story/orchestrate.js`
- B: `scripts/story/verdict.js`, `scripts/story/verdict-record.js`, `scripts/story/verdict-lows.js`, `scripts/story/overlap.js` (exports `changedOn`; null when git failed, its two callers read that as none), `scripts/story/facts.js` (kinds `low`, `low-answer`), `scripts/codex/review.js`, `scripts/story/cli-more.js`, `scripts/story/cli-inbox.js`, `scripts/story/list-notes.js` (`dueNotes` gives none), `scripts/hooks/fact-guard.js`, `scripts/story/status.js`, `scripts/ship/review-refusal.js`, `scripts/ship/merge.js`, `scripts/ship/train.js` (`stillMay`, also read by `train-github.js`)
- Texts: `rules/review-buckets.md`, `rules/agent-reports.md`, `agents/card-reviewer.md`, `agents/security-reviewer.md`, `skills/orchestrate/notice.md`, `skills/codex/SKILL.md`, `docs/rules/team-playbook.md`; new `docs/changes/1151-board-keeps-itself.md`

**Old tests**: changed: `test/codex/codex-reviews.test.js`, `test/story/verdict-lows.test.js`, `test/story/list-notes.test.js`, `test/story/list-notes-guards.test.js`, `test/unit/list-notes-rules.test.js`, `test/unit/loosen-reviewers.test.js`; deleted: `test/story/list-notes-batch.test.js` (packing of notes)
**Lanes**: story, ship, merge, codex, unit, docs
**Build items**: 6
**Route**: risky (hooks, review state, merge gate): security review
**In flight**:
- #1189 lands first: `sync.js` (its `reopenFolded` stands beside the merge code of A2), `cli-inbox.js`, `merge.js`, `review-buckets.md`.
- #1101 lands first: `orchestrate.js`, `notice.md`, `agents/security-reviewer.md`.

## Alternatives and non-goals
| Rejected | Why |
|---|---|
| File each find as an idea at once, no answer | 392 finds came that way, most in the seconds after an approval |
| An answer `fixed <sha>` with a check of the commit | only findings are fixed here, and the reviewer approves those |
| Delete the punch-list code now | #1191 deletes it with triage; doing it here is the same work twice |

## Design probe
Uncovered: a find in a file another open story changes: an idea, that story's spec is shown it by #1191.
General form: a question is closed by the event that settles it; a find has one answer.
Wins: leftovers stop at the source.
Cost: one command per find in another file; a review with a small fault in its own files takes the fix round, once.
Changeability: a new answer is one word in `verdict-lows.js`.

## After the smaller story model
| Built here | Then |
|---|---|
| Values 1 to 6 | stay: they read facts, steps and ideas, never the batch, a track or `plan.json` |
| Value 7: one refusal, one line in `dueNotes` | go with the lists |
| Removed here: `fileLows` | the only writer of finds that needs `plan.json` and the track "General", so #1191 can remove both |

## Rollout
- No config FORMAT change, no new setting. Older verdicts have no lows to answer.
- Undo: revert; open `low` facts are then unread.

## Contract
- New: `story low`, `--risk`, Codex `risks`, the facts `low` and `low-answer`, the note of value 2.
- Changed: `--low` for a file of the story is refused; a note on a punch list is refused.
- Gone: `docs/specs/triage-pass.md` value 11 (packing notes).
- Kept: the pass itself, other hook refusals, the round count, the owner's round-cap answers, `story notes`.

## Test plan
Journey hook-questions (`test/story/hook-questions.test.js`):
  1. A reviewer stops twice, then records a verdict → its question and needs-you line are gone; another role's stays
  2. The PR merges with both open → both closed with the note, the findings readable in it, no idea, not in "Step home", no approval recorded
  3. A merge outside the gate → closed, the note says so
  4. A part's PR merges → the main story's question stays, as do a reopened story's, a later one, a person's step
  5. A story merged before this version; `orchestrate --fix` twice → closed, no idea
Journey lows (`test/story/lows.test.js`):
  1. APPROVED with ten long lows and a risk → each whole and numbered; run again → only a missing one is added
  2. A low or risk in a file the branch changed, with either verdict → refused, nothing recorded
  3. After a CHANGES at an earlier commit → an own-file low is recorded, an own-file risk refused; beside a CHANGES at the same commit → refused
  4. The changed files at the verdict's sha: read, none, git failed → three different answers
  5. A subagent's real call of `story low` → the guard hook refuses, the main conversation's passes
  6. Idea and drop; a second answer, `drop` of a risk or without a reason, another word, a subagent → refused; an answered low is not asked again
Journey low-gate (`test/merge/low-gate.test.js`):
  1. Unanswered → merge, auto merge and train refuse and name it, at night too; answered → merges; a low that arrives during the wait → refused
  2. One arrives while the train runs → that PR leaves, the others merge
  3. Merged on GitHub → status names it until answered
Journey list-notes (`test/story/list-notes.test.js`):
  1. A note by the main conversation or an agent → refused, the list unchanged; show, `--for` and `--take` as before
Rules: `test/story/verdict-lows.test.js` (form of a low), `test/codex/codex-reviews.test.js` (`risks`; the rule in the prompt, a stray own-file low recorded), `test/unit/list-notes-rules.test.js` (no note packed), `test/unit/loosen-reviewers.test.js` (texts)
Test files: `test/story/hook-questions.test.js`, `test/story/lows.test.js`, `test/merge/low-gate.test.js`, `test/story/list-notes.test.js`, `test/story/list-notes-guards.test.js`, `test/story/verdict-lows.test.js`, `test/codex/codex-reviews.test.js`, `test/unit/list-notes-rules.test.js`, `test/unit/loosen-reviewers.test.js`

## Critique
Critic: spec-reviewer at 1497954cd5dc213a999e444caacd0cd6b003f70b, 6 findings
- 1 taken: each small fault in the story's own files could ask for another round → Spec value 4, one batch at most
- 2 taken: ideas made of findings that were already fixed → Spec value 3
- 3 taken: a stray low would have thrown away a Codex review → Spec value 4
- 4 taken: `story low` was refused only by the command → Spec value 5
- 5 taken: a late low would have stopped the whole train → Spec value 6
- 6 taken: which commit "changed" means, and a failed git → Spec value 4

Earlier critics, 22-12 (5a05c5d5, 8 findings on the bigger spec; 305929f1, 5 findings on small finds). What still applies:
- The merge closes too much → Spec value 2
- Lows inside the verdict fact are clipped, lost on a duplicate → Spec value 5
- "Done when a later commit" proves nothing → no `fixed` answer any more
- A knob too many → none
- A low can arrive while the merge waits → Spec value 6
- Lists still grow → Spec value 7
Owner: recommended answers, unattended 23-12, values 7c00919b, main fdd08889a

## Status
- 23-12: cut by the user to hook questions and small finds; values, parts and tests changed, so the yes of 22-12 no longer covers it. The new yes was given unattended (Critique, `Owner:`); built on `docs/a-1151-board-keeps-itself` (PR 614), in review.
