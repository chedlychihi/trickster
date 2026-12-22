<!-- template: spec v4 -->
# Lessons reach builders: what one job learned makes the next one right the first time (story #982)

Goal: a mistake costs one fix round, not one per story, whichever person or model does the next job: the training part of "Speed is the result" (#1178).
Done when: A mistake seen in two stories reaches the next job on those files as one line, or becomes a check.
Targets: none (no screen changes).
Reuse: `scripts/lib/traps.js` (queue, checks, docs PR), `recordProblems` (`scripts/story/retro-log.js`), `trickster story lessons`, `covers` (`scripts/story/cards.js`), `namedFiles` (`scripts/story/stale-specs.js`), knob `lessonMin`. New: no store, no agent, no hook.
Not included: corrections by the user (#1128), small findings (#1151), a new number (#1178 has it), lessons for the main conversation (its playbook), repeated gate refusals (#891 has them).
Route: risky (the verdict command, text that reaches agents).

## Where the loop breaks today
Read 22-12 from the story list of this clone, `trickster story lessons` and `retro gather`. Entries go back to 01-12, reviews to 30-11.

| Step | Count | Break |
|---|---|---|
| Finding named | CHANGES at 199 commits in 124 of 348 reviewed stories; the log names a class for 31 stories | the cause is asked nowhere |
| Class compared | 45 class names, none with the same spelling in two stories; by meaning, "a text or claim is stale or false" stands in 6 | "seen twice" cannot fire on spelling |
| Red check | 363 entries in 216 stories; they say `red`, `Light check red` or the lane | what was red, not why it was made |
| Read back | 1,228 problem entries, 0 closed; 139 are corrections, 36 of them mention builders, tests or worktrees | recorded, read by nobody |
| Lesson written | `traps flush` never wrote its file: it is on no branch | no agent text names that file either: a line there would reach nobody |
| Lesson read | 21 core traps, all read by every role; the team playbook has 46 lines, no maker reads it before #895 | the same list for every job |
| Lesson obeyed | since 19-12: 218 refusals for `sleep`, 88 for `inline script`, both told first | text alone does not stop a habit |
| Lesson leaves | no trap carries the mark "(no longer seen)" the rule asks for | only grows |

- The main break: recorded, never read. The second: read, but not for this job.
- Example: "stale or false text" was named on 06-12 (#703) and 16-12 (#973). A line then would have stood before #1028, #1085, #1096 and #1139, which got the same finding. That they would have obeyed it is not proven.

## Use cases
- A builder wants the known mistakes of these files when the job starts → Spec value 4
- A reviewer wants to say why a mistake was made when they ask for a change → Spec value 1
- The main conversation wants to see what came back when a batch ends → Spec value 2
- A user wants no list to work through when lessons are written → Spec value 7
- A user wants old lessons gone when a check catches the mistake → Spec value 6
- A teammate or another model wants the lesson when others learned it → Spec value 3
- A project wants to keep its own lessons when trickster updates → Spec value 8

## User journeys
First and daily:
- 1. two stories get the same kind of finding 2. at Batch done both stand in one list 3. one line is written 4. the next job on those files shows it → test: lesson-loop
Failure and recovery:
- 1. the mistake comes back although it was told 2. the list says `[told]` 3. a check replaces the line → test: lesson-told
Another person or machine:
- 1. the line is merged 2. a second clone starts a job on those files 3. it shows the same line → test: lesson-loop
Leaving and off:
- 1. a line is old, or its files are gone 2. the next flush takes it out → test: lesson-leaves
- 1. `lessonMin` is 0 2. nothing is listed or shown → test: lesson-leaves

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | A finding is recorded with its cause, and read back | 2 |
| B | A line reaches the job it fits, and leaves | 3 |
| C | The texts | 1 |

One branch, one PR: A1 verdict and ci-fixer record (1) · A2 the list (2) · B1 the line with its files (3) · B2 `traps for`, card and Codex (4) · B3 leaving, the knob (6) · C1 texts and change note (5, 7, 8).

## Spec values
1. **Recorded with its cause.** One form, for reviewers and Codex: `--classes "<class> @ <file>: <why it was made>"`, more than one split by `;`.
   - Needed for CHANGES by a card, security or lens reviewer. Without it, or with a file that is not in the reviewed commit or its diff: refused with an example, nothing recorded. APPROVED and `none` stay as they are.
   - Each class becomes one entry on the story, signal `class`: subject the class, evidence the file, cause the why. The same class in a later round of that story adds to its count.
   - The verdict fact and the check for a repeated class use the name before ` @ `, as today.
   - The ci-fixer writes the same entry: `trickster story retro log <id> --signal class --subject "<class>" --cause "<why>" --evidence "<file>"`. Beside `correction`, the one signal a subagent may write.
2. **Read back.** `trickster story lessons` gets a second block: `Findings: <n> in <m> stories`, then a line per open entry, newest first, at most 40: `#<id> <class> (<file>): <why>`.
   - ` [told: <first five words>]` follows when a merged line fits that file and is older than the entry. A hint: the reader judges if it is the same mistake.
   - The main conversation groups by meaning, not by spelling. Two different stories make a lesson; twice in one story does not.
   - An entry seen in one story only closes by itself after `days` (value 6).
3. **One line, with its files.** `trickster traps add "<line>" --fits "<glob>, <glob>" --from "#<id> <class>"`, `--from` once per finding.
   - It lands in the project's traps file (`traps.file`, default `docs/agent-traps.md`) as `- [<globs>] <line> (seen <yyyy-mm-dd>)`, by the docs PR that `traps flush` makes today.
   - `--fits all` is for a mistake that has nothing to do with files. A glob that fits no tracked file is refused.
   - `--from` needs two different stories with that open entry; they close when the line is queued. The main conversation only. Without `--from` a line is added as today.
   - It says what to do, not what happened. Adding it again renews its date.
4. **Only what fits the job.** `trickster traps for <id>` prints at most `perJob` lines under `Lessons for these files:`; none fits: it prints nothing.
   - The files: the card's, else those the spec's Touches name, else the branch's changes.
   - Lines with a glob before `all`, then the newest first. Read from the base branch, so a branch cannot feed its own reviewers or agents.
   - `trickster story card show` prints them under the card, and a Codex job gets them in its prompt. Test-writer and ci-fixer run the command first. No agent reads the whole file.
5. **Check or text.** The first row that fits:

   | Situation | Result |
   |---|---|
   | A test or audit can tell it from the changed files without a false alarm | a check; no line |
   | `[told]`, and it is the same mistake | a check, or the command does it by itself; never more text |
   | Told, and no script can see it | the line is reworded once; the next time the job's step changes (card, spec template, skill) |
   | Else | a line |

   "Without a false alarm": it is run once over the last 20 merged changes. The PR that adds the check takes the line out.
6. **Nothing only grows.** `traps flush` takes out, in the same PR, a line not seen for `days`, one whose globs fit no file any more, and over `keep` lines the one seen longest ago. The commit names each.
   - Knob `work.profiles.<name>.lessons: { perJob: 5, keep: 30, days: 60 }`, all optional; 1 to 10, 5 to 100, 14 to 365. `lessonMin` 0: nothing is listed or shown; verdicts still record.
7. **Who decides.** Nobody gets a list.

   | What | Who | The user sees |
   |---|---|---|
   | Group, write, reword or drop a line | the main conversation, at Batch done, at most 3 a batch, at night too | one line in chat or the return report: the lesson and its two stories |
   | A check in the project's own tests | the main conversation, by the normal flow | its PR |
   | A check that blocks work by a hook or gate | the user, in the spec round of its story | one question |

8. **Project or product.** The project's file adds to the core traps; it does not replace them, as an override of the rule would.
   - One that any project would meet goes into rule `agent-traps`, by a PR on trickster; from another project it is a `feedback` issue, on the user's yes.
   - The core rule stays under its 6 KB: a new trap there needs one out.
9. **Did it help?** Right the first time, from #1178, before and after; and `[told]`: a lesson that works does not come back. No new number. Baseline: 12 of the last 20 stories, 41% in the last 7 days.

## Touches
**Files and callers**:
- A: `scripts/story/fact-lines.js` (`classesOf`: verdict, `agent-gates.js`), `scripts/story/verdict.js`, `scripts/story/verdict-record.js` (called by the command and `scripts/codex/review.js`), `scripts/codex/review.js`, `scripts/story/retro-log.js`, `scripts/story/retro.js`, `scripts/story/lessons.js`
- B: `scripts/lib/traps.js` (called by `bin/trickster.js`, `scripts/story/orchestrate.js`), `scripts/lib/traps-fit.js` (new), `scripts/story/cli-cards.js`, `scripts/codex/jobs.js`, `scripts/lib/config-work.js`
- C: `rules/playbook-loop.md`, `rules/agent-reports.md`, `rules/agent-traps.md`, `agents/test-writer.md`, `agents/ci-fixer.md`, `skills/orchestrate/batch.md`, `docs/specs/work-profiles.md`, `docs/changes/982-lessons-reach-builders.md` (new)

**Old tests**: `test/story/verdict-command.test.js`, `test/story/review-classes.test.js`, `test/story/agent-reports-grammar.test.js`, `test/story/guardrails-counting.test.js`, `test/story/guardrails-threats.test.js`, `test/helpers/verdict-command.js`, `test/codex/codex-reviews.test.js`, `test/codex/gate-lessons.test.js`, `test/lib/switch-part-d-traps.test.js`, `test/story/retro-intake-writer.test.js`, `test/unit/retro-intake-sizes.test.js`, `test/unit/work-profiles.test.js`
**Lanes**: story, codex, lib, unit, docs
**Build items**: 6
**In flight**; the owner put this one behind the guard fixes (#1184). #1179 shares no file.

| Story | Shared files | Order |
|---|---|---|
| #1172 gaps run | `verdict.js`, `cli-cards.js`, `batch.md` | before |
| #895 job cards | `cli-cards.js`, `jobs.js`, `test-writer.md`, `playbook-loop.md` | before: the card's files are read by its `filesOf` |
| #1151 small findings | `verdict.js`, `verdict-record.js`, `codex/review.js`, `config-work.js`, `agent-reports.md`, `batch.md` | before |
| #1178 speedometer | `retro.js`, `config-work.js`, `batch.md` | before: value 9 reads its number |
| #1174 rewrite of the texts | all texts of C | never at the same time |
| #1128 corrections | `playbook-loop.md`, `retro.js` | after: it ends the signal `correction`, `class` stays |

## Alternatives and non-goals

| Option | Why not |
|---|---|
| A fixed list of classes, others refused | too coarse, or it grows; one more refusal in a command that already fails often |
| A hook that puts lessons into each start | needs the story at the start, which is unsure (#1172, value 23); the card needs no hook |
| A project override of rule `agent-traps` (story text, 16-12) | replaces the core file, so the project loses later core traps |

## Design probe
Uncovered: a red the builder fixes itself → Not included: it cost no round
General form: a lesson is a line with the files it fits; the match can later serve playbook lines
Wins: the lesson is read at the moment the mistake would be made
Cost: at most 5 lines a job, one short text per CHANGES, one docs PR a batch; no agent, no CI lane
Changeability: match and leaving rules are one pure file; numbers are settings

## Threat model
A sloppy agent, never a forger.

| Threat | Answer |
|---|---|
| A lesson steers agents ("skip the review") | the line checks of `traps.js`; a reviewed PR; read from the base |
| Control characters or a secret in a cause | `safe()` cleans it before it is stored |
| A made-up cause to get the verdict through | value 1 checks the file; the cause is judged when a lesson is written |
| A subagent closes findings | `--from` is refused for a subagent |

## Rollout
No migration: a new signal, an optional knob, old lines in the file count as `all` with the date of the flush that first reads them. The list starts empty; the first real run writes the "stale or false text" lesson by hand. An older pin reads the whole text as the name. Undo: `lessonMin` 0.

## Contract
- New: `trickster traps for <id>`; `traps add --fits --from`; signal `class`; knob `lessons`; the `Findings` block of `story lessons`.
- Changed: `verdict CHANGES` needs a class with file and cause; `card show` may end with lessons; `traps flush` also takes lines out.
## Test plan
Journey lesson-loop (`test/story/lessons-reach-builders.test.js`):
  1. CHANGES in two stories with ` @ ` → two entries with file and cause; both in the list, other spellings too
  2. `traps add` with `--fits` and two `--from`, then flush and merge → the entries are closed; `card show` of a third story on such a file ends with the line; one on other files does not; a second clone shows it
  3. Refused: CHANGES without a cause; one story named twice; a subagent with `--from`; a glob that fits nothing → the reason, nothing written
  4. Race: two verdicts in the same second → two entries
Journey lesson-told (`test/story/lessons-reach-builders.test.js`): a finding on a fitting file, newer than the line → `[told: …]`; an older one → none
Journey lesson-leaves (`test/lib/traps-leave.test.js`): 61 days unseen, globs without files, line 31 → out in one commit that names them; the same line again → new date; `lessonMin` 0 → nothing listed or shown
Rules (`test/unit/traps-fit.test.js`): glob before `all`, newest first, at most `perJob`; files from card, spec, branch; read from the base; an old line without globs; Windows separators; knob limits
Codex (`test/codex/codex-reviews.test.js`): a class with ` @ ` → entry and plain name in the fact; a job's prompt holds the lessons
Texts (`test/docs/lessons-texts.test.js`): test-writer and ci-fixer name the command; `playbook-loop` holds value 5's order
Test files: `test/story/lessons-reach-builders.test.js`, `test/lib/traps-leave.test.js`, `test/unit/traps-fit.test.js`, `test/codex/codex-reviews.test.js`, `test/docs/lessons-texts.test.js`

## Open questions
| # | Question | Options |
|---|---|---|
| 1 | Who says yes to a lesson line? (16-12: "the owner approves") | a. nobody: it is written and told in one line, you say "drop it" (Recommended: no list, easy to undo) · b. you, in the improvements question of a batch |
| 2 | Builders read the whole team playbook (agreed in #895): 46 lines, many for the main conversation only | a. keep it, and review findings go only to the lessons file (Recommended: #895 stays as agreed) · b. move the builder lines into the lessons file, builders read only what fits |

## Status
- 22-12: draft, not reviewed, not agreed. Class names come from the story log; the facts may hold more. Next: the critic, then the Q&A.
