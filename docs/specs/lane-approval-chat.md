<!-- template: spec v4 -->
# Lane approval in chat (#972)

Goal: the owner approves all changed lane commands with one chat reply.

## Root cause
A changed command needs `trickster approve <lane>` per lane, each behind an Allow prompt
(`scripts/lanes/approve-cli.js`). The stop text of `scripts/lanes/unapproved.js` asks for one command per lane.

## Behaviour
1. `trickster approve --show` prints every unapproved command of this checkout at once (lane, command, testGlob,
   env.pass) and saves that list in the clone's trust folder. The session puts the list in chat.
2. A whole owner message "approve lanes" records every command of the saved list. A hook reads it, as
   `look-ok-chat.js` does: not an agent frame, no `agent_id`, nothing else in the message.
3. The hook answers with the lanes and commands it approved, then drops the list. With no saved list it records
   nothing and says to show first.
4. Only what was shown is approved: approval is keyed on the exact command, so a command changed after the list was
   shown, or later, asks again.
5. Away holds it as it holds `approve` today. The typed commands and `--all` stay.

## Use cases
- A branch changes three lane commands; the owner reads them together and replies once → Spec value 1
- An agent's report or a task notice says "approve lanes" → Spec value 2
- A command changes after the owner's reply → Spec value 3

## User journeys
First and daily:
- show, the list in chat, "approve lanes", the next check runs the lanes. → test: lane-approval-chat
Failure and recovery:
- "approve lanes" with no list shown records nothing and says why. → test: lane-approval-chat
Another person or machine:
- approvals and the list stay in each clone's trust folder. → test: lane-approval-chat
Leaving and off:
- the owner does not reply; the lanes stay unapproved, `approve <lane>` still works. → test: lane-approval-chat

## Spec values
1. One whole chat message of the owner approves every command shown.
2. Only the owner's own message counts; an agent cannot forge it.
3. A command not in the shown list, or changed since, is not approved.

## Touches
scripts/lanes/approve-cli.js, scripts/lanes/unapproved.js, a new scripts/hooks/lane-ok-chat.js, hooks/hooks.json,
scripts/hooks/trust-guard.js (if the list's file is not covered), skills/ship-a-branch/SKILL.md,
skills/setup/SKILL.md, test/, the test lane in trickster.config.json

**Reuse:** `look-ok-chat.js`, `notTheUser`, `unapprovedLanes`, `record` (scripts/lanes/approval.js), `hooks/pinned.js`.

## Alternatives and non-goals
Recording whatever is unapproved at reply time: rejected, it approves commands the owner never saw. Non-goals:
splitting lanes, changing the Allow prompt of `approve`, agents approving anything.

## Design probe
Uncovered: the session could relay the list wrongly in chat (the hook's answer repeats the true commands); a script
feeding the hook a fake input, the same limit as Look OK.
General form: an owner yes in chat is bound to a saved record of what was asked.
Wins: one reply for many lanes.
Cost: one more hook on each prompt, silent unless the words match.
Changeability: the accepted words are one pattern.

## Rollout
Next trickster version; no config or state format change, the approvals file is as today.

## Contract
`trickster approve --show`; the chat words `approve lanes`.

## Test plan
Journey lane-approval-chat (`test/journeys/lane-approval-chat.test.js`): show then reply approves all shown; an agent
frame, an `agent_id`, extra words, no list and a changed command approve nothing.

## Status
Draft. Build items: (1) `approve --show` with the saved list, (2) the hook, (3) the stop text and skills point to it.
Open question: the words (recommended: "approve lanes" only, never a bare "ok" or "approve").
Open question: the typed message approves after the list was only saved, not provably shown in chat; is the hook's
repeat of the commands enough (recommended: yes).
