<!-- template: spec v4 -->
# An idea that joins a story sends it back to its spec (story #946)

Feature: when the owner's new idea joins a story that exists, the story's next step is its spec: drafted, or drafted again, in the same turn. A spec that does not hold the owner's newest words is not ready.
Goal: the owner, 14-12: "you missed to respec the status line story when a new idea worth spec joined the story ... fix the workflow".
What happened: on #339 the owner's words were saved as a decision and a note with a proposal, and the next question was "build it next?". The owner had to say "draft the spec". With a spec agreed before, nothing would have shown it at all: `spec-ready` compares the spec with itself and with the code of main, never with the story's log.
Who: the owner (says the idea), the main conversation (places it and drafts), the story commands (remind and refuse).
Flow:
  1. The owner says an idea; it belongs to a story that exists → it joins that story, word for word
  2. Does it change what the user gets? No (a wording, a fact, a pick inside the spec) → the log is enough, with the reason
  3. Yes → by the story's state: value 2 → the spec is drafted or drafted again now, the critic reads it, one round with the owner
  4. Only then a job card, a test or a build
Who can do what: only the owner's words count as an idea here; a subagent never writes a decision (as today).
Created / changed: a line in the spec's `## Critique` for each idea taken in.
Ends / cleanup: none.
Settings: `work.profiles.<name>.specReady` (block or warn) holds for this check too. None new.
Notifications: one line of the command that saves the idea.
Reuse: `trickster story log --kind decision --source`, the `moved-in` entries of `triage duplicate` and `accept --story`, `assess` in `scripts/story/spec-ready.js` (the five doors already ask it), `--still-right "<why>"` with its `Checked:` line (#894), skills `triage` and `feature-build`.
Not included: ideas of agents and reviewers (they stay in the Inbox until the owner takes them); an issue from GitHub (issue intake); which story an idea belongs to (#336).
Open questions: none.

## Use cases

- The owner wants their new idea planned when it joins a story that has no spec → Spec value 2
- The owner wants an agreed plan opened again when they add something to it → Spec value 2
- The owner wants the running build to hold when their idea changes what is built → Spec value 2
- The owner wants a small remark to stay a remark when it changes nothing → Spec value 1
- The owner wants to be sure that no build starts without their newest words when a card is made → Spec value 4
- The main conversation wants to be told the next step when it saves the idea → Spec value 3

## User journeys

First and daily:
- 1. the owner adds an idea to a story 2. the command says the spec is next 3. the draft comes back with the idea in it → test: idea-joins-story
Failure and recovery:
- 1. the idea was saved and forgotten 2. the job card is refused and names the owner's words 3. the spec takes them in and the card is saved → test: idea-joins-story
Another person or machine: none: same as First and daily above
Leaving and off:
- 1. the profile warns only 2. the work goes on with a warning → test: idea-joins-story
- 1. the owner is away 2. the spec is drafted with the idea and waits, no build starts → test: idea-joins-texts

## Spec values

1. Worth a spec: the idea changes what the user gets or sees, who it is for, or a Spec value. Not worth one: a wording, a fact, a pick between options the spec already holds. In doubt it is worth one. The main conversation says which it is, in one line.
2. By the story's state, in the same turn, without first asking "shall I build it":
   - no spec: the story is accepted and its spec drafted (short spec for a bug); when other work goes first by the plan, the story gets the next step "your spec Q&A" and the owner is told when;
   - a spec, nothing built: the spec is changed, the critic reads the change, the owner gets one round, before and after;
   - tests or a build running: the agent is told to stop at a commit; the spec is changed first. An idea that can ship on its own becomes a new part and the build goes on;
   - merged or closed: a new story with `--from`.
3. The command says it. `trickster story log <id> --kind decision --source owner`, and a text that moves in from an Inbox item, print one more line by that state: "next: #12's spec does not hold these words yet: change it now (skill feature-build), or say why not: trickster story spec-ready 12 --still-right "<why>"". With no spec: "next: draft #12's spec now (skill feature-build)". A subagent's entry prints nothing new.
4. `spec-ready` and the doors that ask it (card, brief, tests, build, Codex) refuse a story when an owner's decision or a moved-in text is newer than the spec's last agreement, until `--agreed`, `--unattended` or `--still-right` is recorded after it. The refusal quotes at most 100 characters of the newest one and counts the others. Entries from before this change do not count. Work that has tests or a build already is not locked (as today for a changed spec); there value 3's line is the sign.
5. `--agreed` after such an idea asks for its line in `## Critique`: `- <the idea in short> → Spec value n | declined: <why>`. `trickster story spec-ready <id>` lists the ideas with no line. Only a count is compared, not the words.
6. The texts: `skills/orchestrate/list.md` and `skills/triage/SKILL.md` get values 1 and 2 in three lines, `skills/feature-build/SKILL.md` names the re-spec as a way in. No text says it twice.

## Touches

**Files and callers**: `scripts/story/spec-ready.js`, `scripts/story/spec-agree.js`, new `scripts/story/owner-ideas.js`, the log command's output (`scripts/story/cli.js` or the file it calls), `scripts/story/management-facts.js` (moved-in), `skills/orchestrate/list.md`, `skills/triage/SKILL.md`, `skills/feature-build/SKILL.md`, `rules/feature-spec.md`.
**Old tests**: the spec-ready tests, the log and triage command tests, the texts' tests.
**Lanes**: docs, unit, the lane of the spec-ready tests.
**Build items**: 3: the check; the command's line; the texts.
**In flight**: PR 460 (#938) changes `spec-agree.js`, `list.md` and `feature-build`; this one starts after it. #339 changes `notice.md`, not these.

## Alternatives and non-goals

Only a sentence in the skill: it was the skill that was passed over on 14-12. Sending the story back to the stage Spec by itself: an answer inside the spec's round would move it too. Judging by a program whether an idea is worth a spec: the words decide that, not a pattern.

## Design probe

Uncovered: an idea that stands only in the chat and is never saved; the retro's corrections are the only trace
General form: the owner's newest words are either in the agreed spec or answered with a reason
Wins: no idea gets lost between the log and the build
Cost: one more line in the log command, one more reason for "not ready"
Changeability: what counts as an idea stands in one small file
Not applied: a list of all ideas of a story on the dashboard; the story window shows the log

## Rollout

Works after the update, for entries written after it. Undo: `--still-right`, or the profile's `specReady: warn`.

## Contract

Changed: the output of `story log --kind decision --source owner` and of the exits that move a text in (one line more); `spec-ready` has one more reason. New lines in `## Critique` for ideas. Kept: all flags.

## Test plan

Threat model: an idea of the owner that is built around; a story locked by an answer the owner gave inside the round; a text with control signs in the refusal.
Journey idea-joins-story (`test/journeys/idea-joins-story.test.js`), the real commands in a temp project: no spec, the line says draft; an agreed spec, then an owner's decision: the line, the card refused with the quoted words; taken in and agreed again: the card is saved; `--still-right` does it too; a text moved in from the Inbox counts; a decision from before the agreement, a subagent's entry and a note do not; tests already written: not locked, the line is printed; `specReady: warn` warns; two ideas: the count; a long text is cut and its control signs are gone.
Journey idea-joins-texts (`test/journeys/idea-joins-texts.test.js`): list.md, triage and feature-build hold the test of worth and the four states, also for Away.
Rules (unit tests): the size limits of the changed files hold.
First real run: the next idea of the owner that joins a story.
Test files: `test/journeys/idea-joins-story.test.js`, `test/journeys/idea-joins-texts.test.js`

## Critique

Scope: the owner's correction of 14-12; "for this one its fine" (#339 itself needs nothing).

## Status

14-12: draft. Next: the critic, then the owner's yes, then failing tests after PR 460 is merged.
