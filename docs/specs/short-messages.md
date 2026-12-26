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
Reuse: `notice.md` step 5 (moves to the new rule), `rules/workflow.md` (the start text prints it again after a compaction), the guided-collab hook (it runs on an agent's report too and tells it from the user's words by `scripts/lib/not-the-user.js`, but says nothing there today), the tables of `trickster story status` (#698), the reader of session records (`scripts/lib/transcript.js`).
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
2. Form. The result is the first sentence. One thing: one or two sentences. Two or more: a table, `Story | What changed | Needs you`, at most 6 rows, then "and n more". A list only for steps in an order or choices. No opening words, no summary at the end, no "next I will". At most `messageLines` lines of text or rows; a table's head and the question do not count. The view at the start of a session keeps its own 12 lines, as a table.
3. The question stands last, alone, in full words; one question per message. It is asked once: while it is open, later messages leave it out; it stands under "Needs you", in the question round and in the hand-off (#1398). Ask it again, in full, only when what it asks or what a yes would do changed, or when the user wants the step that waits for it; for a yes before something that cannot be undone, a changed number counts too. With fixed choices it is asked through the question tool, as today; where that does not reach the user (another device, a running agent's report), the choices stand in brackets. What is asked is never only in the middle of a text.
4. Words. What it does for the user, not how it was made: no commit numbers, test counts, file names or names of agents, unless the user asked for them or needs them to act. Stories as `#12 (login form)`. A time with its condition. An error: what it means, why, what happens now.
5. Not shortened: an answer to "explain" or "why"; a warning about safety or lost data; a yes that is asked before something that cannot be undone; a failure or a stopped job; the report on return from Away and the hand-off of a session, which have their own rules. These are as long as they need to be, in the same plain words.
6. `work.profiles.<name>.messageLines`: 6 in every profile, 0 to 30, read from the profile in force (`profileOf`), changed per clone like its other values. A config without it gets the 6; no migration. 0 turns the limit and the reminder off. The doctor prints it with the other values of the profile.
7. The form stays in view. Its core is two lines in `rules/workflow.md`, which every session start prints and prints again after a compaction (the file stays under 1,100 bytes). The whole stands in one new rule, `chat-messages`, of at most 25 lines with two examples. When an agent's report arrives as a message of its own (a text that starts with one of the frames of `not-the-user.js`), the guided-collab hook adds one line, once: "News for the user? One table or sentence, at most 6 lines; a failure, a warning or a question in full. No news: one short line." A user's own message never gets it, nor one that only quotes a frame. An agent whose result comes back inside the same turn gets no line; the rule holds there. `notice.md`, `SKILL.md` and `session-end` name the rule and lose their own limits.
8. Measured, not guessed: `trickster story learn --messages [<session record>]`, a run of its own that works also with `learn.enabled` off and leaves the pack of `story learn` as it is. It prints one line for the replies after an agent's report and one for the replies to the user: how many, the middle one in words, how many over 120 words, all words. A reply is what the main conversation wrote between two messages, without the names of tools; agents' own talk is left out. Only counts, no text of a message, nothing saved. Without a record: "no session record found". The measure before: the middle reply after a report 84 words, 124 words for each report in all. Goal for the next two long sessions: half of both.

## Touches

**Files and callers**: new `rules/chat-messages.md`; `skills/orchestrate/notice.md` (step 5), `skills/orchestrate/list.md` (four phrases shorter: main had it over its size), `skills/orchestrate/SKILL.md` (its 5 lines; the start view's 12 stay), `skills/session-end/SKILL.md`, `rules/workflow.md`; `scripts/hooks/guided-collab.js`; `scripts/lib/config-work.js` and the doctor's lines; `scripts/story/learn.js` with a new `scripts/story/learn-messages.js`, `scripts/lib/transcript.js`.
**Old tests**: the tests that hold notice.md's step 5, the start text and the attended-away hook; the profile and doctor tests; the learn tests.
**Lanes**: docs, unit, hooks.
**Build items**: 4: the rule and the skills' lines; the hook; the setting; the count.
**In flight**: #938 changes other files of skill orchestrate; #937 (agents band) makes "an agent started" visible without a message, which helps value 1.

## Alternatives and non-goals

An output style of Claude Code: the user must choose it, it replaces their own, and it does not reach a session that runs. A hook that refuses a long message: it would be written twice and cost more. Only the text in the file, as today: the numbers above are with that text.

## Design probe

Uncovered: an app that forces a closing message on every event; value 1's one short line is the least that is possible there
General form: one rule on what is said, one place that brings it back, one number that shows whether it works
Wins: the user reads less and misses nothing; fewer tokens in each long session
Cost: about 40 tokens for each agent report; the reply to one is 124 words today
Changeability: the form is one file, the limit one number
Not applied: counting lines by a program before sending; no hook can change a message

## Rollout

Works from the next session after the update. Undo: `messageLines: 0`, or the previous version.

## Contract

New: rule `chat-messages`, `work.profiles.<name>.messageLines`, `trickster story learn --messages`, one line of the guided-collab hook on an agent's report. Changed: `rules/workflow.md` (two lines more). Kept: the pack of `story learn` and `--apply`.

## Test plan

Threat model: a warning or a question lost because the text had to be short; the text of a message kept where only a count belongs.
Journey short-messages-texts (`test/journeys/short-messages-texts.test.js`): the rule prints, holds values 1 to 5 with two examples in 25 lines, its exceptions are named; workflow.md holds the core and stays under its size; notice.md, SKILL.md and session-end name the rule and hold no limit of their own, SKILL.md keeps the start view's.
Journey short-messages-hooks (`test/journeys/short-messages-hooks.test.js`), the real hook: each frame gets the line once, with the profile's number and the words for a failure, a warning and a question; a report that says BLOCKED gets the same line; the user's message gets none, nor one that quotes a frame in its middle; `messageLines: 0` gives none; an unreadable config gives none and blocks nothing; the start text after a compaction holds the core.
Journey short-messages-count (`test/journeys/short-messages-count.test.js`), the real command on a made-up session record: replies split over several lines, tool names, an agent's own talk, a report, a user's message, an empty one; the numbers are right and no message text is printed; `learn.enabled` off; no record; the pack of `story learn` is unchanged.
Rules (unit tests): the setting's limits in each profile, the doctor prints it.
First real run: `story learn --messages` on the owner's record of 14-12, then on the next two long sessions.
Test files: `test/journeys/short-messages-texts.test.js`, `test/journeys/short-messages-hooks.test.js`, `test/journeys/short-messages-count.test.js`

## Critique

Scope: the owner's words of 29-11 and 14-12 on #339; "yes, build it" (14-12) on the form.
Critic: spec-reviewer 14-12 at 30327dc9f, 8 findings
- The hook says nothing on an agent's report today → Spec value 7, Reuse
- "No news" could mute a failure → Spec value 5 and 7: the exception stands in the line itself
- `story learn` cannot count this as it is → Spec value 8: a run of its own, a reply defined
- Other limits stay in the skills → Spec value 2 and 7, Touches; the start view keeps its 12
- Brackets against the question tool, the table against 6 lines → Spec value 2 and 3
- The start text already comes back after a compaction → Spec value 7: the core goes into `workflow.md`
- A setting of a profile or of the person → Spec value 6: stays in the profile, per clone, as the owner wants every such value; no migration
- Missing tests → Test plan: frames, BLOCKED, the count, learn off
Owner: agreed 14-12, values c5e5a851, main 62e26ac26

## Status

14-12: the critic's 8 findings worked in, the form agreed by the owner. Built (rule, hook line, setting, count); in review.
tests first: the commit "Tests first: short messages (#339) (failing)" (the first of the branch after the spec)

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
