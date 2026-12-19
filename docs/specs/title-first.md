<!-- template: spec v4 -->
# Stories and PRs are named by their title first (#1090)

Goal: the owner reads a title, not a number to look up.

## Root cause
| Where | Today |
|---|---|
| rule `chat-messages` point 4 | tells the model `#12 (login form)`: number first |
| titles line (`chat-titles` hook, #988) | adds titles under a reply, so bare numbers stay in the text |
| command output, dashboard texts | built from `#id (title)` or `#id` alone in many files, no shared form |

## Behaviour
### 1. One form
| Case | Form | Example |
|---|---|---|
| prose: replies, questions, recap box | title alone | Plan panel redo |
| the reader may type the number, or two titles in the text look alike | title, then number | Plan panel redo (#1015) |
| command output, dashboard texts | title, then number (their readers type it) | Plan panel redo (#1015) |
| a PR | what it does, then number when needed | start page (PR 34) |
| a command to copy | unchanged | `trickster story show 1015` |

- Title = the story's short title (`shortOf`). A PR takes its story's short title.
- Never a number first, never a bare number.

### 2. Who follows it
| Part | Change |
|---|---|
| chat | rule `chat-messages` point 4 and its example; the titles line counts `title (#12)` as named |
| command output and hook messages | one function builds the name; every place uses it |
| dashboard | the same function's browser copy |

## Use cases
- A reply reports a merge. → Spec value 1
- `story status` lists stories. → Spec value 2
- A script reads `--json` output. → Spec value 3

## User journeys
First and daily:
- status and a chat reply name stories by title. → test: title-first
Failure and recovery:
- no title known: the number alone (`#12`), nothing fails. → test: title-first
Another person or machine:
- each clone reads its own story list. → test: title-first
Leaving and off:
- knob `chatTitles` off: the titles line is off; the form stays. → test: title-first

## Spec values
1. The rule's text gives the form table of Behaviour 1.
2. Command output and dashboard texts show `title (#id)`; a PR shows `title (PR n)`.
3. `--json` output, facts, the story list, commit and branch names, and copied commands do not change.
4. A story without a title shows `#id`.

## Touches
rules/chat-messages.md, scripts/story/short.js (the function), scripts/hooks/chat-titles.js, the printing files under
scripts/ and hooks/, dashboard-src/, test/

**Reuse:** `shortOf`, `cutTitle` (dashboard-src/shared).

## Alternatives and non-goals
| Dropped | Why |
|---|---|
| Rewrite replies with a hook | owner rejected rewrites in #988 |
| Always add the number in chat | owner: only when useful |

Non-goals: agent reports and hand-offs between agents; old stored texts.

## Design probe
Uncovered: the model may still write a number first; the titles line catches a bare one only.
General form: one naming function for every text a person reads.
Wins: readable messages; one place to change the form.
Cost: many printing files; old tests asserting `#id (title)` change.
Changeability: the form lives in one function.

## Rollout
Next trickster version; no key, no migration.

## Contract
No new command or key.

## Test plan
Journey title-first (`test/journeys/title-first.test.js`): status, next and a refusal show `title (#id)`; a story without a title shows `#id`; `--json` unchanged; rule text holds the table.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | the function, the rule, the titles line | 3 |
| B | command output and hook messages | 4 |
| C | dashboard texts | 2 |

## Status
Draft from the owner's Q&A (19-12). Next: critic.
