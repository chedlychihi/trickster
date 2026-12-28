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
Who can do what: reviewers record a cause (as today); anyone may read the tally; a line is written only on the user's yes.
Created / changed: nothing new is stored; a yes adds one line to a rule file the project already has.
Ends / cleanup: a line that became a check leaves; `lessonMin` 0 lists nothing.
Settings: `work.profiles.<name>.lessonMin` (exists, default 2, 0 off).
Notifications: the proposal is one of the at most 3 improvements at a session's end or a night's end.
Reuse: `trickster verdict --classes` and its verdict fact; `scripts/story/lessons.js:run` (extended); rule `playbook-homes` for the line's home; knob `lessonMin`. New: no command, fact, file, setting or hook.
Not included: causes of red checks, of spec critiques and of Codex's second opinion; counting over two clones (the lines are shared); limits per job; job kinds; cleaning up old names.
Open questions: see `## Open questions`.

## Today
Read on 28-12.

| Piece | State |
|---|---|
| A reviewer names each finding (`--classes`) | exists, stored in the verdict fact |
| "A class seen twice goes to a lesson home" (rule `playbook-loop`) | written, but nothing counts across stories |
| Names shown to reuse | only this story's, and to whoever starts the reviewer, not to the reviewer (`scripts/hooks/agents-status.js`) |
| Homes that builders read (`playbook.team`, `.claude/rules/` with `paths:`, `taste.md`) | exist |

- This repository's facts: 681 verdicts hold 1047 different names, 121 of them used more than once.
- The same mistake is spelled "stale doc" (21), "stale docs" (15) and "stale text" (7), counted per verdict.

## Use cases
- A reviewer says why a mistake was made, in words used before → Spec value 1
- The user sees what came back and gets one line to agree → Spec value 3
- A builder reads the line when it works on such files → Spec value 4
- A line is broken again → Spec value 5
- Another project keeps its own lines → Spec value 4

## User journeys
First and daily:
- 1. two stories get the same cause 2. it is proposed at the session's end 3. the user says yes 4. the next builder reads the line → test: lesson-loop
Failure and recovery:
- 1. the cause comes back after its line 2. it is shown as "came back" → test: lesson-loop
Another person or machine:
- 1. the line is merged 2. a second clone's builder reads it, its reviewer sees it in the list → test: lesson-loop
Leaving and off:
- 1. `lessonMin` is 0 2. no cause is listed → test: lesson-loop

## Parts
One part.

| Part | One concern | Build items |
|---|---|---|
| A | A repeated cause is seen, and its line is read | 3 |

## Spec values
1. **The class is the cause.** A reviewer names why the mistake was made, in a few general words that would fit another story (`copied helper`, not `wrong path in cards.js`). Same `--classes` flag, any reviewer, any kind of story.
2. **The reviewer sees the names first.** Before its verdict it runs `trickster story lessons` and takes a listed cause when one fits.
3. **`story lessons` also lists causes**, below the refusals:

   | Line in the output | Content |
   |---|---|
   | `<n> stories: <cause> (#a, #b)` | the 15 causes with most stories, then the 15 newest others; at most 5 numbers each |
   | ` - propose a line` | `lessonMin` or more stories, a finding in this stretch (`--since`, as today), no line yet |
   | ` - came back` | a line exists and a finding is dated after the line's day |
   | `<file>: <line>` | every lesson line of the project |

   - Names are compared without case. `none` and the call for a security look are no causes.
4. **One line, in a home that exists.** For each "propose a line" the main conversation reads those stories' reviewer hand-offs and proposes one line with its home, the first that fits:
   - a script can catch it: a check, as a story (rule `playbook-homes`, row 2);
   - a screen: `docs/rules/taste.md`;
   - only some files: `.claude/rules/<area>.md` with `paths:`;
   - else: the team playbook.
   - The line ends `(lesson: <cause>, <yyyy-mm-dd>)`. It is written only on the user's yes, and ships like any rule change.
   - No: nothing is written; the cause is proposed again only with a new finding.
   - Unattended: the proposal goes into the return report.
   - Marks are read from `CLAUDE.md`, the team playbook, `docs/rules/` and `.claude/rules/`, tracked files only. These are added to trickster's own rules, never instead.
5. **A broken line never gets a second line.** A reviewer records the break under the line's cause. On "came back" the main conversation proposes to make that line better at the same size, or to make it a check (the line then leaves).

## Open questions
1. Where does an agreed line go?
   - **Into the rule files the project already has (recommended).** A line for some files goes into that area's rule file; only builders on those files read it.
   - Into one new lessons file in `docs/rules`: easier to read in one place, but it needs new code to hand each job its lines.
2. Do mistakes behind a red check count too?
   - **Not yet (recommended).** The check already catches them.
   - Yes: the ci-fixer records a cause, which needs a new command.
3. When is a line proposed?
   - **At the session's end and the night's end (recommended).** It joins the improvements you are asked about anyway.
   - At once when the second finding arrives: earlier, but it interrupts.

## Touches
**Files and callers**:
- `scripts/story/lessons.js` (`run`, caller `scripts/story/cli.js`): the causes and the marked lines.
- `rules/agent-reports.md` "Verdicts": values 1, 2, 5 (all reviewers read it).
- `rules/playbook-loop.md`: the "seen twice" line names `story lessons`, the mark and the homes.
- `skills/orchestrate/batch.md` "Night's end", `skills/session-end/SKILL.md` step 6: run it, propose.
- `docs/features/how-trickster-learns.md` (the Lessons row), new `docs/changes/982-lessons-reach-builders.md`.

**Gone or changed**: changed `trickster story lessons` output (more lines below the refusals); changed the meaning of a class (cause, not symptom).
**Old tests**: none: `test/codex/gate-lessons.test.js` asserts refusal lines only, which stay.
**Lanes**: codex, story, docs
**Build items**: 3
**In flight**:

| Story | Shared | Order |
|---|---|---|
| #1483, being built | `batch.md` | either way, the second merges |
| #1490, one reader (Inbox, no spec) | how verdicts are recorded | this lands first; the one reader keeps `--classes` |
| #1433, Codex second opinion | none (it replaces `codex/review.js`, not touched here) | either way |
| #1174, texts | the rule and skill files | after this |
| #1078 | none found | either way |

## Alternatives and non-goals
| Option | Result |
|---|---|
| A new fact per finding with file and cause, a lessons file, a fit per job (the earlier spec) | dropped: the class, the area rules and `paths:` already do this |
| A list of fixed cause names | dropped: no list fits every project |
| Names pushed by the start hook | dropped: it reaches the starter, not the reviewer; one command reaches both |

## Design probe
Uncovered: a mistake nobody names at review (red checks, spec critiques) → Not included
General form: every verdict's class, whatever records it; any rule file with the mark.
Wins: the rule "seen twice goes to a home" starts to work, with data already recorded.
Cost: one command per review; one question in a batch already asked.
Changeability: the next change goes into `lessons.js`.
Loop: opens with the second story of a cause; closes with the line or the check; a new finding shows it again, so the user notices it open.

## Rollout
No format change; old verdict facts count at once. Undo: `lessonMin` 0, or revert.

## Contract
- Kept: `verdict --classes`, the refusal lines of `story lessons`, the design-fix rule (one story's rounds).
- New: the cause lines and lesson lines in `story lessons`; the mark `(lesson: <cause>, <date>)`.

## Test plan
Journey lesson-loop (`test/story/lessons-causes.test.js`):
  1. CHANGES with one cause on two stories → `2 stories`, both numbers, "propose a line"; one story → no proposal
  2. A marked line in `.claude/rules` → listed with its file, no proposal; a later finding → "came back"; the same day → not
  3. Refused: an untracked file with a mark → not listed
  4. Cleanup: `lessonMin` 0 → no cause listed; findings before the stretch → listed, no proposal
Rules (unit tests): case ignored; `none` and the security-look call skipped; 15 most used, then 15 newest.
Not tried: a reviewer agent running `story lessons` from its own worktree.
Test files: `test/story/lessons-causes.test.js` (new, into the story lane)

## Critique
This version replaces the design the earlier critics read; it has not been read by a critic yet.

## Status
- 28-12: rewritten as one simple loop (the user's answer). Next: critic, the three open questions, the user's yes.
