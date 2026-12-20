<!-- template: spec -->
# An idea gets a Q&A before anything counts as agreed (#1104)

Goal: an idea or a wish is discussed first. Nothing is filed, specced or built until the user confirms what was understood.

## Root cause
| Cause | Where |
|---|---|
| a long message is read as agreed, and work starts from it | no rule says that an idea is discussion |
| the prompt hook adds context for build requests and briefs only | `scripts/hooks/guided-collab.js` |

## Behaviour
| Rule | What |
|---|---|
| R1 | A message that opens an idea or wish adds one context line: play it back and ask, file and build nothing yet |
| R2 | The play-back is a table (what I understood, where it goes, what stays open) and the questions go through the question tool |
| R3 | The last question confirms the rank: now, next in the batch, or Inbox. The recommended one follows the batch and the story's rank |
| R4 | A plain command ("fix this", "build it", "file it") is not an idea: no extra line |
| R5 | After the yes the story is filed (or updated) with the confirmed rank; only then a spec or a build |
| R6 | Unattended (Away, night): nobody can confirm, so the idea goes to the Inbox with its play-back and waits |

## Trigger words
Whole phrases at the start of a line, English only: "new idea", "idea:", "i have an idea", "what if", "i wish", "it would be nice", "we should". A missed phrase falls back to the rule in `rules/collaborating.md`, which every session reads.

## Spec values
1. Any idea or wish gets a Q&A before anything is agreed.
2. The play-back is a table plus questions.
3. The rank depends on the batch and the story's rank, and the user confirms it.

## Test plan
`test/hooks-guided-collab.test.js` (or the hook's existing test file): each trigger phrase adds the line; "fix this", "build it", a question and another agent's message do not; an idea that is also a long brief gets the idea line, not the brief line.

## Touches
`scripts/hooks/guided-collab.js`, its test, `rules/collaborating.md` (one table row), `docs/changes/1104-idea-qna.md`

## Non-goals
Other languages; a new story stage; enforcing that no file is written.

## Status
Draft, 20-12. Recommended answers, not confirmed by the owner: R3's three ranks, R6, the trigger phrases.
