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
- A project of any field wants its own concepts to work like the core ones, and to grow with it → Spec value 10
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
   - **The offer**: a name that is new is never recorded at the first try. The command prints the lines and open names that fit the file, at most 15, the lines first; then every concept name of the texts the builder of this job reads (value 10), grouped by text, names only, no limit. The reviewer runs it again with `L<n>`, one of the names, or `new: <class>`. A name fits when its entry has the same top folder; `-` fits `-`.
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
10. **One vocabulary, a closed loop** (shared vocabulary, feedback loop; owner 22-12: "its not only for screens is how trickster works any story"). The rule, the job, the finding and the lesson use the same name for the same idea. Counting: value 2. What follows: value 5.

   | Finding on | Names stand in | Named by | Recorded by |
   |---|---|---|---|
   | Spec | rule `feature-spec` | spec-reviewer | `retro log … --signal class`, one a finding |
   | Tests | rule `test-quality` | card-reviewer | `--classes` (value 1) |
   | Code | rule `no-shortcuts`, skill `reuse-first` | card-reviewer, module-reviewer, Codex | `--classes`; the module-reviewer as the spec-reviewer |
   | Security | rule `review-buckets` | security-reviewer | `--classes` |
   | Docs | skill `docs-check` | docs-checker | as the spec-reviewer, on the story whose merge made the text wrong, else on the docs story it runs for |
   | Screens | the texts of #1181 | ux-reviewer | each `fix <part>: <Concept>: …` line is an entry, file `-`, kind `screen`; a draft read's "no" lines too |
   | A red check | skill `ci-failure` | ci-fixer | as in value 1 |

   - **The mark**: a section whose heading ends in `(named concepts)`; there, and only there, bold text is a concept name. Code reads it from the texts of the table, the project's override first; no list is kept by hand. A text without the mark offers none.
   - `new: <class>` stays possible. The same new name in two stories says that a rule is missing: it is offered as a new rule with its concept name.
   - **The project's own field** (ubiquitous language, from domain-driven design; owner 22-12: a concept "can be from any niche", as the project develops). The table holds what every project shares; a shop has "idempotent payment", a game "sinks and faucets", a bookkeeping tool "double entry".
     - They stand in the project's `docs/rules/*.md`, under the same mark. A file may open with `paths:` globs, as Claude Code's own rules do; without them it fits every job.
     - The job card names the files that fit the job, so the agent reads them; the reviewer's offer holds their names beside the core ones.
     - None is written in advance: they come from the spec round (the field's name for what the user describes), from a `new:` name seen twice, and from the user's corrections. Core texts never hold a name of one field.
   - **The ladder** for a concept seen in two stories: first its own rule line gets better, at the same size, or a check does it. Seen again in two stories that started after that change: a check or a changed step, never more text (value 5). `trickster story lessons --done "<name>"`, main conversation only, closes the entries and keeps the date the ladder counts from.
   - In a user's project a core rule is not edited: the better line is the project's override, or a `feedback` issue on the user's yes (value 8).

## Touches
**Files and callers**:
- A: `scripts/story/fact-lines.js` (`classesOf`: verdict, `agent-gates.js`), `scripts/story/verdict.js`, `scripts/story/verdict-record.js` (called by the command and Codex), `scripts/codex/review.js`, `scripts/story/retro-log.js`, `scripts/story/retro.js`, `scripts/story/lessons.js`
- A, value 10: `scripts/lib/concepts.js` (new, reads the marked sections), `scripts/story/verdict-lens.js` (from #1181), `agents/card-reviewer.md`, `agents/security-reviewer.md`, `agents/ux-reviewer.md`, `agents/spec-reviewer.md`, `agents/module-reviewer.md`, `agents/docs-checker.md`
- B: `scripts/lib/traps.js` (called by `bin/trickster.js`, `scripts/story/orchestrate.js`), `scripts/lib/traps-fit.js` (new), `scripts/story/cli-cards.js`, `scripts/codex/jobs.js`, `scripts/codex/kinds.js`, `scripts/lib/config-work.js`
- C: `rules/playbook-loop.md`, `rules/agent-reports.md`, `rules/agent-traps.md`, `agents/test-writer.md`, `agents/ci-fixer.md`, `skills/orchestrate/batch.md`, `skills/feature-build/SKILL.md`, `docs/specs/work-profiles.md`, `docs/changes/982-lessons-reach-builders.md` (new)

**Old tests**: `test/story/verdict-command.test.js`, `test/story/review-classes.test.js`, `test/story/agent-reports-grammar.test.js`, `test/story/guardrails-counting.test.js`, `test/story/guardrails-threats.test.js`, `test/helpers/verdict-command.js`, `test/codex/codex-reviews.test.js`, `test/codex/gate-lessons.test.js`, `test/lib/switch-part-d-traps.test.js`, `test/story/retro-intake-writer.test.js`, `test/story/retro-intake-close.test.js`, `test/unit/work-profiles.test.js`
**Lanes**: story, codex, lib, unit, docs
**Build items**: 7
**In flight**; the owner put this one before the guard fixes (#1184), 22-12:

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
- New: `traps for <id>`; `traps add --fits --from`; signal `class`; knob `lessons`; pairs, repeats and `--done "<name>"` in `story lessons`; the mark `(named concepts)` on a heading.
- Changed: `verdict CHANGES` needs class, file and cause and may ask once; `card show` fills `Traps`; `traps flush` takes lines out; the retro skips `class`.

## Test plan
Journey lesson-loop (`test/story/lessons-reach-builders.test.js`):
  1. CHANGES with a new name while one fits → the offer, no fact; again with that name → one entry; two stories → one pair with both causes; a retro in between → still open
  2. `traps add`, flush, merge → entries closed; a third story's `Traps` row holds `L1` after the hand-written one, other files do not; a second clone shows it
  3. Refused: no cause, an unknown file, a name open in one story, a subagent with `--from`, a glob that fits nothing → the reason, nothing written
  4. The first finding ever, with a free name → refused once, the concept names of the builder's texts printed; a concept chosen in two stories → one pair that names the rule's file; `--done` → closed, and two later stories → offered as a check
  5. One finding each on a spec, a doc and a screen → counted with the same name as one from a card review
  6. A project's `docs/rules` file with the mark and `paths:` → named on the card and offered for a job on those files, not for another; without `paths:` for every job
  7. Race: two verdicts in the same second → two entries
Journey lesson-repeats (`test/story/lessons-reach-builders.test.js`): `L1 @ …` in two stories that were shown it → `2 of 3`; shown twice in one story → counted once
Journey lesson-leaves (`test/lib/traps-leave.test.js`): dead globs with an empty queue, line 31 → out, named in the commit; its number is not used again; the same text again → refused; an old entry → no pair; `lessonMin` 0 → nothing
Rules (`test/unit/concepts.test.js`): bold outside a marked section is no name; bold in a list and in a table is; an override's names replace the core's; every text of value 10's table has a marked section
Rules (`test/unit/traps-fit.test.js`): order and limit; `all` past the limit, a sixth refused; two kinds at once, an unknown word; files from card, spec, branch; read from the base; `-`; Windows separators
Codex (`test/codex/codex-reviews.test.js`): the offer in the prompt; entry, and plain name in the fact
Texts (`test/docs/lessons-texts.test.js`): test-writer, ci-fixer and the Light step name the command; value 5 stands in `playbook-loop`
Test files: `test/story/lessons-reach-builders.test.js`, `test/unit/concepts.test.js`, `test/lib/traps-leave.test.js`, `test/unit/traps-fit.test.js`, `test/codex/codex-reviews.test.js`, `test/docs/lessons-texts.test.js`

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
Value 10, 22-12 at 5ab956ae, 6 findings, all taken:
- 9: → Spec value 10 (a row for each kind of finding)
- 10: → Spec value 10 (the mark)
- 11: → Spec value 1 (the offer at every new name)
- 12: → Spec value 10 (the form of a screen's line)
- 13: → Spec value 10 (the ladder, `--done`)
- 14: → Touches (agents, tests)
Owner: agreed 22-12, values 771ee21a, main 9177b0f1a

## Status
- 22-12: value 10 got the project's own field after the last yes; the critic reads that part when this story starts, then the values are agreed again.
- 22-12: value 10 (one vocabulary, closed loop) added after the owner's yes; the critic's 6 findings are taken; the values are agreed again.
- 22-12: the critic's findings, then the owner's job kinds (not seen by the critic) are in; no open question. Next: the Q&A.
