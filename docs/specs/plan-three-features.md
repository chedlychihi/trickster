<!-- template: spec v4 -->
# The plan is three features that finish (#1093)

Goal: the owner sees what was promised, what is done of it and what changed, and no feature scatters into loose steps.

## Root cause
| Problem | Today | Seen |
|---|---|---|
| Order is recomputed | the plan is computed from tracks and priorities | the sequence changes without a word |
| A line is a story | an idea becomes many steps on their own | the feature is lost from view |
| Every find is a story | lows, ideas, problems | 410 filed in 14 days, 189 open |
| Nothing records a push-back | a story just moves down | old promises end silently |

## Behaviour
| Part | Rule |
|---|---|
| Plan | the open batch; at most 3 features, in an order only the owner changes |
| Feature | any top-level story the owner picks; it becomes a main story, outside the main-story cap |
| In the plan | a story whose own id or main story is listed; one shared helper for the start check, `batch done`, the drift check and the planner |
| Done | every counted part is merged or resolved done; wont-do, duplicate and moved leave the total and show as taken out; a feature's own PR counts as one part |
| Parts inside | a part spec under a feature adds flat parts under it; no nesting |
| Finish | planner order: ship blocker, in progress, feature position, then as today |
| Joins | every new child of a planned feature is recorded with date and why, from any command; no why: refused (spec parts: the spec is the why) |
| Blocker | tag `ship-blocker` or kind `hotfix`; part B: in Away its fix is built and reviewed; only the merge waits under Needs you |
| Who changes | main conversation only; `set`, `add`, `remove`, `order`, `done` refused from an agent; the owner's yes is the plan command they run or allow (owner 20-12) |
| Open plan | `batch set` is refused; changes go through `add`, `remove --why`, `order`; `batch done` keeps the closed plan and its changes |
| New finds | go to the Inbox, not counted; the weekly review keeps or drops them |
| Today's stories | left as they are |

- A blocker with no planned feature shows on its own line above the three.
- A fourth feature is refused; the refusal names the three and asks which one goes out.
- Threat model: a sloppy agent that adds to or rewrites the plan.

`story status` shows this table in place of the typed goal steps:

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
- a part merged from another clone counts through its merged fact. → test: plan-features
Leaving and off:
- with no open batch, status and the planner are as today. → test: plan-features

## Spec values
1. A plan line counts every story under its feature, done over all.
2. A plan holds at most 3 unfinished features (a Done one frees its slot, #1105).
3. A join carries its date and why, and is marked in the view.
4. A story that leaves the plan stays listed with its date and why.
5. A find filed during a plan is an Inbox item, not a plan line.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The plan holds features | 3 |
| B | The plan is shown | 3 |

## Touches
scripts/story/ (cards.js, cli-cards.js, planner.js, plan-computed.js, inbox.js, mains.js, links.js, status.js, status-print.js, cli-status.js, orchestrate.js, drift.js), skills/orchestrate/ (plan.md, list.md, batch.md), skills/checkup, skills/session-end, scripts/lib/migrations.js, test/

## Owner answers (20-12, part B)
- No screen change in this part: the dashboard view is #1015.
- The owner's yes is the plan command the owner runs or allows; no new record of a question-box answer.
- In Away only the merge of a blocker's fix waits for the owner; the fix is built and reviewed.

## Alternatives and non-goals
| Dropped | Why |
|---|---|
| A new plan store beside the batch | the batch already is the session's plan |
| A track as the plan line | a track is an area and never finishes |
| Regrouping the 189 open stories | owner: leave them |
| The dashboard view | the plan panel story (#1015) draws it from the same data |
| A plan shared between clones | the plan stays per clone |
| A config knob for "3" | decided after one plan has run |

## Design probe
Uncovered: a find that belongs to a feature but breaks nothing waits in the Inbox. Not included.
General form: a promise is a list that changes only in the open.
Wins: the owner can say what was promised and what moved.
Cost: the owner picks three features before a plan starts.
Changeability: the limit is one value in one place.

## Rollout
Next trickster version. The batch gains feature ids, order and a change list; an old batch reads as today. A state migration step with its test. An older pinned copy's `batch set` drops the new fields.

## Contract
`story batch set` takes up to 3 feature ids; `add` and `remove` take `--why`; new `remove` and `order <ids>`.

## Test plan
Journey plan-features (`test/journeys/plan-features.test.js`):
- three features with counts; a fourth refused;
- a part of a planned feature can start; a story outside is refused;
- a feature finishes when its parts are done; dropped parts leave the total;
- `batch set` over an open plan refused; an agent refused;
- planner offers the first feature's parts first; an old batch reads as today;
- an added blocker marked; a removed story listed; an Inbox find not counted.

Old tests to re-read: batch-add-outside, batch-start-edges, scope-lock, plan-computed, planner, drift-lines, phase4-orchestration, status journeys.

## Critique
- 1 taken: one helper for plan membership
- 2 taken: a feature is any top-level story
- 3 taken: an open plan refuses set; changes are listed
- 4 taken: main conversation only; blocker defined
- 5 taken: every join recorded; dropped parts leave the total
- 6 taken: Touches, Contract and Test plan completed
- 7 taken: plan stays per clone; migration step
- 8 taken: numbers corrected; probe has a fate
Owner: agreed 19-12, values a5f13c8e, main ae68aec9a

## Status
Draft from the owner's answers (19-12). Critic taken, owner answers in. Next: "build it".
tests first: c00c07e9 (part A)
tests first: 122f9ff8 (part B)
Part A built (scripts/story/batch.js). Planner order by feature position and the status table are part B.
