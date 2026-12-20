<!-- template: spec v4 -->
# Stories and PRs are named by their title first (#1090)

Goal: the owner reads a title, not a number to look up.

## Root cause
| Where | Today |
|---|---|
| rules `chat-messages` point 4 and `workflow-block` | tell the model `#12 (login form)`: number first |
| titles line (`chat-titles` hook, #988) | adds titles under a reply, so bare numbers stay in the text |
| command output and hook messages | about 150 files each build their own `#id` text |

## Behaviour
### 1. One form
| Case | Form | Example |
|---|---|---|
| prose: replies, questions, recap box | title alone | Plan panel redo |
| the reader may type the number, or two titles look alike | title, then number | Plan panel redo (#1015) |
| command output, hook messages | title, then number | Plan panel redo (#1015) |
| a PR | title, then the PR number | Plan panel redo (PR 519) |
| a command to copy | unchanged | `trickster story show 1015` |
| a title that holds `(#n)` itself | number, then title | #1015 Follow-up (#998) |

### 2. Renamed where text leaves trickster
- One function, `renamed(text, items)` in `scripts/story/short.js`, turns a printed line into the form above.
- Applied to: the output and errors of `trickster story` (all but `--json`), and hook messages shown to a person.
- The printing files do not change.
- `#12`, `#12 (login form)` and `story #12` all become the form; a line that already has it stays.
- Unknown number or unreadable list: the line stays as it was.
- Never renamed: code spans, commands, URLs, `--json`, stored texts, card briefs, agent job names, PR titles, commit and branch names, and lines a hook reads back (`fact:`, `Round cap:`, verdict lines).

### 3. Chat
- Rules `chat-messages` and `workflow-block` give the form table. `trickster update` rewrites an installed block as today.
- The titles line counts `title (#12)` as named only when that story's title stands right before the number.

## Use cases
- A reply reports a merge. → Spec value 1
- `story status` lists stories. → Spec value 2
- A script reads `--json` output. → Spec value 3
- A hook reads a printed job name back. → Spec value 3

## User journeys
First and daily:
- status and a chat reply name stories by title. → test: title-first
Failure and recovery:
- no story known for a number: the line stays, nothing fails. → test: title-first
Another person or machine:
- each clone reads its own story list. → test: title-first
Leaving and off:
- knob `chatTitles` off: the titles line is off; the form stays. → test: title-first

## Spec values
1. The rules' text gives the form table.
2. `story` output and hook messages show `title (#id)`; a PR shows `title (PR n)`.
3. `--json`, stored texts, job names, lines a hook reads back and copied commands do not change.

## Touches
rules/chat-messages.md, rules/workflow-block.md, skills/orchestrate/list.md, docs/specs/status-and-tracks.md, scripts/story/short.js, scripts/story/cli.js, the hook message output (bin/trickster.js), scripts/hooks/chat-titles.js, test/phase4b-docs.test.js, test/journeys/title-first.test.js, the test lane in trickster.config.json

**Reuse:** `shortOf`, the mention pattern of `chat-titles.js`.

## Alternatives and non-goals
| Dropped | Why |
|---|---|
| Edit every printing file | about 500 lines; one rename does it |
| Rewrite chat replies with a hook | owner rejected rewrites (#988) |
| Always add the number in chat | owner: only when useful |

Non-goals: agent reports, old stored texts, the dashboard (follow-up story with a target picture).

## Threat model
A sloppy rename could break a gate that reads text back. It defends by renaming only what is shown to a person, never stored or parsed text.

## Design probe
Uncovered: the dashboard; the model may still write a number first.
General form: one rename at the exit, not one form in every file.
Wins: about 6 files; one place to change the form.
Cost: one list read per printed command; old tests that assert `#id` in `story` output change.
Changeability: the form lives in one function.

## Rollout
Next trickster version; no key, no migration.

## Contract
No new command or key.

## Test plan
Journey title-first (`test/journeys/title-first.test.js`, dashboard lane): status, next and a refusal show `title (#id)`; `title (#id)` is not doubled; `see (#12)` still gets the titles line; an unknown number stays; `--json`, a card brief, a `fact:` line and a command are unchanged; the rules hold the table.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | rename function, story output, hook messages | 3 |
| B | rules and titles line | 3 |

## Critique
| Finding | Taken |
|---|---|
| 1 workflow-block orders the old form | yes: Behaviour 3, Touches |
| 2 code reads printed forms back | yes: never-renamed list, Threat model |
| 3 150 files | yes: one rename at the exit (owner) |
| 4 "story list does not change" unclear | yes: stored texts, not command output |
| 5 dashboard has no target | yes: follow-up story |
| 6 function and "named" test unsettled | yes: `renamed`, Behaviour 3 |
| 7 journey and lane missing | yes: Test plan |

Owner: agreed 19-12, values 4dbdf63c, main f6172be2

## Status
Built: one display rename at the story CLI boundary; JSON, cards, PR names, stored text and parsed hook lines stay unchanged.
The titles hook recognises the matching title immediately before its number. Other system messages carry setup notices only;
their relay stays unchanged. The journey was already registered in the dashboard lane by the tests-first commit.
