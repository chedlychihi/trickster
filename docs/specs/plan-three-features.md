<!-- template: spec v4 -->
# The plan is three features that finish (#1093)

Goal: the owner sees what was promised, what is done of it and what changed, and no feature scatters into loose steps.

## Root cause
| Problem | Today | Seen |
|---|---|---|
| Order is recomputed | the plan is computed from tracks and priorities | the sequence changes without a word |
| A line is a story | an idea becomes many steps on their own | the feature is lost from view |
| Every find is a story | lows, ideas, problems | 409 filed in 14 days, 190 closed as dropped or duplicate |
| Nothing records a push-back | a story just moves down | old promises end silently |

## Behaviour
| Part | Rule |
|---|---|
| Plan | the open batch; its lines are at most 3 features, in an order only the owner changes |
| Feature | a main story; its parts and stories sit under it, shown "2 of 5 done" |
| Finish | the planner offers the first feature's open parts before the next feature's |
| Joins by itself | a blocker, or a fix a planned feature is broken without; marked "added <date>: why" |
| Joins by the owner | any Inbox item the owner moves in, inside a feature, marked the same way |
| Leaves | only by the owner, with why; stays listed as "taken out <date>: why" |
| New finds | go to the Inbox, not counted in the plan; the weekly review keeps or drops them |
| Today's stories | left as they are; the rules start with the next plan |

- A blocker with no planned feature shows on its own line above the three.
- A fourth feature is refused; the refusal names the three and asks which one goes out.
- The next plan starts when the three are done or the owner swaps one.

What `story status` shows first:

| # | Feature | Done | Added | Taken out |
|---|---|---|---|---|
| 1 | Reviews run once | 2 of 4 | 1 | 0 |
| 2 | The plan is three features | 0 of 3 | 0 | 0 |
| 3 | New dashboard | 5 of 9 | 0 | 1 |

## Use cases
- A planned feature has four parts and a new one is filed. → Spec value 1
- The owner asks for a fourth feature. → Spec value 2
- A blocker turns up mid-plan. → Spec value 3
- A story is taken out. → Spec value 4
- A reviewer files a low. → Spec value 5

## User journeys
First and daily:
- the owner picks three features; status shows each with its count. → test: plan-features
Failure and recovery:
- a fourth feature is refused and names the three. → test: plan-features
Another person or machine:
- another clone's stories show in the count as synced today. → test: plan-features
Leaving and off:
- with no open batch, status and the planner are as today. → test: plan-features

## Spec values
1. A plan line counts every story under its feature, done over all.
2. A plan holds at most 3 features.
3. A join carries its date and why, and is marked in the view.
4. A story that leaves the plan stays listed with its date and why.
5. A find filed during a plan is an Inbox item, not a plan line.

## Touches
scripts/story/cli-cards.js, scripts/story/planner.js, scripts/story/plan-computed.js, scripts/story/inbox.js, skills/orchestrate/plan.md, test/

## Alternatives and non-goals
| Dropped | Why |
|---|---|
| A new plan store beside the batch | the batch already is the session's plan |
| A track as the plan line | a track is an area and never finishes |
| Regrouping the 189 open stories | owner: leave them |
| The dashboard view | the plan panel story draws it from the same data |
| A config knob for "3" | decided after one plan has run |

## Design probe
Uncovered: a find that belongs to a feature but breaks nothing waits in the Inbox.
General form: a promise is a list that changes only in the open.
Wins: the owner can say what was promised and what moved.
Cost: the owner picks three features before a plan starts.
Changeability: the limit is one value in one place.

## Rollout
Next trickster version; the batch keeps its fields, plus feature ids and a change list; an old batch reads as today.

## Contract
`story batch set` takes feature ids; `story batch add` and `story batch remove` take `--why`.

## Test plan
Journey plan-features (`test/journeys/plan-features.test.js`): three features with counts; a fourth refused; an added blocker marked; a removed story listed; an Inbox find not counted.

## Status
Draft from the owner's answers (19-12). Next: critic, then the owner's "build it".
