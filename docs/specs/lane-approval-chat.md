<!-- template: spec v4 -->
# Lane approval in chat (#972)

Goal: the owner reads all changed lane commands together and approves them with one chat reply.

## Root cause
The stop text offers one `approve <lane>` per lane, so the owner cannot read all commands together and answer in
chat. `approve --all` also approves lanes never listed.

## Behaviour
1. `trickster lanes --unapproved` (outside `approve`, so no Allow prompt) takes `laneRows` filtered by `refusal`,
   saves command, testGlob and env.pass in `<trust>/lanes-shown.json`, and prints per lane `- <name>: <command>`
   (testGlob and env.pass when set), then `Reply "approve lanes" within 1 hour to approve all <n> commands.` A refusal
   no record can fix is listed as `Not approvable by reply: <name>: <why>`. A hidden-mark command saves nothing.
2. A whole owner message `approve lanes` or `approved` records the saved list, read by a hook as in
   `look-ok-chat.js`. It answers `Approved <n> lane commands: <name> runs <command>; ...` and drops the list.
3. It records nothing and says so: `Nothing approved: no shown list. Run trickster lanes --unapproved first.` (only
   for "approve lanes"; "approved" with no list is silent), `... the shown list is older than 1 hour. Show it again.`,
   `... the shown list was replaced by another one. Show it again.` (a second show, different, still unanswered).
4. A partial save: `Approved <k> of <n>: <name> was not saved (<reason>). Show again.`
5. Only shown commands are approved: a command changed later asks again. Away holds the record, not the show. It
   works from a base checkout.
6. `fact-guard` refuses shell calls that run or feed `lane-ok-chat`, main session included; plain readers pass under
   [exact-guards.md, part D](exact-guards.md#fix). `*trickster* hook lane-ok*` joins the ask rules.
   The list file joins DENY, `trustFile` and trust-guard's names.

Threat model: a sloppy or over-eager agent; classes: fed hook input, edited list file, agent frame, scheduled prompt,
stale or swapped list.

## Use cases
- A branch changes three lane commands; the owner reads them together and replies once → Spec value 1
- An agent's report, a fed hook call or a task notice says "approved" → Spec value 2
- A command changes after the owner's reply → Spec value 3

## User journeys
First and daily:
- show, the list in chat, "approve lanes", the next check runs the lanes. → test: lane-approval-chat
Failure and recovery:
- a stale, replaced or missing list records nothing and says why. → test: lane-approval-chat
Another person or machine:
- approvals and the list stay in each clone's trust folder. → test: lane-approval-chat
Leaving and off:
- the owner does not reply; the lanes stay unapproved, `approve <lane>` still works. → test: lane-approval-chat

## Spec values
1. One whole chat message of the owner approves every command shown.
2. Only the owner's own message counts; an agent cannot forge it.
3. A command not in the shown list, or changed since, is not approved.

## Touches
**Files and callers:** bin/trickster.js (verb, usage), scripts/lanes/approve-cli.js, unapproved.js, a new
scripts/hooks/lane-ok-chat.js, hooks/hooks.json, scripts/hooks/fact-guard.js, trust-guard.js,
scripts/install/plugin-settings.js, skills ship-a-branch, setup, update.
**Old tests:** test/phase1-hooks.test.js (the UserPromptSubmit list), test/setup-install-deny.test.js.
**Lanes:** the new test joins lane `unit`; old ones select `unit` and `install`. **Build items:** 3.
**In flight:** #970 shares files (docs/specs/faster-changes.md).
**Reuse:** `look-ok-chat.js`, `notTheUser`, `laneRows`, `refusal`, `record`, `hooks/pinned.js`.

## Alternatives and non-goals
Recording whatever is unapproved at reply time: rejected, it approves unseen commands. Non-goals: splitting lanes,
changing `approve`, agents approving anything.

## Design probe
Uncovered: the session could relay the list wrongly (the hook's answer repeats the true commands).
General form: an owner yes in chat is bound to a saved record of what was asked.
Wins: one reply for many lanes.
Cost: one more hook on each prompt, silent unless the words match.
Changeability: the accepted words are one pattern.

## Rollout
Next trickster version; no config or state format change, the approvals file is as today.

## Contract
`trickster lanes --unapproved`; the chat words `approve lanes`, `approved`.

## Test plan
Journey lane-approval-chat (`test/journeys/lane-approval-chat.test.js`): show then each word approves all shown; agent
frame, `agent_id`, extra words, a shell call of the hook, an edited list file, a replaced or expired list, a changed
command, Away and a partial save. A subagent's show is refused (fact-guard, and the verb for TRICKSTER_AGENT or a logged agent call).
Accepted limit (owner decision, night 17-12): a scheduled or loop prompt the `UserPromptSubmit` payload does not mark counts as typed, as in look-ok-in-chat.md value 11; no real run pins it.

## Critique
- 1 taken: the shell cannot feed the hook; threat model line; scheduled prompt checked in a real run.
- 2 taken: the show verb is outside `approve`; Away does not hold it.
- 3 taken: the list file is named and protected.
- 4 taken: a replaced list is marked; the list expires in 1 hour.
- 5 taken: `laneRows` by `refusal`, saved fields and lines given.
- 6 taken: Touches rows filled.
- 7 taken: test lines added, open questions settled.
- 8 taken: the root cause names `approve --all`.
Owner: agreed 17-12, values f7833820, main c1385babd

## Status
Draft, critic folded in. Owner: "approved" counts too (17-12).
Build items: (1) the show verb and saved list, (2) the hook and its guards, (3) stop text and skills.
