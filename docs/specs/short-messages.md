<!-- template: spec v4 -->
# Short, structured messages to the user (story #339)

Feature: every message the orchestrator writes to its user has one short form: the result first, a table when there are several things, the question last, and nothing that was said before. No news means no report.
Goal: the owner, 14-12: "brief structured bullet points, tables etc, no redundant messages, brief and meaningful text to its users and less token usage".
Measured on the owner's long session up to 14-12: 366 replies after an agent's report with 45,000 words, the middle one 84 words; 160 replies to the owner with 33,000 words, the middle one 167. The rule of today (5 lines) stands in one step of one long file, for agent reports only.
Who: everyone who works with trickster in the app, the terminal or an editor; the main conversation writes, agents report as today.
Flow:
  1. Something happens: the user asks, an agent reports, a question comes up
  2. The main conversation checks: is this new for the user, does it need them → no: one line of at most 12 words, or nothing where the app allows it
  3. Yes → the form of value 2, in the user's language
Who can do what: the user may ask for more at any time ("explain", "details"); then the limits do not hold for that answer.
Created / changed: none, only texts and one line of measurement.
Ends / cleanup: none.
Settings: `work.profiles.<name>.messageLines` (6; 0: no limit and no reminder), changed per clone like the other values of a profile.
Notifications: none.
Reuse: `notice.md` step 5 (moves to the new rule), `rules/workflow-block.md` (its sentence on names of stories), the welcome hook (its text comes back after a compaction), the guided-collab hook (it already runs on an agent's report), the tables of `trickster story status` (#698), `trickster story learn` (it already reads the session's record).
Not included: the texts trickster's commands and hooks print (#835, #253); the written report for the owner (#844); what agents write to each other (rule `agent-reports`).
Open questions: none.

## Use cases

- The user wants to see the news at the first glance when something is finished → Spec value 2
- The user wants to know what they must do when something waits for them → Spec value 3
- The user wants no message when nothing changed for them → Spec value 1
- The user wants to compare when several stories moved → Spec value 2
- The user wants to understand without knowing the code when a thing is explained → Spec value 4
- The user wants the whole explanation when they ask for it → Spec value 5
- The user wants to spend their usage on work when a long session runs → Spec value 7
- A user wants longer or shorter messages when the standard does not fit → Spec value 6

## User journeys

First and daily:
- 1. three agents report 2. the user reads one table with what changed 3. the one question stands last → test: short-messages-texts
- 1. the user asks where things stand 2. they get the table, no story told again → test: short-messages-texts
Failure and recovery:
- 1. the conversation was compacted 2. the form still holds, its text came back with the start text → test: short-messages-hooks
- 1. something went wrong 2. the message says what it means for the user, why, and what happens now, also when that takes more lines → test: short-messages-texts
Another person or machine: none: same as First and daily above
Leaving and off:
- 1. the profile says `messageLines: 0` 2. no limit, no reminder → test: short-messages-hooks

## Spec values

1. News or not. A message is for what changed for the user: something finished, broken, decided, or waiting for them. Not news: an agent started, tests written, a commit, a story moved, a step of the plan. Where the app wants a closing line anyway: one line of at most 12 words. A fact is told once; what the app's own box or list shows is not repeated.
2. Form. The result is the first sentence. One thing: one or two sentences. Two or more: a table, `Story | What changed | Needs you`, at most 6 rows, then "and n more". A list only for steps in an order or choices. No opening words, no summary at the end, no "next I will". At most `messageLines` lines; a table counts as its rows.
3. The question stands last, alone, in full words, with its choices in brackets; one question per message. What is asked is never only in the middle of a text.
4. Words. What it does for the user, not how it was made: no commit numbers, test counts, file names or names of agents, unless the user asked for them or needs them to act. Stories as `#12 (login form)`. A time with its condition. An error: what it means, why, what happens now.
5. Not shortened: an answer to "explain" or "why"; a warning about safety or lost data; a yes that is asked before something that cannot be undone; a failure. These are as long as they need to be, in the same plain words.
6. `work.profiles.<name>.messageLines`: 6 in every profile, 0 to 30. 0 turns the limit and the reminder off. The doctor prints it with the other values of the profile.
7. The form stays in view. It stands in one new rule, `chat-messages`, of at most 25 lines with two examples. The start text of a session names its core in two lines, so it is back after a compaction. When an agent's report arrives, the hook adds one line of at most 20 words: "News for the user? One table or sentence, at most 6 lines. No news: one short line." `notice.md` and the skills name the rule and lose their own copies.
8. Measured, not guessed: `trickster story learn` prints one line per session: "Messages: 84 words in the middle, 110 over the limit of 366". It reads only counts; no text of a message is kept. Goal for the first two sessions after the update: half the words after an agent's report.

## Touches

**Files and callers**: new `rules/chat-messages.md`; `skills/orchestrate/notice.md` (step 5), `skills/orchestrate/SKILL.md` ("Every completion notice", "Session start"), `skills/session-end/SKILL.md`, `rules/workflow-block.md`; `scripts/hooks/welcome.js`, `scripts/hooks/guided-collab.js`; `scripts/lib/config-work.js` and the config's description; `scripts/story/learn*.js`.
**Old tests**: the tests that hold notice.md's step 5 and the size of the start text; the profile tests; the learn tests.
**Lanes**: docs, unit, hooks.
**Build items**: 4: the rule and the skills' lines; the two hooks; the setting; the count.
**In flight**: #938 changes `list.md` and `plan.md`, not `notice.md`; #937 (agents band) makes "an agent started" visible without a message, which helps value 1.

## Alternatives and non-goals

An output style of Claude Code: the user must choose it, it replaces their own, and it does not reach a session that runs. A hook that refuses a long message: it would be written twice and cost more. Only the text in the file, as today: the numbers above are with that text.

## Design probe

Uncovered: an app that forces a closing message on every event; value 1's one short line is the least that is possible there
General form: one rule on what is said, one place that brings it back, one number that shows whether it works
Wins: the user reads less and misses nothing; fewer tokens in each long session
Cost: about 30 tokens for each agent report, against about 110 words it saves
Changeability: the form is one file, the limit one number
Not applied: counting lines by a program before sending; no hook can change a message

## Rollout

Works from the next session after the update. Undo: `messageLines: 0`, or the previous version.

## Contract

New: rule `chat-messages`, `work.profiles.<name>.messageLines`, one line of `trickster story learn`, one line of the guided-collab hook on an agent's report. Changed: the start text of a session (two lines more, inside its size limit).

## Test plan

Threat model: a warning or a question lost because the text had to be short; the text of a message kept where only a count belongs.
Journey short-messages-texts (`test/journeys/short-messages-texts.test.js`): the rule prints, holds values 1 to 5 with two examples in 25 lines; notice.md, SKILL.md and session-end name it and hold no copy; value 5's exceptions stand in it.
Journey short-messages-hooks (`test/journeys/short-messages-hooks.test.js`): the start text holds the two lines, also after a compaction; an agent's report gets the one line with the profile's number; a user's own message gets none; `messageLines: 0` gives none.
Rules (unit tests): the setting's limits in each profile; the count on a made-up session record (an agent's report, a user's message, an empty one), and that no message text is in its output.
First real run: the next two long sessions, counted before and after.
Test files: `test/journeys/short-messages-texts.test.js`, `test/journeys/short-messages-hooks.test.js`

## Critique

Scope: the owner's words of 29-11 and 14-12 on #339.

## Status

14-12: draft. Next: the critic, then the owner's yes.

## Examples

Before, 14-12, after an agent's report (63 words): "The tests for #938 (…) and #944 (…) are written. 18 of them fail for now, as they should before the build, and the builder has just started on both stories. Drawing 5 of the dashboard is still being made. Nothing new is merged, and you don't need to do anything."
After: "Nothing new for you; two stories are being built."

When something changed:

| Story | What changed | Needs you |
| --- | --- | --- |
| #12 (login form) | live: people can sign in with their e-mail | no |
| #13 (password reset) | the check found a mistake, it is being fixed, about 20 min | no |
| #14 (new start page) | the drawing is ready | look at it |

Is the start page's drawing right (yes / change something)?
