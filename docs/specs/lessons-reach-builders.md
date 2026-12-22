<!-- template: spec v4 -->
# Lessons reach builders: what one job learned makes the next one right the first time (story #982)

Goal: a mistake costs one fix round, not one per story, whichever person or model does the next job: the training part of "Speed is the result" (#1178).
Done when: A mistake seen in two stories reaches the next job on those files as one line, or becomes a check.
Targets: none (no screen changes).
Reuse: `scripts/lib/traps.js` (queue, checks, docs PR), `recordProblems` (`scripts/story/retro-log.js`), `trickster story lessons`, the 3 improvements of `skills/orchestrate/batch.md`, `covers` (`scripts/story/cards.js`), `namedFiles` (`scripts/story/stale-specs.js`). New: no store, no agent, no hook.
Not included: corrections by the user (#1128), small findings (#1151: they carry no class), repeated gate refusals (#891), what the main conversation learns about leading a batch (its playbook).
Route: risky (the verdict command, text that reaches agents).

## Where the loop breaks today
Read 22-12 from this clone's facts and story list, since 01-12: card and security reviewers, without the CHANGES a hook wrote itself.

| Step | Count | Break |
|---|---|---|
| Finding named | CHANGES in 180 of 333 reviewed stories, at 276 commits; 243 of the 317 verdicts name a class | the file and the cause are asked nowhere |
| Class compared | 382 names, 17 of them in two or more stories ("screen target difference" 7, "stale docs" 5, "stale doc" 4) | nobody counts them; "stale" or "false" stands in 34 names from 38 stories: one mistake, many spellings |
| Red check | 363 entries in 216 stories | what was red, not why |
| Read back | 1,228 problem entries, 0 closed; 139 are corrections | recorded, read by nobody |
| Lesson written | the traps file is on no branch | no agent text names it: a line there would reach nobody |
| Lesson read | 21 core traps, the same for every job | not what fits this one |
| Lesson obeyed | since 19-12: 218 refusals for `sleep`, 88 for `inline script`, both told first | text alone does not stop a habit |
| Lesson leaves | no trap is marked "(no longer seen)" | only grows |

The main break: recorded, never read.

## Use cases
- A builder wants the known mistakes of these files and this kind of job when it starts → Spec value 4
- A reviewer wants to say why a mistake was made when they ask for a change → Spec value 1
- The main conversation wants to see what came back when a batch ends → Spec value 2
- A user wants no new list when lessons are written → Spec value 7
- A user wants the rule, the finding and the lesson to use one name for one idea → Spec value 10
- A project wants its own lessons kept at an update → Spec value 8

## User journeys
First and daily:
- 1. two stories get the same finding 2. it stands among the improvements of the batch 3. the user picks it 4. the next job on those files shows the line → test: lesson-loop
Failure and recovery:
- 1. the mistake comes back although it was shown 2. the reviewer names the line 3. the second time a check replaces it → test: lesson-repeats
Another person or machine:
- 1. the line is merged 2. a second clone starts a job on those files 3. it shows the same line → test: lesson-loop
Leaving and off:
- 1. a line's files are gone 2. it is taken out → test: lesson-leaves
- 1. `lessonMin` is 0 2. nothing is offered, listed or shown → test: lesson-leaves

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | A finding is recorded with its cause and its concept, and read back | 3 |
| B | A line reaches the job it fits, and leaves | 3 |
| C | The texts | 1 |

One branch, one PR: A1 the form and the offer (1) · A2 pairs, repeats, the retro (2) · A3 concept names from the rule texts (10) · B1 the line and its number (3) · B2 `traps for`, the job kinds, the `Traps` row, Codex (4) · B3 leaving, the knob (6) · C1 texts and change note (5, 7, 8).

## Spec values
1. **Recorded with its cause.** For reviewers and Codex: `--classes "<class> @ <file>: <why it was made>"`, more than one split by `;`.
   - Needed for CHANGES by a card, security or lens reviewer; APPROVED stays as it is. Without it, or with a file that is not in the reviewed commit or its diff: refused with an example, nothing recorded. No file fits ("red ci at head"): `-`.
   - **The offer**: when the name is new and lines or open names fit the file, the command records nothing yet and prints them, at most 15: the lines first, then the concept names of the texts this job's agent reads (value 10), then the names seen in most stories. The reviewer runs it again with `L<n>`, one of the names, or `new: <class>`. A name fits when its entry has the same top folder; `-` fits `-`.
   - Codex gets the offer in its prompt, for the branch's files.
   - Each class is one entry on the story, signal `class`, with name, file and why; a later round of that story adds to its count. The verdict fact and the check for a repeated class keep the name alone.
   - The ci-fixer writes the same entry: `trickster story retro log <id> --signal class --subject "<class>" --cause "<why>" --evidence "<file>"`. Beside `correction`, the one signal a subagent may write.
2. **Read back.** Code pairs exact names; nobody groups. `trickster story lessons` adds a line per name with open entries in two or more stories, most stories first: `<n> stories: <class>`, then each `#<id> <file>: <why>`.
   - After them the repeats: `L<n> repeated in <m> of <k> stories that were shown it`.
   - An entry older than `days` no longer counts: a filter at reading.
   - The retro neither gathers nor closes `class` entries.
3. **One line, with what it fits.** `trickster traps add "<line>" --fits "<glob or job kind>, …" --from "<class>"`, by the main conversation only.
   - It lands in the project's traps file (`traps.file`, default `docs/agent-traps.md`) as `- L<n> [<fits>] <line> (<yyyy-mm-dd>)`, by the docs PR of `traps flush`, which gives the number. The file's head keeps the next one, so none is used twice.
   - A job kind is a bare word that exists today: `screen`, `prompts`, `risky` (`scripts/codex/kinds.js`), or the story's kind (`fix`, `docs`, …). An unknown word, or a glob that fits no tracked file, is refused. Tests need no word: `test/**`.
   - `--fits all` is for safety rules and what every job needs. The file holds at most 5; a sixth is refused and names them.
   - `--from` needs a name open in two stories and closes its entries. Without it a rule the user gives for a job kind is added at once.
   - It says what to do, not what happened. The same text is refused whatever its number. Without flags `traps add` stays as today.
4. **Only what fits the job.** The card's `Traps` row (#895) is filled when the card is shown or goes to Codex, after the lines written by hand: every `all` line, then at most `perJob` lines by files, then by job kind, the newest first. The saved card does not change.
   - Without a card `trickster traps for <id>` prints them: the first step of test-writer and ci-fixer, and of the main conversation when it builds itself (Light mode, a tiny job).
   - The files: the card's, else those the spec's Touches name, else the branch's changes.
   - Code reads the kinds from those files, and a job has every kind that holds: a screen in a risky file is both. The core traps and rule `no-shortcuts` reach every job as today.
   - Read from the base branch, so a branch cannot feed its own reviewers or agents. The story's log keeps which numbers were shown, once each.
5. **Check or text.** The first row that fits:

   | Situation | Result |
   |---|---|
   | A test or audit can tell it from the changed files; run over the last 20 merged changes it gives no false alarm | a check, no line |
   | A line repeated in two stories that were shown it | a check, or the job's step changes (card, spec template, skill); never more text |
   | Else | a line |

6. **Nothing only grows.** A line leaves with the PR that adds its check. `traps flush` also takes out, with an empty queue too, a line whose globs fit no file any more and, over `keep` lines, the oldest that is not `all`; the commit names each. A reviewer naming a line renews its date.
   - No line leaves by time alone: one that works is never seen again.
   - Knob `work.profiles.<name>.lessons: { perJob: 5, keep: 30, days: 60 }`, all optional; 1 to 10, 5 to 100, 14 to 365. `lessonMin` 0: nothing is offered, listed or shown.
7. **Who decides.** The user, as agreed on 16-12, in the question they get anyway: a pair or a repeat is one of the 3 improvements at Batch done, with its stories as evidence and the line or check as the proposal.
   - Unattended: the recommended answer is taken and stands in the return report. One not picked is offered again only with a new story, else it ages out.
   - A check that blocks work by a hook or gate is a story of its own, with its spec round.
8. **Project or product.** The project's file adds to the core traps; an override of the rule would replace them.
   - A lesson any project would meet goes into rule `agent-traps`, by a PR on trickster; from another project it is a `feedback` issue, on the user's yes. The core rule stays under 6 KB: a new trap there needs one out.
9. **Did it help?** The repeats of value 2, per line. Overall: right the first time (#1178), now 41%.
10. **One vocabulary, a closed loop** (shared vocabulary, feedback loop; owner 22-12). The rule, the job, the finding and the lesson use the same name for the same idea.

   | Step | Who | What |
   |---|---|---|
   | 1 | the rule text | opens a rule with `**<Concept>**` (#1174, for screens #1181) |
   | 2 | builder, test-writer, drafter | reads the texts of its own job at the start |
   | 3 | every reviewer, for code and for screens | names the concept in the finding: `<Concept>: <what is wrong> (<file or part>)` |
   | 4 | `trickster story lessons` | counts by that name (value 2) |
   | 5 | the user, at Batch done | the rule's own line gets better, or becomes a check; only with no such rule a new line is written |

   - The names are read by code from the bold openings in those texts, the project's override first; no list is kept by hand. A text without names offers none.
   - The texts of a job: those its agent file names, with rule `screen-drafting` or `screen-building` for a screen.
   - `new: <class>` stays possible. The same new name in two stories says that a rule is missing: it is offered as a new rule with its concept name.
   - A concept that comes back in two stories whose agents had read it counts as a repeated line (value 5): never more text beside it.
   - A ux-reviewer's `fix` lines are counted too, by the concept they open with.

## Touches
**Files and callers**:
- A: `scripts/story/fact-lines.js` (`classesOf`: verdict, `agent-gates.js`), `scripts/story/verdict.js`, `scripts/story/verdict-record.js` (called by the command and Codex), `scripts/codex/review.js`, `scripts/story/retro-log.js`, `scripts/story/retro.js`, `scripts/story/lessons.js`
- A, value 10: `scripts/lib/concepts.js` (new, reads the bold openings), `scripts/story/verdict-lens.js` (from #1181), `agents/card-reviewer.md`, `agents/security-reviewer.md`, `agents/ux-reviewer.md`, `agents/spec-reviewer.md`
- B: `scripts/lib/traps.js` (called by `bin/trickster.js`, `scripts/story/orchestrate.js`), `scripts/lib/traps-fit.js` (new), `scripts/story/cli-cards.js`, `scripts/codex/jobs.js`, `scripts/codex/kinds.js`, `scripts/lib/config-work.js`
- C: `rules/playbook-loop.md`, `rules/agent-reports.md`, `rules/agent-traps.md`, `agents/test-writer.md`, `agents/ci-fixer.md`, `skills/orchestrate/batch.md`, `skills/feature-build/SKILL.md`, `docs/specs/work-profiles.md`, `docs/changes/982-lessons-reach-builders.md` (new)

**Old tests**: `test/story/verdict-command.test.js`, `test/story/review-classes.test.js`, `test/story/agent-reports-grammar.test.js`, `test/story/guardrails-counting.test.js`, `test/story/guardrails-threats.test.js`, `test/helpers/verdict-command.js`, `test/codex/codex-reviews.test.js`, `test/codex/gate-lessons.test.js`, `test/lib/switch-part-d-traps.test.js`, `test/story/retro-intake-writer.test.js`, `test/story/retro-intake-close.test.js`, `test/unit/work-profiles.test.js`
**Lanes**: story, codex, lib, unit, docs
**Build items**: 7
**In flight**; the owner put this one behind the guard fixes (#1184):

| Story | Shared files | Order |
|---|---|---|
| #1172 | `verdict.js`, `cli-cards.js`, `batch.md` | before |
| #895 | `cli-cards.js`, `jobs.js`, `kinds.js`, `test-writer.md`, `playbook-loop.md` | before: its `Traps` row and `filesOf` |
| #1151 | `verdict.js`, `verdict-record.js`, `codex/review.js`, `config-work.js`, texts | before |
| #1178 | `retro.js`, `config-work.js`, `batch.md` | before |
| #1181 | `verdict.js`, `ux-reviewer.md` | before: the lens lines |
| #1174 | all texts of C | before: the concept names stand there first |
| #1128 | `playbook-loop.md`, `retro.js` | after: `class` stays |

## Alternatives and non-goals

| Option | Why not |
|---|---|
| A fixed list of classes | too coarse, or it grows |
| Grouping by meaning at Batch done | about 160 entries a week to read |

## Decisions
The owner, 22-12: "a builders' playbook with profiles for different jobs".

| Point | Decision |
|---|---|
| Meaning, as the orchestrator reads it | the few rules and lessons for this kind of job, beside those for its files; the lessons file is that playbook |
| Word | "job kind": "profile" already means light, normal, night |
| Left out: kinds for refactor and hooks | none exists; `risky` holds hooks and gates |
| Left out: the team playbook by job kind | about 20 of its 46 lines concern a builder: some 1,000 tokens a start saved, but a wrong tag is a rule missed. #895 stays: read whole |
| Weak spot | 63 of 211 routed stories have the kind `other`: prefer files and the kinds read from them |

## Design probe
Uncovered: a red the builder fixes itself → Not included
General form: a line with what it fits, files or job kind
Wins: read when the mistake would be made
Cost: at most 10 lines a job, a second verdict call for a new name, one docs PR a batch
Changeability: matching and leaving are one pure file

## Threat model
A sloppy agent, never a forger.

| Threat | Answer |
|---|---|
| A lesson steers agents ("skip the review") | line checks, the user's pick, a reviewed PR, read from the base |
| Control characters or a secret in a cause | `safe()` cleans it before it is stored |
| Any offered name taken to be done | the proposal shows each file and why |

## Rollout
No migration: a new signal, an optional knob; a line without number or fit counts for every job. The list starts empty. An older pin reads the whole text as the name. Undo: `lessonMin` 0.

## Contract
- New: `traps for <id>`; `traps add --fits --from`; signal `class`; knob `lessons`; pairs and repeats in `story lessons`.
- Changed: `verdict CHANGES` needs class, file and cause and may ask once; `card show` fills `Traps`; `traps flush` takes lines out; the retro skips `class`.

## Test plan
Journey lesson-loop (`test/story/lessons-reach-builders.test.js`):
  1. CHANGES with a new name while one fits → the offer, no fact; again with that name → one entry; two stories → one pair with both causes; a retro in between → still open
  2. `traps add`, flush, merge → entries closed; a third story's `Traps` row holds `L1` after the hand-written one, other files do not; a second clone shows it
  3. Refused: no cause, an unknown file, a name open in one story, a subagent with `--from`, a glob that fits nothing → the reason, nothing written
  4. A free name while a rule text the builder read opens with a fitting concept → that concept is offered; chosen in two stories → one pair that names the rule's file; an override's names replace the core's; a text without bold openings → none offered
  5. Race: two verdicts in the same second → two entries
Journey lesson-repeats (`test/story/lessons-reach-builders.test.js`): `L1 @ …` in two stories that were shown it → `2 of 3`; shown twice in one story → counted once
Journey lesson-leaves (`test/lib/traps-leave.test.js`): dead globs with an empty queue, line 31 → out, named in the commit; its number is not used again; the same text again → refused; an old entry → no pair; `lessonMin` 0 → nothing
Rules (`test/unit/traps-fit.test.js`): order and limit; `all` past the limit, a sixth refused; two kinds at once, an unknown word; files from card, spec, branch; read from the base; `-`; Windows separators
Codex (`test/codex/codex-reviews.test.js`): the offer in the prompt; entry, and plain name in the fact
Texts (`test/docs/lessons-texts.test.js`): test-writer, ci-fixer and the Light step name the command; value 5 stands in `playbook-loop`
Test files: `test/story/lessons-reach-builders.test.js`, `test/lib/traps-leave.test.js`, `test/unit/traps-fit.test.js`, `test/codex/codex-reviews.test.js`, `test/docs/lessons-texts.test.js`

## Critique
Critic: spec-reviewer 22-12 at ed84322d, 8 findings, all taken
- 1: → Spec values 1 and 2
- 2: → Spec value 2
- 3: → Spec values 3 and 6
- 4: → Spec values 2 and 9
- 5: → Spec value 7
- 6: → Spec value 4
- 7: → Spec value 4
- 8: → Spec value 1
Owner: recommended answers, unattended 22-12, values aab2229e, main 2e4a88fd3

## Status
- 22-12: value 10 (one vocabulary, closed loop) added after the owner's yes; the critic reads it next, then the values are agreed again.
- 22-12: the critic's findings, then the owner's job kinds (not seen by the critic) are in; no open question. Next: the Q&A.
