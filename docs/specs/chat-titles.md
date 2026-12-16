<!-- template: spec v4 -->
# Story and PR numbers in chat carry their titles (#988)

Goal: the user never has to know what a number means.

## Root cause
Rule `chat-messages` (from #339) says a story is `#12 (login form)`, and nothing checks it. Tool output and agent
reports carry bare numbers, and short output styles drop the words. It slipped at least five times.

## Behaviour
1. At the end of a main-conversation turn a hook reads the reply. A known story number (`#12`) or a PR recorded on a
   story (`PR 34`) without its title is sent back once, with each number and its short title, to be rewritten.
2. A mention is fine when the text right after it is `(…)`, when it stands in brackets after words (`the form (#12)`),
   inside code, or in a table row that has words of that title.
3. The check runs on the question tool's text too: it is refused with the same list.
4. It never loops: a second stop of the same turn passes. An unreadable list or config passes silently.
5. Profile knob `chatTitles` (on by default, `trickster work set chatTitles off` for one clone). Agents are not checked.

## Use cases
- The reply says "PR 34 is merged" → Spec value 1
- A command in a code block holds `#12` → Spec value 2

## User journeys
First and daily:
- a reply names a story bare; it is rewritten with the title. → test: chat-titles
Failure and recovery:
- the story list cannot be read; the reply passes. → test: chat-titles
Another person or machine:
- each clone reads its own story list; no setup. → test: chat-titles
Leaving and off:
- the knob off: nothing is checked. → test: chat-titles

## Spec values
1. A known number without its title is sent back once with the titles to use.
2. Code, `(title)` forms and title-carrying table rows pass.

## Touches
hooks/hooks.json, a new scripts/hooks/chat-titles.js, hooks/pinned.js list, scripts/lib/config-work.js, test/

## Alternatives and non-goals
A reminder of titles before each reply: rejected by the owner, it can still slip. Non-goal: checking agents' reports.

## Design probe
Uncovered: app-only boxes (the next-step recap); a number of another repository.
General form: a reply rule that can be checked is checked at the turn's end.
Wins: titles always present without the user asking.
Cost: a sent-back reply shows twice on screen.
Changeability: the accepted forms live in one function.

## Rollout
Next trickster version; the knob has a default, no migration.

## Contract
Knob `chatTitles`.

## Test plan
Journey chat-titles (`test/journeys/chat-titles.test.js`): a fake stop input with a bare number is sent back with the title; the accepted forms, the second stop, the off knob and an unreadable list pass.
Rule tests: the question tool refusal; the knob default.

## Status
Draft. Next: critic, then Q&A.
