<!-- template: spec v4 -->
# An idea that joins a story sends it back to its spec (story #946, third trigger of #894)

Feature: when the owner's new idea joins a story that exists, the story's next step is its spec, in the same turn. An agreed spec that does not answer the idea is stale, like one whose area changed on main (#894, docs/specs/stale-specs.md).
Goal: the owner, 14-12: "you missed to respec the status line story when a new idea worth spec joined the story ... fix the workflow".
What happened: on #339 the owner's words were saved and the next question was "build it next?". #894 holds a spec for two reasons, main changed in its area or its agreed values changed; an idea in the story's log is neither.
Who: the owner (says the idea), the main conversation (marks it, places it, drafts), the story commands (remind and hold).
Flow:
  1. The owner says an idea that belongs to a story → it is saved word for word on that story
  2. It changes what the user gets → it is marked as an idea, the command names the next step
  3. The spec takes it in or declines it with a reason, the critic reads the change, one round with the owner
  4. Only then a job card, a test or a build
Who can do what: only the main conversation marks an idea (decisions are refused to a subagent, as today).
Created / changed: one `Idea <n>:` line in the spec's `## Critique` for each idea.
Ends / cleanup: none.
Settings: `work.profiles.<name>.staleSpecs` (block or warn), the one of #894.
Notifications: one line of the command that saves the idea.
Reuse: `assess`, `critiqueOf` and the five doors of `scripts/story/spec-ready.js`, the stale reason and its setting (#894), the log's entry types (`scripts/story/log-types.js`), the round of stale-specs value 4.
Not included: ideas of agents and reviewers (the Inbox); finding which story an idea belongs to (#336); a decision without the mark.
Open questions: none.

## Use cases

- The owner wants their new idea planned when it joins a story → Spec value 2
- The owner wants the running build to hold when their idea changes it → Spec value 2
- The owner wants a small remark to stay a remark when it changes nothing → Spec value 1
- The main conversation wants to be told the next step when it saves an idea → Spec value 3
- The owner wants no build without their newest idea when a card is made → Spec value 4

## User journeys

First and daily:
- 1. the owner adds an idea to a story 2. the command says the spec is next 3. the spec comes back with the idea in it → test: idea-joins-story
Failure and recovery:
- 1. the idea was saved and forgotten 2. the job card is held and quotes it 3. its line stands in the spec and the card is saved → test: idea-joins-story
Another person or machine:
- 1. the spec is read on another computer whose list does not have the idea 2. nothing is held there → test: idea-joins-story
Leaving and off:
- 1. the profile only warns 2. the work goes on with the warning → test: idea-joins-story
- 1. the owner is away 2. the spec is drafted with the idea and waits → test: idea-joins-texts

## Spec values

1. Worth a spec: the idea changes what the user gets or sees, who it is for, or a Spec value. Not worth one: a wording, a fact, a pick between options the spec holds, a yes. In doubt it is worth one.
2. By the story's state, in the same turn, without asking "shall I build it" first:
   - no spec: it is drafted now; when other work goes first, the next step is "your spec Q&A" and the owner is told when;
   - a spec, nothing built: the spec is changed, the critic reads the change, one round with the owner;
   - tests or a build running: the agent stops at a commit and the spec is changed first; an idea that can ship alone becomes a new part and the build goes on;
   - merged or closed: a new story with `--from`.
3. The mark: `trickster story log <id> --kind decision --source "<the owner's words>" --idea "<text>"`. The command answers with the idea's number on this story and the next step: "idea 1 on #12: change its spec now and answer it there: Idea 1: → Spec value n | declined: <why>"; without a spec: "idea 1 on #12: draft its spec now". `--idea` with another kind is refused.
4. The hold: a spec with fewer answers than ideas is stale at the doors of `specReady`, by the setting `staleSpecs`: `#12: the spec is stale: idea 2 of the owner has no answer ("<at most 100 characters>"): change the spec, or add "Idea 2: declined: <why>" to ## Critique`. Only ideas in the story's own log count; a story with tests or a build already is not held, as in #894. Ideas are told apart by their number, never by time.
5. An `Idea <n>:` line in `## Critique` ends with `→ Spec value <n>` or `declined: <why>`; it is not counted as an answer to a finding of the critic. An idea that changes a Spec value needs the owner's new yes by #894's second trigger; a declined one needs none.
6. The texts: `skills/orchestrate/list.md` gets values 1 and 2 in at most four lines, `skills/triage/SKILL.md` and `skills/feature-build/SKILL.md` one line each that name them. `docs/specs/stale-specs.md` names the third trigger.

## Touches

**Files and callers**: `scripts/story/spec-ready.js`, new `scripts/story/owner-ideas.js`, `scripts/story/log-types.js`, `scripts/story/cli-inbox.js`, `skills/orchestrate/list.md`, `skills/triage/SKILL.md`, `skills/feature-build/SKILL.md`, `docs/specs/stale-specs.md`.
**Old tests**: the spec-ready and stale-specs tests, the log command's tests, the texts' tests.
**Lanes**: docs, unit, the lane of the spec-ready tests.
**Build items**: 3: the mark; the hold; the texts.
**In flight**: the draft way (PR 460) changes two of the skills and is merged first.

## Alternatives and non-goals

Every decision of the owner counts: a "yes" or a pick would lock its own story. Comparing times: a spec's agreement has only a day, and another computer another log. Only a reminder without a hold: it was the rule that was passed over on 14-12, and the hold is #894's, not a new one.

## Design probe

Uncovered: an idea that is saved without the mark; the owner's correction in the retro is the only trace
General form: a spec is stale when something it must answer has no answer: main's changes, its own values, the owner's ideas
Wins: no idea gets lost between the log and the build
Cost: one flag, one reason more for "stale"
Changeability: what counts as an idea stands in one small file
Not applied: a list of open ideas on the dashboard

## Rollout

Works after the update, for ideas marked after it; old entries have no mark. Undo: a declined line, or `staleSpecs: warn`.

## Contract

New: the flag `--idea` of `story log`, the line `Idea <n>:` in `## Critique`, a third reason for a stale spec. Kept: everything else.

## Test plan

Threat model: an idea that is built around; a story locked by the owner's own yes; control signs in the quoted text.
Journey idea-joins-story (`test/journeys/idea-joins-story.test.js`), the real commands in a temp project: no spec: the answer says draft; an agreed spec and an idea: the answer with its number, the card held and the idea quoted; its line added: the card is saved; declined: saved, no new yes asked; a decision without the mark, right after the yes: nothing held; two ideas, one answered: the other is named; tests already written: not held; `staleSpecs: warn` warns; a log without the idea (another computer): nothing held; the critic's findings still need their own lines; a long text is cut and its control signs are gone; `--idea` with a note, or from a subagent, is refused.
Journey idea-joins-texts (`test/journeys/idea-joins-texts.test.js`): list.md holds the test of worth and the four states, also for Away; triage and feature-build name them.
Rules (unit tests): the size limits of the changed files hold.
First real run: the owner's next idea that joins a story.
Test files: `test/journeys/idea-joins-story.test.js`, `test/journeys/idea-joins-texts.test.js`

## Critique

Scope: the owner's words of 14-12: the correction, "there was an older story related to this" (#894), "Yes right" to #946 as its third trigger.
Critic: spec-reviewer 14-12 at 06e4a97aa, 8 findings
- Every decision would have locked a story, also a "yes" → Spec value 3: an explicit mark
- No times can be compared → Spec value 4: numbers, no clock
- `--still-right` leaves no trace → Spec value 5: a declined line in its place
- Whose log counts → Spec value 4: the story's own
- Idea lines would pass as answers to findings → Spec value 5
- Wrong files, no setting named → Touches; Spec value 4: `staleSpecs`
- Drop the hold, only warn → declined: the owner agreed to the same door as #894; without clocks its false locks are gone
- Missing tests → Test plan: after the yes, two computers, the findings count
Owner: agreed 14-12, values f36929e5, main 62e26ac26

## Status

14-12: agreed by the owner as the third trigger of #894; the critic's findings worked in. Built (#946): the mark, the hold at the five doors, the texts. Next: the owner's next idea that joins a story is the first real run.
