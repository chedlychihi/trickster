<!-- template: spec v4 -->
# A reopened story ships its second PR (#1180)

Goal: a story reopened over its merged PR ships again, without a workaround.
Done when: A reopened story ships and takes its new PR; a merged story that was not reopened is still refused.

## Use cases

- Parts B to D of a story are built after part A's PR merged and the story was reopened (#1096) → Spec value 1
- A finished story gets a second PR by mistake → Spec value 2
- Another branch is checked out while the reopened story ships → Spec value 3

## User journeys

First and daily:
- 1. part A merged, story reopened, parts B to D built; `trickster ship` opens the second PR and the story names it. → test: reopened-story-ship
Failure and recovery:
- 1. ship stops after the PR opened; the next ship finds that open PR and updates it, as today. → test: reopened-story-ship
Another person or machine: none: the reopened mark is read from this clone only
Leaving and off: none: no switch and no new state

## Spec values

1. `trickster ship` treats a story whose `reopenedPr` equals its linked PR as a story without a PR. Ship writes `view.prs[<n>] = {state: "OPEN", branch}` for every PR it found or created, before it records the facts; then the new PR becomes the story's link, its merge closes the story, and the ship after that is refused.
2. Every other story linked to a merged PR is refused with today's text.
3. Value 1 holds only when the checked-out branch is the story's own `link.branch`; any other branch is refused with its own text, which names `trickster story set <id> --branch <checked-out branch>`. `--branch` alone keeps the merged PR in the link, as today.
4. A reopened story whose checked-out branch or found PR is linked by another story is refused, naming that story. A reopened story that was resolved again is refused as in value 2.
5. The owner's forced accept of a story ends at the story's next merge: no later PR passes a merge gate on it.

Root cause: `scripts/ship/ship.js:94` asks only whether the linked PR is merged. `docs/specs/one-pr-per-story.md` (Spec value 5) already agreed that a reopened story takes a new PR; `samePr` allows it only once that PR is open, which ship itself has to open.

## Parts

| Part | One concern | Build items |
|---|---|---|
| A | Ship reads the reopened mark | 1 |

## Touches

- `scripts/ship/ship.js`
- `scripts/ship/approval-carry.js`, `scripts/ship/review-refusal.js`, `test/unit/review-approval-head.test.js` (value 5)
- `test/ship/reopened-story-ship.test.js`
- `docs/changes/1180-reopened-ship.md`

## Alternatives and non-goals

- Not chosen: `gh pr create` by hand, which skips the ship gates.
- Not included: a notice at `card save` (gaps run, #1172).
- Not included: auto-ship of a reopened story (`scripts/ship/auto-ship.js:34`); it ships by hand.

## Design probe

Uncovered: `card save` still says nothing about a reopened story; that notice is part F of the gaps run (#1172). → Not included
General form: a reopened story ships like a story without a PR.
Wins: a story built in parts needs no workaround for its second PR.
Cost: one more condition in one check.
Changeability: the condition reads the existing mark; removing it restores today's refusal.

## Rollout

No config or state change.

## Contract

- A merged story that was not reopened keeps today's refusal text.
- A reopened story on another branch gets the text of value 3; one whose PR belongs to another story gets the text of value 4.

## Test plan

`test/ship/reopened-story-ship.test.js`, real CLI, fake `gh`, a temp project with spaces and non-ASCII letters:

Journey reopened-story-ship (`test/ship/reopened-story-ship.test.js`):

- a reopened story ships from its new branch and its link names the new PR; that PR's merge closes the story, and the next ship is refused (red)
- a reopened story with another branch checked out is refused with the text of value 3 and keeps its link (red: the text)
- a reopened story whose branch has another story's PR is refused, naming it (red)
- a merged story that was never reopened is refused (guard)

## Threat model

- Another branch's PR: value 3 ties the ship to the story's own branch, value 4 refuses a PR that another story links; today `samePr` only logs that and ship reports success.
- The merged PR's record: its merged fact and `reopenedPr` stay, and close nothing (`staleMerge`, #1164).

## Decisions

- Pulled out of the gaps run (value 22) because it blocks the Plan panel now.

## Critique

- Taken from the critic on the gaps run's part F (22-12): without value 3, ship takes the PR of whatever branch is checked out.
- 1, taken: the new link was never written (value 1, Test plan).
- 2, taken: a PR that another story links passed silently (value 4).
- 3, taken: the refusal texts are named (value 3, Contract).
- 4, taken as not included: auto-ship of a reopened story (Alternatives and non-goals).
Owner: recommended answers, unattended 22-12, values 30c429bf, main 2e4a88fd3

## Status

Built 22-12 (part A), with value 5 and the review round's three lows.
