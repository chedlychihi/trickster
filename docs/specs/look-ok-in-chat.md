<!-- template: spec v4 -->
# Look OK in chat (#962)

Feature: the owner gives the Look OK of a screen story in the main conversation, by a reply or by a button in a question card; a hook on their own typed message records it. The typed shell command is not needed any more.
Today (`ship/merge.js:ready`, `lookWay`): merge refuses a UI story until a `look-ok` fact by "you" exists; the owner's ways are the dashboard card or the typed `!` command, and a project without the dashboard open has only the command. A project using trickster had to type that command: that is the bug.

## Use cases

- The owner sees the pictures in the conversation and says "Look OK" in the same place, in any project using trickster → Spec value 3
- The owner prefers a button: the question card has "Look OK" and "Needs changes" → Spec value 1
- An agent's text, a hand-back or a task notice saying "Look OK" never opens the merge → Spec value 2
- A reply that came before the pictures were shown, or before the pictures changed, counts for nothing → Spec value 5
- A Look OK given in advance (standing, logged on the story) keeps working as it does → Spec value 9

## User journeys

First and daily:
- 1. a story in Your look has its pictures shown 2. the owner types "Look OK" 3. the hook records the `look-ok` fact with the message time and the pictures 4. merge no longer asks → test: look-ok-chat
- 1. the question card shows Look OK and Needs changes 2. the owner picks Look OK 3. the same fact is recorded, by the button → test: look-ok-chat
Failure and recovery:
- 1. "Look OK" is typed before the pictures were shown 2. nothing is recorded, the hook says why 3. after the pictures are shown, the owner types it again 4. it is recorded → test: look-ok-chat
- 1. two stories wait for a look 2. a bare "Look OK" records nothing and names both 3. "Look OK #12" records #12 only → test: look-ok-chat
- 1. a fix changes the pictures 2. the earlier Look OK stops counting 3. a new one is asked and recorded → test: look-ok-chat
Another person or machine:
- 1. a project that is not this repo, with no dashboard open 2. its owner types "Look OK" 3. its story gets the fact and its merge passes the look gate → test: look-ok-chat
- 1. a subagent's hand-back, a task notice or another session's message holds "Look OK" 2. nothing is recorded; a subagent's own question or tool call is never a proof → test: look-ok-chat-guards
Leaving and off:
- 1. `ui.lookStep` is off, or the story has no look 2. "Look OK" is an ordinary message; nothing is recorded → test: look-ok-chat-guards
- 1. the hook is missing (an old pinned copy) 2. the typed command and the dashboard card still record the fact → test: look-ok-chat-guards

## Spec values

Owner decisions (agreed before this draft, not asked again): (1) a chat reply or a question-card button, recorded the same way; (2) always on for every clone, no per-clone switch, the typed command stays as a fallback; (3) proof is only the owner's own typed message read by a hook on the user's prompt, never any agent or tool text; the record names the message time and the pictures; a reply before the pictures were shown counts for nothing; it works in other projects using trickster; a standing Look OK stays as it is.

1. One record, two ways. Both write the existing `look-ok` fact, `by: "you"`, plus `via: "chat"` and `data` { `at` (the hook's own clock when it read the message, ISO), `way` ("reply" or "button"), `pictures` (the list the ask named), `pr`, `head` (the PR head the pictures were of) }. The merge gate keeps asking only for a `look-ok` by "you"; the dashboard card and the typed command write the same kind as today.
2. Proof, only the owner's own message. The reply is read by a new `UserPromptSubmit` hook (`scripts/hooks/look-ok-chat.js`, listed in `hooks/hooks.json` after `guided-collab`) from `payload.prompt`: counted only when it is a string, `notTheUser(prompt)` is false (`lib/not-the-user.js`: no hand-back, no task notice, no other session's message) and the payload has no `agent_id`. The button is read by a `PostToolUse` hook on the question tool from the tool's own result (the harness's answer to the owner's pick), for the main conversation only, and only for a card the hook itself saw asked with the header `Look OK #<id>`. Text an agent writes (a reply, a story note, a PR comment, a file) is never read as proof.
3. Words. The whole message, trimmed and without a final `.` or `!`, is `Look OK` (any case, `look-ok` and `lookok` too), optionally followed by `#<id>` or `story <id>`. A longer message is an ordinary message, not a Look OK (it may be "Look OK but the header is wrong"). "Needs changes" is not recorded by the hook: it is an ordinary message the main conversation reads.
4. Which story. The candidates are this clone's stories in stage `look` with a `look-asked` fact (`story/history.js`). One candidate: that one. Several: a bare Look OK records nothing and the hook's context line names them; `#<id>` picks one. None, or an id that is not a candidate: nothing is recorded, one line says so. The hook never guesses between stories.
5. Pictures first. `look-asked` gets `data.shownAt` (when the pictures were put before the owner: on the dashboard card, or in the conversation by the main conversation's `trickster story look-shown <id>`), `data.pictures` (the labels and the PR head they were made at) and `data.head`. A message with a time before `shownAt`, or a story with no `shownAt`, counts for nothing: nothing is recorded and the hook's line says "the pictures were not shown yet". The clock is the hook's receipt time, never a time written in the message or by an agent.
6. Fresh pictures. A new `look-asked` (the head changed, a fix round, the pictures re-made) starts again: the merge gate counts a chat `look-ok` only when its `data.at` is not before the latest `look-asked`'s `shownAt` and its `data.head` is that ask's head. A dashboard or typed `look-ok` keeps its present meaning (no `via: "chat"`: unchanged). The refusal then says the look is old and asks again.
7. Always on. No config key, no switch, no profile knob. The hook runs in every project that has trickster's hooks (the plugin's `hooks.json`; the story store of `CLAUDE_PROJECT_DIR`; no path or name of one project); a project without a UI or with `ui.lookStep` off has no look candidate, so the hook does nothing. A project's own words are not read: the message words are the product's (value 3).
8. The fallback and the texts. `lookWay` (`ship/merge.js`) names the chat first: "reply Look OK in this conversation (or press the button, or the card on the dashboard)", then the typed command with its `trickster setup --shim` note. `skills/orchestrate/notice.md`, `skills/feature-build/SKILL.md` step 7, `skills/ship-a-branch/SKILL.md` and `docs/specs/trust-model.md` say the same. `fact-guard` keeps refusing a subagent's `story fact ... look-ok`; the hook writes the fact itself, so no agent command is involved.
9. Standing Look OK (given in advance by the owner, logged on the story) is unchanged: it is neither read nor written by this hook, and the merge gate's check for it is not touched.
10. The report. The hook returns one `additionalContext` line: "Look OK recorded for #<id> (<time>, <n> pictures)" or the reason it recorded nothing (values 3 to 6). It never blocks a prompt: an error, an unreadable store or a lock held records nothing and says so in one line.
11. Safety limits, written down. The proof is one sloppy-agent boundary: an agent cannot make `UserPromptSubmit` fire, and a subagent has no question card to the owner. Accepted: a program with the owner's keyboard, and a main-conversation agent that types the fallback command (the same as today; the call log and fact-guard cover a subagent).

## Touches

`scripts/hooks/look-ok-chat.js` (new), `hooks/hooks.json`, `scripts/story/facts.js` (`look-asked` data, `via` for `look-ok`), `scripts/ship/merge.js` (`lookWay`, the chat fact's freshness check), `scripts/dashboard/actions.js` (showing the pictures sets `shownAt`), `scripts/story/` (a `look-shown` command), skills and rules texts of value 8, `docs/specs/trust-model.md`, `docs/specs/trickster.md` Status, `CHANGELOG.md`; lanes unit and journeys. Security-relevant: the merge gate reads a new proof, so the risky route.

## Alternatives and non-goals

- A per-clone switch: rejected by the owner (decision 2).
- Reading the transcript instead of the prompt payload: rejected, the transcript holds agent text too.
- A natural-language reading of longer messages ("looks fine, ship it"): not now, a wrong guess opens the merge (value 3).
- "Needs changes" by the hook: not now.
- Recording the owner's whole message text: no, only its time is kept (the message may hold private words).
- Dropping the typed command or the dashboard button: they stay.
- Not included: the Look in the new dashboard's design; the screenshot lane of any project.

## Design probe

Uncovered: a project whose screens have no pictures at all (no lane); a long chat where the pictures were shown many turns ago
General form: one proof rule for every owner-only fact: the owner's own typed message (or a button of the harness), read by a hook, bound to what was shown and when; a later fact kind reuses the matcher and the freshness rule
Wins: the owner never leaves the conversation; one path in every project
Cost: one more prompt hook, one more proof source in the merge gate to keep in step
Changeability: a new owner-only fact is one entry (words, stage, freshness) in the hook's list

## Rollout

Ships in the plugin with the hooks; a project gets it through `trickster update` (the pinned copy). Before the update the fallback works. No switch to turn on.

## Contract

State format: `look-asked` facts gain `data.shownAt`, `data.pictures`, `data.head`; `look-ok` gains `via: "chat"` and `data` (all optional, older facts stay valid). No `scripts/lib/migrations.js` step is needed because every field is optional (the critic checks this); this repo's `trickster.config.json` is unchanged. No config key.

## Test plan

Journey look-ok-chat (`test/journeys/look-ok-chat.test.js`): the hook run with real payloads against a temp project (spaces and non-ASCII letters in the path): reply and button, before the pictures, two stories, fresh pictures, a second project, merge passing the look gate.
Journey look-ok-chat-guards (`test/journeys/look-ok-chat-guards.test.js`): a hand-back, a task notice, another session's message, a payload with `agent_id`, a longer message, `ui.lookStep` off, a missing hook, a hook error that never blocks; the hook's output never holds the owner's message.
Its files: `look-ok-chat-words` in `test/hooks/` (the matcher of value 3).

## Status

Spec drafted (critic next, then the Q&A round).
