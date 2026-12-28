<!-- template: spec v4 -->
Feature: A mistake found twice becomes one line the next builder reads (#982)
Done when: A mistake seen in two stories reaches the next job on those files as one line, or becomes a check.
Targets: none
Goal: the user: a mistake a reviewer found twice is not built a third time.
Concepts: problem recurring defect; design feedback loop (root cause analysis); implementation cause tally; code class, lesson line
What it is: A repeated mistake becomes one warning line that builders read.
Why: Reviewers name each mistake, but no one sees that two stories had the same one.
How it works for you: You are shown the repeated cause with a proposed line, and you say yes or no.
What changes: After your yes, builders read the line, and a reviewer names it when it is broken again.
Who: reviewers name causes; builders, test-writer, ci-fixer and Codex read lines; the user says yes or no.
Who can do what: reviewers record a cause (as today); a line is written only on the user's yes; only the main conversation records a no.
Created / changed: a yes adds one line to a rule file the project already has; a no adds one decision entry to a story's log.
Ends / cleanup: a line that became a check leaves with that check's merge; `lessonMin` 0 lists nothing.
Settings: `work.profiles.<name>.lessonMin` (exists, default 2, 0 off).
Notifications: proposals count in the at most 3 improvements at a session's end or a night's end.
Reuse: `trickster verdict --classes` and its verdict fact; `scripts/story/lessons.js:run` (extended); `scripts/hooks/review-notes.js:tell` (extended); `trickster story log --kind decision`; rule `playbook-homes`; knob `lessonMin`. New: no command, fact kind, file, setting or hook.
Not included: causes of red checks, of spec critiques and of Codex reviews; counting over two clones (the lines are shared); limits per job; job kinds; renaming old classes.
Open questions: see `## Open questions`.

## Today
Read on 28-12.

| Piece | State |
|---|---|
| A reviewer names each finding (`--classes`) | exists, stored in the verdict fact |
| "A class seen twice goes to a lesson home" (rule `playbook-loop`) | written, but nothing counts across stories |
| Names shown to reuse | only this story's, and to whoever starts the reviewer (`scripts/hooks/agents-status.js`) |
| Text written into a reviewer's own context at its start | exists: the earlier-notes line (`scripts/hooks/review-notes.js`, `tell`) |
| Homes that builders read (`playbook.team`, `.claude/rules/` with `paths:`, `taste.md`) | exist |

- This repository's facts hold 1052 different names; 48 are used in two or more stories.
- The same mistake is spelled "stale doc", "stale docs" and "stale text".

## Use cases
- A reviewer says why a mistake was made, in words used before → Spec value 1
- The user sees what came back and gets one line to agree → Spec value 4
- A user says no and is not asked again without news → Spec value 3
- A builder reads the line when it works on such files → Spec value 4
- A line is broken again → Spec value 5
- Another project keeps its own lines → Spec value 4

## User journeys
First and daily:
- 1. two stories get the same cause 2. it is proposed at the session's end 3. the user says yes 4. the next builder reads the line → test: lesson-loop
Failure and recovery:
- 1. the cause comes back after its line 2. it is shown as "came back" → test: lesson-loop
Another person or machine:
- 1. the line is merged 2. a second clone's builder reads it, its reviewer is handed it → test: lesson-loop
Leaving and off:
- 1. `lessonMin` is 0 2. no cause is listed and no reviewer is handed one → test: lesson-loop

## Parts
One part.

| Part | One concern | Build items |
|---|---|---|
| A | A repeated cause is seen, and its line is read | 3 |

## Spec values
1. **The class is the cause.** A reviewer names why the mistake was made, in a few general words that would fit another story. Same `--classes` flag, any reviewer, any kind of story.

   | Before | After |
   |---|---|
   | stale doc | text not searched for the old name |
   | untested branch | new condition built without its test |
   | stale PR body | PR text not rewritten after a fix |

2. **The reviewer is handed the names.** At its start (SubagentStart) one line in its own context holds every counted cause and every lesson line, with or without earlier notes. It reuses a listed cause when one fits.
3. **`story lessons` counts causes**, below the refusals, from one function that value 2 uses too.
   - Counted: verdicts from one fixed date on, the day this lands (a constant in the code). `--since` does not apply to causes.
   - Listed: every counted cause with its stories, and every lesson line. Case is ignored; `none` and the call for a security look are no causes.
   - A cause is **open** when it has `lessonMin` or more stories and a finding newer than its last answer.
   - The last answer is the line's date (yes) or the decision entry `no lesson: <cause>` (no), on one of its stories, archived ones included.
   - At most 3 are asked, most stories first; the rest stay open.
   - Names that mean the same: the main conversation treats them as one cause when it proposes. A yes uses one name; a no is recorded for each.
4. **One line, in a home that exists.** For an open cause the main conversation reads those stories' reviewer hand-offs and proposes one line with its home, the first that fits:

   | The line | Home | Who reads it |
   |---|---|---|
   | a script can catch it | the team playbook until the check merges (rule `playbook-homes`, row 2) | builder, test-writer, Codex |
   | about a screen | `docs/rules/taste.md` | builder and test-writer on a screen change |
   | its files can be named | `.claude/rules/<area>.md` with `paths:` (preferred) | builder, test-writer, ci-fixer, Codex on those files |
   | else | the team playbook | builder, test-writer, Codex |

   - The line ends `(lesson: <cause>, <yyyy-mm-dd>)`, is written only on the user's yes and ships like any rule change.
   - "Make it a check": the marked line is written at once; the check's story removes it at its merge.
   - Unattended: the proposal goes into the return report; nothing is written or recorded.
   - Marks are read in the main checkout from `CLAUDE.md`, the team playbook, `docs/rules/` and `.claude/rules/`, tracked files only. They are added to trickster's own rules, never instead.
5. **A broken line never gets a second line.** A reviewer records the break under the line's cause.
   - It **came back** when the reviewed commit already holds that line with that date. A commit that cannot be read counts as no break.
   - Then the main conversation proposes to make the line better at the same size, with a new date, or to make it a check.
   - A no is recorded as in value 3.

## Open questions
1. You said a project's own lines live in `docs/rules`. There, builders read only the team playbook and, for screens, `taste.md`. A file in `.claude/rules` is read by the helpers that build those files. Where should a line about some files go?
   - **Into `.claude/rules` for those files (recommended).** Only builders on those files read it, and the helper that fixes red checks reads it too. Other lines stay in `docs/rules`.
   - Always into `docs/rules`: one place, but every builder reads every line, and the helper that fixes red checks does not see it.

## Touches
**Files and callers**:
- `scripts/story/lessons.js` (`run`, caller `scripts/story/cli.js`): the causes, the open ones, the marked lines.
- `scripts/hooks/review-notes.js` (`tell`, caller `agents-status.js` `begin`): the causes line.
- `rules/agent-reports.md` "Verdicts": values 1 and 5.
- `rules/playbook-loop.md`: the "seen twice" line names `story lessons`, the mark, the homes and the no entry.
- `skills/orchestrate/batch.md` "Night's end", `skills/session-end/SKILL.md` step 6: run it, propose.
- `docs/features/how-trickster-learns.md` (the Lessons row), `docs/features/night-and-away.md:79` (what `lessonMin` covers), new `docs/changes/982-lessons-reach-builders.md`.

**Gone or changed**: changed `trickster story lessons` output (more lines below the refusals); changed the meaning of a class (cause, not symptom); changed the text a reviewer gets at its start.
**Old tests**: none. Kept: the words `test/codex/gate-lessons.test.js:203-206` pins (`story lessons` and "same 3" in `batch.md`, `playbook-loop.md`, `lessonMin` in `night-and-away.md`); `test/story/review-notes.test.js`.
**Lanes**: codex, story, docs
**Build items**: 3
**Route**: risky (a hook, text that reaches reviewers): security review
**In flight**:

| Story | Shared | Order |
|---|---|---|
| #1483, being built | `batch.md` | either way, the second merges |
| #1490, one reader (Inbox, no spec) | how verdicts are recorded | this lands first; the one reader keeps `--classes` and gets the causes line |
| #1433, Codex second opinion | none | either way |
| #1174, texts | the rule and skill files | after this |
| #1078 | none found | either way |

## Alternatives and non-goals
| Option | Result |
|---|---|
| A new fact per finding with file and cause, a lessons file, a fit per job (the earlier spec) | dropped: the class, the area rules and `paths:` already do this |
| A list of fixed cause names | dropped: no list fits every project |
| The reviewer runs `story lessons` itself | dropped: the start hook already writes into its context |
| A cap on the names handed over | dropped: a cut name cannot be reused |

## Design probe
Uncovered: a mistake nobody names at review (red checks, spec critiques) → Not included
General form: every verdict's class, whatever records it; any rule file with the mark.
Wins: the rule "seen twice goes to a home" starts to work.
Cost: one line in each reviewer's start, which grows with the causes; one question in a batch already asked.
Changeability: the next change goes into `lessons.js`.
Loop: opens with the second story of a cause; closes with a yes or a no; a newer finding opens it again, and an unasked one stays open.

## Rollout
No format change. Verdicts from before the fixed date are not counted. Undo: `lessonMin` 0, or revert.

## Contract
- Kept: `verdict --classes`, the refusal lines of `story lessons`, the earlier-notes line, the design-fix rule (one story's rounds).
- New: cause and lesson lines in `story lessons`; the causes line at a reviewer's start; the mark `(lesson: <cause>, <date>)`; the decision text `no lesson: <cause>`.

## Test plan
Journey lesson-loop (`test/story/lessons-causes.test.js`):
  1. CHANGES with one cause on two stories → `2 stories`, both numbers, open; one story → listed, not open
  2. A marked line in `.claude/rules` → listed with its file, not open
  3. A finding on a commit that holds the line → "came back"; on a branch cut before the line or before its new date → not
  4. `no lesson: <cause>` → not open; one newer finding → open again; four open causes → the 3 with most stories asked, the fourth stays open
  5. A reviewer's real SubagentStart with no earlier notes → its context holds the causes and lines
  6. Refused: an untracked file with a mark → not listed
  7. Cleanup: a verdict dated before the fixed date → not counted; `lessonMin` 0 → no cause listed, the reviewer gets no line
Rules (unit tests): case ignored; `none` and the security-look call skipped; most stories first.
Test files: `test/story/lessons-causes.test.js` (new, into the story lane)

## Critique
Critic read 627b3e0c0, 8 findings
- 1 taken: no cap on names; the main conversation joins names that mean the same → Spec value 2, Spec value 3
- 2 taken: no stretch; open by the last answer, a no is a decision entry → Spec value 3
- 3 taken: one fixed start date, before and after pairs → Spec value 1, Spec value 3
- 4 taken: the start hook hands the names over → Spec value 2
- 5 taken: an improved line gets a new date; a break needs the line in the reviewed commit → Spec value 5
- 6 taken: a check keeps its line until it merges → Spec value 4
- 7 taken: the area file is preferred → Spec value 4
- 8 taken: facts, the knob's doc, the pinned words, `lessonMin` 0 → Spec value 3

## Status
- 28-12: rewritten as one simple loop (the user's answer), critic findings taken. Decided as recommended: red checks not yet; proposals at the session's end and the night's end. Next: the open question, the user's yes.
