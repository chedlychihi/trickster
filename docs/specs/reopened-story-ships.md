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

1. `trickster ship` treats a story whose `reopenedPr` equals its linked PR as a story without a PR. The new, open PR becomes the story's link.
2. Every other story linked to a merged PR is refused with today's text.
3. Value 1 holds only when the checked-out branch is the story's own `link.branch`; any other branch is refused, and the text names `trickster story set <id> --branch <branch>`.

Root cause: `scripts/ship/ship.js:94` asks only whether the linked PR is merged. `docs/specs/one-pr-per-story.md` (Spec value 5) already agreed that a reopened story takes a new PR; `samePr` allows it only once that PR is open, which ship itself has to open.

## Parts

| Part | One concern | Build items |
|---|---|---|
| A | Ship reads the reopened mark | 1 |

## Touches

- `scripts/ship/ship.js`
- `test/ship/reopened-story-ship.test.js`
- `docs/changes/1180-reopened-ship.md`
- only if the link needs it: `scripts/story/sync.js`, `scripts/story/stories.js`

## Alternatives and non-goals

- Not chosen: `gh pr create` by hand, which skips the ship gates.
- Not included: a notice at `card save` (gaps run, #1172).

## Design probe

Uncovered: `card save` still says nothing about a reopened story; that notice is part F of the gaps run (#1172). → Not included
General form: a reopened story ships like a story without a PR.
Wins: a story built in parts needs no workaround for its second PR.
Cost: one more condition in one check.
Changeability: the condition reads the existing mark; removing it restores today's refusal.

## Rollout

No config or state change.

## Contract

The refusal text stays; it no longer meets a reopened story on its own branch.

## Test plan

`test/ship/reopened-story-ship.test.js`, real CLI, fake `gh`, a temp project with spaces and non-ASCII letters:

Journey reopened-story-ship (`test/ship/reopened-story-ship.test.js`):

- a reopened story ships from its new branch and its link names the new PR (red)
- a reopened story with another branch checked out is refused and keeps its link (guard)
- a merged story that was never reopened is refused (guard)

## Threat model

- Another branch's PR: value 3 ties the ship to the story's own branch; `samePr` still refuses a PR that another story links.
- The merged PR's record: its merged fact and `reopenedPr` stay, and close nothing (`staleMerge`, #1164).

## Decisions

- Pulled out of the gaps run (value 22) because it blocks the Plan panel now.

## Critique

- Taken from the critic on the gaps run's part F (22-12): without value 3, ship takes the PR of whatever branch is checked out.

## Status

Drafted 22-12, not built.
