<!-- template: spec v4 -->
# Lessons reach builders: a mistake found twice becomes one line the next builder reads (#982)

Done when: A mistake seen in two stories reaches the next fitting job as one line, or becomes a check.
Targets: none
Goal: the user: lessons reach the builders too; the same concept name in rule, reading, finding and lesson, for every kind of story, from any field.
Who: reviewers and the ci-fixer write findings; builders, the test-writer and Codex read lines; the user picks. Settings: value 6.
Reuse: the `low` fact's shape (#1151), `changedOn`, `traps.js`, `lessons.js`, `covers`, the card's `Traps` row. New: no store, agent or hook.
Not included: red checks a builder fixes, small finds in other files (#1151), repeated gate refusals (#891), lines for whoever draws a screen, one count over two clones (each counts its own; the lines are shared).

## Today
Read in the code on 23-12, main `ef23761e0`; the counts of 22-12 are left out.
- `trickster verdict` asks for a class, never for the file or the cause.
- The start hook tells earlier names to whoever starts the reviewer, not to the reviewer.
- `traps add` and `traps flush` fill a file (`traps.file`, default `docs/agent-traps.md`) that no agent text names.
- Every job reads the same 21 core traps.

## Use cases
- A reviewer says why a mistake was made when asking for a change → Spec value 1
- A reviewer sees the names already in use before choosing one → Spec value 2
- The user sees at the end of a stretch what came back → Spec value 3
- A builder reads the known mistakes of these files when it starts → Spec value 5
- A project keeps its own lessons at an update → Spec value 7
- A finding on a spec, a text or a screen counts too → Spec value 8
- A shop has its own names → Spec value 9

## User journeys
First and daily:
- 1. two stories get the same finding 2. it is offered when the line is reached 3. the user picks it 4. the next job on those files shows it → test: lesson-loop
Failure and recovery:
- 1. the mistake comes back after its line 2. it is offered as a check, not as more text → test: lesson-repeats
Another person or machine:
- 1. the line is merged 2. a second clone's job on those files shows it → test: lesson-loop
Leaving and off:
- 1. a line's files are gone 2. the next flush takes it out → test: lesson-leaves
- 1. `lessonMin` is 0 2. nothing is listed or shown → test: lesson-leaves

## Spec values

First part: card, security and Codex reviews, and the ci-fixer
1. **One `finding` fact per finding**: story, role, class, file, why, sha. Its own fact, as `low` is: a verdict fact over 4 KB is clipped, and an open retro entry keeps a story out of the archive.
   - Reviewers: `trickster verdict CHANGES … --classes "<class> @ <file>: <why it was made>"`, more than one split by `;`. Codex answers in the same form.
   - A small fault in the story's own files is such a finding too (#1151): class and cause, never a low.
   - The ci-fixer, or the main conversation when it fixes the check itself: `trickster story finding <id> "<class> @ <file>: <why>"`; refused for any other agent.
   - Refused with an example, nothing recorded: no file, no cause, or a file that is neither in the reviewed commit nor in its diff. No file fits: `-`. A cause is one line of at most 200 characters.
   - The same story, class, file and sha again is not new. APPROVED and the ux-reviewer's verdict stay as today. The verdict fact and the check for a repeated class keep the name alone.
2. **The names come first.** When a reviewer or the ci-fixer starts, the start hook gives that agent the names in use for the branch's files: classes of findings and lines whose file has the same top folder; at most 15, most stories first, then the number left out. Codex gets the same list in its prompt.
   - A new name is accepted at the first try. Names are compared without case, as today.
   - Git fails: no list, the agent starts anyway.
3. **Read back when the line is reached** (#1191). `trickster story lessons` adds, after the refusals:
   - a **pair**: a class found in `lessonMin` (2) or more stories and without a line: `<n> stories: <class>`, then each `#<id> <file>: <why>`;
   - a **repeat** (value 4).
   - Only with at least one finding from this stretch (since the line's `at`; without a line, since the date the command uses today). One not picked, or answered by a check, comes back only with a new finding.
   - They count in the 3 improvements the user is asked about anyway, with their stories and the proposed line or check. Unattended: the recommended answer, in the return report.
4. **A line knows three things: what it fits, its class, its date.** In the file: ``- `<fits>`: <line> (<class>, <yyyy-mm-dd>)``.
   - `trickster traps add "<line>" --fits "<glob or job kind>, …" [--class "<class>"]`, main conversation only; `traps flush` writes it by its docs PR, as today. A rule the user gives for one kind of job goes in without a class.
   - Job kinds: `screen`, `prompts`, `risky`, or the story's kind (`fix`, `docs`, …). An unknown word or a glob that fits no file is refused.
   - **Repeat**: a finding of that class, in a file the line fits, dated after the line. The answer is never more text:

   | First that is possible | Result |
   |---|---|
   | A test or audit can tell it from the changed files, with no false alarm on the last 20 merged changes | the check, and the line leaves; one that blocks work is a story of its own |
   | A rule already has this name | that rule's own line gets better, at the same size |
   | Else | the job's step changes (card, spec template, skill) |

   - A line whose globs fit no file any more leaves at the next `traps flush`, even with nothing queued; the commit names it.
5. **Only what fits the job.** `card show`, `card brief` and a Codex job fill the `Traps` row after the lines written by hand: lines that fit by file, then by job kind, then those without a fit; the newest first. The saved card does not change.
   - Without a card `trickster traps for <id>` prints them: first step of test-writer, ci-fixer and a main conversation that builds itself.
   - Files: the card's, else the spec's Touches, else the branch's changes. A job can have two kinds: a screen in a risky file.
   - Read from the base branch, so a branch cannot feed its own agents.
6. **One limit**: `work.profiles.<name>.lessons.perJob`, 1 to 10, default 5. More fit: "+3 more in docs/agent-traps.md". `lessonMin` 0 switches values 2, 3 and 5 off; findings are still kept.
7. **A project's own lessons live in `traps.file` only** and are added to the core traps. Rule `agent-traps` says "in an override of this rule": corrected, an override replaces the whole rule.
   - A lesson any project would meet goes into the core rule by a PR on trickster; from another project by a `feedback` issue, on the user's yes.

Second part, in this story: asked for by the user on 22-12, nothing of it is dropped; it waits for #1174, which gives those texts their concept names
8. **One vocabulary, every kind of finding** (shared vocabulary). The class is the concept name of the rule that covers it.

   | Finding on | Names stand in | Recorded by |
   |---|---|---|
   | Spec | rule `feature-spec` | spec-reviewer, `story finding`, one each |
   | Tests | rule `test-quality` | card-reviewer (value 1) |
   | Code | rule `no-shortcuts`, skill `reuse-first` | card-reviewer, Codex (value 1); module-reviewer, `story finding` |
   | Security | rule `review-buckets` | security-reviewer (value 1) |
   | Docs | skill `docs-check` | docs-checker, `story finding`, on the story that made the text wrong, else its own |
   | Screens | the texts of #1181 | each `fix <part>: <Concept>: …` of the ux-reviewer's verdict is a finding, file `-`, kind `screen`; a "no" of its draft read by `story finding` |
   | A red check | skill `ci-failure` | ci-fixer (value 1) |

   - A name counts when it is bold in a section whose heading ends in `(named concepts)`. Code reads them from these texts, the project's override first; no list is kept by hand.
   - The start hook adds the names of the texts that reviewer judges by. A new name stays possible; seen in two stories where no rule covers it, it is offered as a new rule too.
9. **The project's own field** (ubiquitous language). A shop has "idempotent payment", a game "sinks and faucets".
   - They stand in the project's `docs/rules/*.md` under the same mark. A file may open with `paths:` globs; without them it fits every job.
   - The job card names the files that fit; the reviewer's list has their names.
   - None is written in advance: they come from the spec round, from a new name seen twice, and from the user's corrections. Core texts never hold a name of one field.

## Open question
Where do a project's own lessons live? (Your words of 16-12: "project ones in the project override".)
- **In its lessons file, added to trickster's (recommended).** Example: a shop writes "Amounts are whole cents". Its builders read that line and trickster's 21 own.
- In the project's override, as you said. An override replaces the whole text: the same builder reads "Amounts are whole cents" and none of the 21, unless someone copies them in again after each update.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | A finding is kept | 2 |
| B | A line reaches the job it fits, and leaves | 3 |
| C | The second part | 2 |

- A1 the fact, `--classes`, `story finding`, Codex (1) · A2 names at the start (2)
- B1 fits, class, date, leaving (4, 7) · B2 `traps for`, the `Traps` row, `perJob` (5, 6) · B3 pairs and repeats, texts (3, 4)
- C1 names from the marked sections, core and project (8, 9) · C2 findings of the other reviewers (8)
- Two PRs: A with B, then C; done with C.

## Touches
**Files and callers**:
- A: new `scripts/story/finding.js`; `scripts/story/fact-lines.js` (`classesOf`, also read by `agent-gates.js`), `scripts/story/facts.js`, `scripts/story/verdict.js`, `scripts/story/verdict-record.js`, `scripts/codex/review.js`, `scripts/story/cli-more.js`, `scripts/hooks/agents-status.js` (`begin`; full, so the code goes to `agents-status-recover.js`)
- B: `scripts/lib/traps.js` (`bin/trickster.js`, `scripts/story/orchestrate.js`), new `scripts/lib/traps-fit.js`, `scripts/story/lessons.js`, `scripts/story/cli-cards.js`, `scripts/codex/jobs.js`, `scripts/codex/kinds.js`, `scripts/lib/config-work.js`, `scripts/lib/settings.js`
- B, texts: `rules/agent-traps.md`, `rules/playbook-loop.md`, `rules/agent-reports.md`, `agents/card-reviewer.md`, `agents/security-reviewer.md`, `agents/test-writer.md`, `agents/ci-fixer.md`, `skills/orchestrate/batch.md`, `docs/specs/work-profiles.md`; new `docs/changes/982-lessons-reach-builders.md`
- C: new `scripts/lib/concepts.js`; `scripts/story/finding.js`, `scripts/story/verdict-lens.js`, `scripts/story/cli-cards.js`, `agents/spec-reviewer.md`, `agents/module-reviewer.md`, `agents/docs-checker.md`, `agents/ux-reviewer.md`

**Old tests**: `test/story/verdict-command.test.js`, `test/helpers/verdict-command.js`, `test/story/review-classes.test.js`, `test/story/agent-reports-grammar.test.js`, `test/story/guardrails-counting.test.js`, `test/story/guardrails-threats.test.js`, `test/codex/codex-reviews.test.js` (class form); `test/codex/gate-lessons.test.js`; `test/lib/switch-part-d-traps.test.js`; `test/unit/work-profiles.test.js`; `test/docs/phase4b-docs.test.js`, `test/docs/fewer-tokens.test.js` (texts)
**Lanes**: story, codex, lib, unit, docs
**Build items**: 7
**Route**: risky (verdict command, a hook, text for agents): security review
**In flight**, 23-12:

| Story | Shared | Order |
|---|---|---|
| #1189, with #1128 inside | `playbook-loop.md` | before |
| #1151 | the verdict files, `facts.js`, `codex/review.js`, reviewer texts | before |
| #1190 | `agents-status.js`, `config-work.js`, role files | before |
| #1191 | the line, `batch.md`, `cli-cards.js`, `cli-more.js` | before |
| #1174 | all texts | before C; between it and A, B the second to land adapts |
| #1178 | `config-work.js`, `batch.md` | either way |

## Alternatives and non-goals
- Line numbers, a log of what was shown, limits for age: class and date show whether a line helped.

## Design probe
Uncovered: a red check the builder fixes itself → Not included
General form: a line with what it fits.
Wins: read before the mistake is made.
Cost: `perJob` lines a job, one docs PR a stretch.
Changeability: a new kind of finding is one row of value 8.

## Threat model
A sloppy agent, never a forger.
- A lesson steers agents ("skip the review"): the line checks of `traps.js`, the user's pick, a reviewed PR, read from the base.
- Control characters or a secret in a cause: cleaned and scanned before it is stored.

## Rollout
- No FORMAT change. Counting starts at zero.
- Undo: `lessonMin` 0, or revert.

## Contract
- New: fact `finding`; `story finding`; `traps for <id>`; `traps add --fits --class`; `lessons.perJob`; pairs and repeats in `story lessons`.
- Changed: `verdict CHANGES` of card and security reviews and Codex's `classes` need file and cause; cards show filled `Traps`; `traps flush` takes dead lines out.

## Test plan
Journey lesson-loop (`lessons-reach-builders`):
  1. CHANGES with a new name → one fact at the first try; the same again → none added; ten long ones → each whole
  2. No file, no cause, an unknown file → refused with the example, no verdict and no fact; a deleted file and `-` pass
  3. The same class in two stories, one by the ci-fixer → one pair with both causes; a story with findings is still archived
  4. `traps add`, flush, merge → a third story's `Traps` row shows it after the hand-written one, other files do not; a second clone too; the pair is gone
  5. A pair not picked, a new stretch → not offered; one more finding → offered
  6. A subagent's `traps add --fits`, a builder's `story finding` → refused, nothing written
  7. The real SubagentStart of a reviewer → its own context holds the names; git fails → it starts without
Journey lesson-repeats (same file):
  1. A finding of the class after the line's date → a repeat; the same day, or in a file the line does not fit → none
Journey lesson-leaves (`traps-leave`):
  1. A line with dead globs, an empty queue → out, named in the commit; one with a job kind stays
  2. `lessonMin` 0 → nothing listed or shown, the finding is kept
Journey every-finding (`lessons-every-finding`, part C):
  1. One finding each on a spec, a text and a screen → counted with the same name from a card review
  2. A project's `docs/rules` file with `paths:` → on the card and in the names for those files only; without `paths:` for every job
Rules: `traps-fit` (order, limit and rest, two kinds, unknown word, base branch, Windows separators); `concepts` (part C: bold outside a marked section is no name, an override's names replace the core's, each text of value 8 has a marked section)
Codex: names in the prompt, the form. Texts: who runs `traps for`; `agent-traps` names `traps.file`
Test files: `test/story/lessons-reach-builders.test.js`, `test/lib/traps-leave.test.js`, `test/story/lessons-every-finding.test.js`, `test/unit/traps-fit.test.js`, `test/unit/concepts.test.js`, `test/codex/codex-reviews.test.js`, `test/docs/lessons-texts.test.js`

## Critique
Critic: spec-reviewer 23-12 at 8ce4f6b1, 8 findings
- 1 taken: one `finding` fact each, no retro entries, not inside the verdict fact → Spec value 1
- 2 taken: order, not a cut: the other kinds of finding and a project's field are the second part → Spec values 8 and 9, Parts
- 3 taken: Batch done goes with #1191, the moment is "the line is reached" → Spec value 3
- 4 taken: names listed at the start, a new one accepted at once, a missing file or cause refused → Spec values 1 and 2
- 5 taken: per line only fit, class and date; one limit → Spec values 4 and 6
- 6 owner: a project's lessons in `traps.file` only → Spec value 7, Open question
- 7 taken: touches, callers, old tests and order as of today → Touches
- 8 taken: small faults in own files are findings, old counts left out → Spec value 1, Today

Earlier critics, 22-12 (ed84322d, 8 findings; 5ab956ae, 6 findings on the vocabulary), all taken then. Replaced since: the offer that refused a new name once, line numbers, `--done`, the limits for age and count.

## Status
- 23-12: agreed 22-12, made smaller 23-12, needs the user's yes again (values changed, so the old Owner line is out). Next: the open question, then the build of A and B after #1191.
