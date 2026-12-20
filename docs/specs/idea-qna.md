<!-- template: spec v4 -->
# An idea gets a Q&A before anything counts as agreed (#1104)

Goal: an idea or a wish is discussed first. No spec and no build until the user confirms what was understood.

## Root cause
| Cause | Where |
|---|---|
| a long message is read as answers to the questions | `scripts/hooks/guided-collab.js` (`QA_CONTEXT`), `rules/collaborating.md` |
| several rules file or act on an idea in the same turn | `skills/orchestrate/SKILL.md`, `list.md`, `batch.md` |

## Use cases
- A short wish in the middle of other work → Spec value 1
- A long message that is still being thought through → Spec value 2
- An idea that belongs to an existing story → Spec value 3
- An idea said while leaving, or in an unattended run → Spec value 4

## User journeys
First and daily:
- idea, play-back table, questions, rank pick: the story is Agreed, then specced. → test: idea-qna
- "spec now" with no batch open: a new batch is offered with this story. → test: idea-qna
Failure and recovery:
- "no, that's not it": a new play-back, nothing changed; a skipped question leaves it in the Inbox at stage Idea. → test: idea-qna
Another person or machine:
- nothing is shared with the other clone until the story's PR. → test: idea-qna
Leaving and off:
- an idea in Away or night is treated as a skipped question. → test: idea-qna

## Behaviour
| Rule | What |
|---|---|
| R1 | An idea or wish is played back before anything is agreed: a table (what I understood, where it goes, what is open), then the question tool |
| R2 | The last question offers two options with a reason each: **spec now** (ranks into the current batch) or **save** (Inbox). The recommended one follows the batch and the story's rank |
| R3 | The story has a visible stage: Idea (discussing), Agreed, then Spec. Only the user's answer makes it Agreed; a spec for an idea that is not Agreed is refused |
| R4 | A plain command ("fix this", "build it", "file it", "continue") is not an idea |
| R5 | The idea is recorded at stage Idea in the same turn, so it is never lost; recording is not agreeing |
| R6 | An idea that joins an existing story is logged on it as an idea; the story's spec changes only after the yes |
| R7 | These rules win over "file it at once" and "a small one is done at once" in the orchestrate skill |

## The hook (`guided-collab`)
- Order: leaving, then review, read-only and declined requests, then idea, then information request, then build request.
- An idea line replaces `QA_CONTEXT`. Trigger: a line starting "new idea", "idea:", "i have an idea", "what if", "i wish", "it would be nice", or "we should <verb>" (not "we should be"); or any message over 600 characters that is not a plain command.
- "what if" counts even as a question. A leaving message that holds an idea gets both lines.
- The line, exact: "An idea or wish: play it back as a table, ask with the question tool, and confirm spec now or save. Nothing is agreed, specced or built before the answer."

## Spec values
1. Any idea or wish gets a Q&A before anything is agreed.
2. The play-back is a table plus questions.
3. The user picks "spec now" or "save", and is told why one is recommended.
4. The Q&A is a visible stage: Idea, Agreed, Spec; no spec before Agreed.

## Parts
| Part | What |
|---|---|
| A | rules and hook (R1, R2, R4 to R7) |
| B | the visible stage and the refusal (R3) |

## Touches
`scripts/hooks/guided-collab.js`, `skills/orchestrate/SKILL.md`, `list.md`, `batch.md`, `skills/feature-build/SKILL.md`, `rules/collaborating.md`, `docs/changes/1104-idea-qna.md`; part B: `scripts/story/` stages and `spec-ready`.

## Alternatives and non-goals
Not done: other languages; a block on writing files. A rule alone was rejected: it is what fails today.

## Design probe
Uncovered: an idea in other words and under 600 characters relies on the skill's rule.
General form: one context line and one stage, for any project.
Wins: no work starts from a half-said idea.
Cost: one extra question round per idea.
Changeability: the trigger list and the length are two constants.

## Rollout
Part A first, then B. B adds a stage: a migration step with its test.

## Contract
No new command in part A. Part B adds the stages to the story list and the dashboard.

## Test plan
Journey idea-qna (`test/journeys/idea-qna.test.js`, part B)

`test/workflow-wired-in.test.js` and `test/workflow-wired-in-regressions.test.js`: each trigger adds the line; "fix this", "build it", "we should be good, merge it" and an agent's message do not; "what if we add dark mode?" does; a long brief gets the idea line. Part B: `test/phase4-orchestration.test.js` or a new journey: spec refused at stage Idea, allowed at Agreed.

## Critique
- 1 taken: stages in R3 and part B
- 2 taken: two options with a reason, journey "no batch open"
- 3 taken: long messages get the idea line
- 4 taken: order, replacement and exact line
- 5 taken: no fallback claimed; the miss is in the Design probe
- 6 taken: R7 and the Touches rows
- 7 taken: recorded at stage Idea in the same turn
- 8 taken: template v4, real test files

## Status
Draft, 20-12, critic done. Not confirmed by the owner: the trigger list, 600 characters, two parts.
