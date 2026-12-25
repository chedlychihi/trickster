<!-- template: spec v4 -->
# Look OK in chat (#962)

Feature: the owner gives the Look OK of a screen story in the main conversation, by a chat reply; a hook on their own typed message records it. The typed shell command is not needed any more.
Today (`ship/merge.js:ready`, `lookWay`): merge refuses a UI story until a `look-ok` fact by "you" exists; the owner's ways are the dashboard card or the typed `!` command, and a project without the dashboard open has only the command. A project using trickster had to type that command: that is the bug.

## Use cases

- The owner sees the pictures in the conversation and says "Look OK" in the same place, in any project using trickster → Spec value 3
- A story with no pictures can still be looked at by chat → Spec value 5
- An agent's text, a hand-back or a task notice saying "Look OK" never opens the merge → Spec value 2
- A reply that came before the pictures were shown, or before the pictures changed, counts for nothing → Spec value 5
- A Look OK given in advance (standing, logged on the story) keeps working as it does → Spec value 9

## User journeys

First and daily:
- 1. a story in Your look has its pictures shown 2. the owner types "Look OK" 3. the hook records the `look-ok` fact with the message time and the pictures 4. merge no longer asks → test: look-ok-chat
- 1. a story has no pictures 2. the ask sets `shownAt` with an empty list 3. the owner's reply after it is recorded → test: look-ok-chat
Failure and recovery:
- 1. "Look OK" is typed before the pictures were shown 2. nothing is recorded, the hook says why 3. after the pictures are shown, the owner types it again 4. it is recorded → test: look-ok-chat
- 1. two stories wait for a look 2. a bare "Look OK" records nothing and names both 3. "Look OK #12" records #12 only → test: look-ok-chat
- 1. a fix changes the pictures 2. any earlier look-ok (chat, dashboard, typed, forced) is stale at merge 3. a new one is asked and recorded → test: look-ok-chat
Another person or machine:
- 1. a project that is not this repo, with no dashboard open 2. its owner types "Look OK" 3. its story gets the fact and its merge passes the look gate → test: look-ok-chat
- 1. a subagent's hand-back, a task notice or another session's message holds "Look OK" 2. nothing is recorded; a subagent's own question or tool call is never a proof → test: look-ok-chat-guards
Leaving and off:
- 1. `ui.lookStep` is off, or the story has no look 2. "Look OK" is an ordinary message; nothing is recorded → test: look-ok-chat-guards
- 1. the hook is missing (an old pinned copy) 2. merge says "run trickster update" and gives the typed fallback; the typed command and the dashboard card still record the fact → test: look-ok-chat-guards

## Spec values

Owner decisions (agreed before this draft, not asked again): (1) a chat reply first; the question-card button leaves this story (Alternatives); (2) always on for every clone, no per-clone switch, the typed command stays as a fallback; (3) proof is only the owner's own typed message read by a hook on the user's prompt, never any agent or tool text; the record names the message time and the pictures; a reply before the pictures were shown counts for nothing; it works in other projects using trickster; a standing Look OK stays as it is.

Threat model: a sloppy agent in the main conversation (it guesses and takes shortcuts; it does not forge). Classes: a forged prompt (an agent's text posing as the owner's message), a look-ok replayed after a fix, a look-ok for the wrong story, pictures claimed shown that were not, and prompts that are not typed by the owner (scheduled or loop prompts, hook-injected prompts). The first two fail by values 2 and 6, the third by value 4, the fourth by value 5 (one writer, refused for a subagent). For the last, `notTheUser` knows only three frames; whether the `UserPromptSubmit` payload marks a loop, scheduled or hook-injected prompt is checked against a real payload before the build, and the answer is a test in `look-ok-chat-guards`: a prompt the payload marks is ignored, and one it does not mark is an accepted limit written in value 11.

1. One record. A chat reply writes the existing `look-ok` fact, `by: "you"`, plus `via: "chat"` and `data` { `at` (the hook's own clock when it read the message, ISO), `pictures` (the labels the ask named, bounded), `pr`, `head` }. The merge gate keeps asking only for a `look-ok` by "you"; the dashboard card and the typed command write the same kind as today.
2. Proof, only the owner's own message. The reply is read by a new `UserPromptSubmit` hook (`scripts/hooks/look-ok-chat.js`, listed in `hooks/hooks.json` after `guided-collab`) from `payload.prompt`: counted only when it is a string, `notTheUser(prompt)` is false (`lib/not-the-user.js`) and the payload has no `agent_id`. Text an agent writes (a reply, a story note, a PR comment, a file) is never read as proof.
3. Words. The whole message, trimmed and without a final `.` or `!`, is `Look OK` (any case, `look-ok` and `lookok` too), optionally followed by `#<id>` or `story <id>`. A longer message is an ordinary message. "Needs changes" is not recorded by the hook.
4. Which story. The candidates are this clone's stories in stage `look` with a `look-asked` fact (`story/history.js`). One candidate: that one. Several: a bare Look OK records nothing and the hook's line names them; `#<id>` picks one. None, or an id that is not a candidate: nothing is recorded, one line says so. The hook never guesses between stories.
5. Pictures first, one writer, one fact kind. `trickster story look-shown <id>` writes a `look-asked` fact (the only kind; there is no `look-shown` fact; a re-ask keeps the stage `look`) with `data.shownAt` (its own clock), `data.pictures` (the labels only, at most 20 of at most 80 characters) and `data.head` (and `data.pr`, `null` before the PR). Only the main conversation runs it, when it puts the pictures before the owner; a subagent calling it is refused (value 8); the dashboard never sets `shownAt`. A story with no pictures: the same command with an empty list, and the owner's reply after it counts. A message with a time before `shownAt`, or a story with no `shownAt`, counts for nothing: nothing is recorded and the hook's line says "the pictures were not shown yet". The clock is the hook's receipt time, never a time written in the message or by an agent. The `data.head` is the PR's head from GitHub (`gh pr view`), or with no PR yet the head of the story's branch (#1328), never the HEAD of the folder the command runs in (the main conversation runs it from the main checkout); no branch, GitHub not readable, or a head that cannot be read is refused and records nothing. An ask with no head is stale at merge.
6. One staleness rule for every way. At merge, a `look-ok` of any kind (chat, dashboard, typed, forced) is stale when it is older than the newest `look-asked` of the story, or when a screen file changed from that ask's `data.head` to the PR head (`pr.headRefOid`; `ui.files` unset or unreadable: any moved head, #1328). The refusal says the look is old and the pictures must be shown and answered again. A chat `look-ok` also needs its own `data.head` to equal that ask's head. Two exemptions: a standing Look OK (value 9, marked `data.standing`), and a look-ok made before any `look-asked` existed (old stories stay valid). A re-ask keeps the stage `look`; `story/history.js` and `story/sync.js` (`displayOf`, the "your look" line) read the newest `look-asked` and show it once, with a test.
7. Always on, and the old copy. No config key, no switch, no profile knob. The hook runs in every project that has trickster's hooks (the plugin's `hooks.json`; the story store of `CLAUDE_PROJECT_DIR`; no name or path of one project; a session in a worktree resolves the story store through the main checkout, `lib/main-checkout.js`); with `ui.lookStep` off, or a story with no look, the hook does nothing. `lookWay` (`ship/merge.js`) names the chat only when the pinned copy has the hook, known by the file `.trickster/pkg/v<pin>/scripts/hooks/look-ok-chat.js` existing; otherwise it says "run trickster update" and gives the typed command with its `trickster setup --shim` note.
8. The texts. `skills/orchestrate/notice.md`, `skills/feature-build/SKILL.md` step 7, `skills/ship-a-branch/SKILL.md` and `docs/specs/trust-model.md` say the chat way first. `fact-guard` keeps refusing a subagent's typed look-ok and names `story look-shown` too (a subagent never claims the pictures were shown); the hook writes the fact itself, so no agent command is involved.
9. Standing Look OK (given in advance by the owner, logged on the story) stays as it is: a plain `look-ok` told apart by the mark `data.standing`; this hook neither reads nor writes it, and the stale rule of value 6 exempts it.
10. The report and the lock. The hook records with `store.record` and a short `lockMs` (about 2 s). It returns one `additionalContext` line: "Look OK recorded for #<id> (<time>, <n> pictures)" or the reason it recorded nothing. On a lock (423) it prints "say it again". It never blocks a prompt: an error or an unreadable store records nothing and says so in one line.
11. Safety limits, written down. An agent cannot make `UserPromptSubmit` fire. Freshness adds no trust: a typed look-ok by "you" passes the freshness rule of value 6 exactly like a chat one, and an agent in the main conversation that types the fallback command is the same limit as today (fact-guard and the call log cover a subagent). Accepted: a program with the owner's keyboard; a loop or scheduled prompt the payload does not mark (see the Threat model line).

## Touches

`scripts/hooks/look-ok-chat.js` (new), `hooks/hooks.json`, `scripts/story/facts.js` (`look-asked` data, `via` for `look-ok`), `scripts/ship/merge.js` (`lookWay`, the staleness rule), `scripts/story/` (the `look-shown` command; `history.js` and `sync.js` `displayOf` for the re-ask), `scripts/hooks/fact-guard.js` (the new command), skills and rules texts of value 8, `docs/specs/trust-model.md`, `docs/specs/trickster.md` Status, `CHANGELOG.md`; lanes unit and journeys. Security-relevant: the merge gate reads a new proof, so the risky route.

## Alternatives and non-goals

- A per-clone switch: rejected by the owner (decision 2).
- Reading the transcript instead of the prompt payload: rejected, the transcript holds agent text too.
- A natural-language reading of longer messages ("looks fine, ship it"): not now, a wrong guess opens the merge (value 3).
- "Needs changes" by the hook: not now.
- Recording the owner's whole message text: no, only its time is kept (the message may hold private words).
- The question-card button (a PostToolUse hook on the question tool): a later story that first captures a real answer payload, from the main conversation and from a subagent, before any code reads it.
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

Journey look-ok-chat (`test/journeys/look-ok-chat.test.js`): the hook run with real payloads against a temp project (spaces and non-ASCII letters in the path): reply, before the pictures, a story with no pictures, two stories, fresh pictures, a second project, merge passing the look gate.
Journey look-ok-chat-guards (`test/journeys/look-ok-chat-guards.test.js`): a hand-back, a task notice, another session's message, a payload with `agent_id`, loop, scheduled and hook-injected prompts as the real payload marks them, a lock (423), a worktree-session payload (the store through the main checkout), `story look-shown` by a subagent (refused), a longer message, `ui.lookStep` off, an old pinned copy (the refusal text), a hook error that never blocks; the hook's output never holds the owner's message.
Its files: `look-ok-chat-words` in `test/hooks/` (the matcher of value 3); `story-look-shown` in `test/` (the command: one `look-asked` fact with labels and head, at most 20 labels of 80 characters, an empty list for no pictures, a re-ask keeps the stage `look`, `displayOf` shows it once); `look-ok-stale-merge` in `test/` (a typed, dashboard and forced look-ok older than the newest ask is stale at merge; a push after the ask is stale; a standing OK and a look-ok made before any ask still pass).

## Status

Spec drafted; critic's findings and the owner's answers taken (see Critique).

## Critique

Critic's 8 findings, with the owner's answers:
- Who writes `look-asked` and `shownAt`: taken (value 5: `story look-shown`, labels and head).
- `shownAt` set by the dashboard or an agent's word: taken (only the explicit command of the main conversation; `pictures` are labels, bounded).
- The question-card button has no proof channel yet: taken, the button leaves this story (Alternatives, a later story that captures a real payload first).
- The hook's lock wait: taken (value 10: short `lockMs`, "say it again" on 423).
- Freshness for typed and forced look-oks: taken (values 6 and 11: freshness adds no trust, a typed one passes the same).
- Two staleness rules (chat and others): taken, one rule for every way (value 6); a story with no pictures: owner answer, an empty list counts (value 5).
- Old pinned copy named the chat in the refusal: taken (value 7: chat only when the copy has the hook, else "run trickster update" and the typed fallback).
- No threat model: taken (the Threat model line; the payload's marking of loop, scheduled and injected prompts is tested).
- Standing Look OK told apart from a plain one: taken (a mark `data.standing`, exempt from the stale rule; a look-ok before any ask stays valid; test: standing OK passes after an ask).
- Two fact kinds (`look-asked`, `look-shown`): taken, one kind `look-asked`; `story look-shown` writes it; a re-ask keeps the stage `look`; `history.js` and `sync.js` `displayOf` touched with a test.
- A push after the ask: taken (the newest ask's head must equal `pr.headRefOid` at merge; test).
- A subagent claiming the pictures were shown: taken (`story look-shown` refused for a subagent, `fact-guard` names it; guards test; the Threat model class).
- Pinned copy and worktree: taken (`lookWay` tests the file `.trickster/pkg/v<pin>/scripts/hooks/look-ok-chat.js`; the hook resolves the store through the main checkout; a worktree-session payload in the journey).
Owner: agreed 15-12, values 94139dfa, main d600ab12d
