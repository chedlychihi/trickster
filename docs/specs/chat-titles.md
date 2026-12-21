<!-- template: spec v4 -->
# Story and PR numbers in chat carry their titles (#988)

Goal: the user never has to know what a number means.

## Root cause
Rule `chat-messages` (from #339) says a story is `#12 (login form)`, and nothing checks it. Tool output and agent
reports carry bare numbers, and short output styles drop the words. It slipped at least five times.

## Behaviour
1. At the end of a main-conversation turn a Stop hook reads the reply. For every known story number (`#12`) or PR
   recorded on a story (`PR 34`, `PR #34`) without its title, it prints one line under the reply (`systemMessage`):
   `#12 login form · PR 34 start page`. The reply is not blocked and no model turn follows.
2. The title is the story's short title (`shortOf`). Each number appears once in the line. A number after `PR` is a PR.
3. A mention that already carries its title is left out: the next text is `(…)`. Code, links and URLs are skipped.
4. The question tool: the same line for the numbers in its question and option descriptions. Nothing is refused.
5. No known bare number: nothing is printed. An unreadable list or config prints nothing.
6. Config knob `chatTitles` (off by default since #1139, owner 21-12; a project opts in with "on"). Agents are not checked.

## Use cases
- The reply says "PR 34 is merged" → Spec value 1
- A command in a code block holds `#12` → Spec value 2

## User journeys
First and daily:
- a reply names a story bare; the titles line appears under it. → test: chat-titles
Failure and recovery:
- the story list cannot be read; nothing is printed. → test: chat-titles
Another person or machine:
- each clone reads its own story list; no setup. → test: chat-titles
Leaving and off:
- the knob off: nothing is printed. → test: chat-titles

## Spec values
1. A known number without its title gets one titles line under the reply, with no rewrite.
2. Code, links and `(title)` forms are left out.

## Touches
hooks/hooks.json, a new scripts/hooks/chat-titles.js, scripts/lib/config-work.js, rules/chat-messages.md, test/,
the test lane in trickster.config.json

**Reuse:** `shortOf` (scripts/story/short.js), the story list reader, `hooks/pinned.js` as for other hooks.

## Alternatives and non-goals
Sending the reply back to be rewritten: rejected, 6 of 10 replies would show twice. A reminder before each reply:
rejected, it can still slip. Non-goal: checking agents' reports.

## Design probe
Uncovered: app-only boxes (the next-step recap); text written before a tool call; a number of another repository.
General form: what a reply rule needs is added by a hook, not asked of the model.
Wins: titles always present, no extra tokens.
Cost: one extra line under replies that name numbers bare.
Changeability: the accepted forms live in one function.

## Rollout
Next trickster version; the knob has a default, no migration.

## Contract
Config knob `chatTitles`.

## Test plan
Journey chat-titles (`test/journeys/chat-titles.test.js`): a fake Stop input with bare numbers prints the titles line; the left-out forms, the off knob and an unreadable list print nothing.
Rule tests: the question tool line; the knob default.

## Critique
- 1 taken: a titles line instead of a rewrite (owner).
- 2 taken: each number once, title from `shortOf`.
- 3 taken: a number after `PR` is a PR.
- 4 taken: a config knob; no clone switch.
- 5 taken: nothing is refused; question and descriptions only.
- 6 taken: exit 0 with a message; text before tool calls is listed as uncovered.
- 7 taken: links and URLs skipped; no table-row pass.
- 8 taken: Touches fixed, Reuse line added.
Owner: agreed 17-12, values 1fb1889d, main aa6882bc8

## Status
Critic taken; owner chose the titles line. Tests first: the commit "Tests first: titles line in chat (failing)". Next: build.
