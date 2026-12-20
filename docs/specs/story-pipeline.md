<!-- template: spec v4 -->
# One story pipeline: the orchestrator keeps stories, plan and next in order (#1116)

Goal: the owner talks about work; stories, plan and next stay clean by themselves, in every project.

**Build items:** 1 main stories by themselves · 2 plan of 3 to 5 · 3 one next list · 4 intake · 5 upkeep

## Root cause
| Cause | Where |
|---|---|
| a main story is added and retired by hand, with a limit that refuses | `scripts/story/mains.js` |
| the plan holds 3 at most, refusing | `scripts/story/batch.js` `MAX_FEATURES` |
| next is worked out in several places (batch, planner path, typed goal steps) | `planner.js`, `dashboard/new/state.js`, `goal-steps.js` |
| filing matches nothing and needs no description | `scripts/story/inbox.js` |
| cleanup runs only when a sweep is asked for, and never merges | `scripts/story/sweep.js` |

## Use cases
- The owner states an idea; it lands on the right story or a new one, described → Spec value 1
- The owner opens the board and sees one order of work → Spec value 2
- A feature's last part merges; the feature closes without anyone asking → Spec value 3

## User journeys
First and daily:
- an idea with the same goal as an open story becomes its part; one line says so. → test: story-pipeline
- a story given its first part is a main story, with no command and no limit. → test: story-pipeline
- To do, the Plan panel and `trickster next` name the same stories in the same order. → test: story-pipeline
Failure and recovery:
- a wrong attach or close is undone with one command; the record keeps both. → test: story-pipeline
- the last part is done but a Done-when line of the main is open: the main stays and needs the owner. → test: story-pipeline
Another person or machine:
- a project with today's main stories and an open plan keeps both after the update. → test: story-pipeline
Leaving and off:
- an unattended run changes no plan; its proposal waits. → test: story-pipeline

## Behaviour
| Rule | What |
|---|---|
| R1 | A story with parts is a main story: giving a story its first part makes it one. No limit refuses it; `stories.caps.mains` is no longer read |
| R2 | A main story whose parts are all done and whose Done-when lines are met is closed by the script; an open line makes it a needs-you |
| R3 | The plan holds top-level stories, main or single. Its size is `work.profiles.<name>.planSize` (default 3, 3 to 5 suggested): a bigger plan warns and is taken |
| R4 | One next list: the plan's stories in order (a main's parts in its place), then the planner's path. The board, the Plan panel and `trickster next` read it. A typed goal step naming no story is a note, never in the list |
| R5 | `story idea` prints the closest open stories before filing, and refuses an idea with no description (what and why) |
| R6 | The orchestrator attaches an idea with the same goal as a part by itself and says so in one line; a different goal is a new story |
| R7 | After each merge a script closes what the merge finished, closes finished mains and lists likely duplicates and stories with no description; the orchestrator settles the list in that turn |
| R8 | The owner is asked only for a plan change (add, remove, order) and before a story is dropped |
| R9 | A track is an area label: it groups and counts, and never changes the plan's order |

## Spec values
1. No story is filed twice or without saying what and why.
2. One order of work on every screen and command.
3. Nothing finished stays open.

## Touches
| What | Files |
|---|---|
| Main stories | `scripts/story/mains.js`, `stories.js`, `check-invariants.js` |
| Plan and next | `scripts/story/batch.js`, `planner.js`, `scripts/dashboard/new/state.js`, `plan-computed.js` |
| Intake | `scripts/story/inbox.js` |
| Upkeep | new `scripts/story/upkeep.js`, called where `catch-up --merged` runs |
| Settings | `scripts/lib` work profiles (`planSize`), `scripts/lib/migrations.js` |
| Words | `skills/orchestrate/SKILL.md`, `list.md`, `plan.md` |
| Tests | `test/journeys/story-pipeline.test.js` and its lane |

## Alternatives and non-goals
Not chosen by the owner: tracks removed; asking on every new story.
Not in this spec: the fuller story page and pictures (next spec); a cleanup pass for existing projects (after that).

## Design probe
Test: an idea matching by words but not by goal, a main with an open Done-when line, an old plan of 3, two clones.
Uncovered: whether two goals are the same is the orchestrator's judgment, not a script's.
General form: any project's story list.
Wins: the list stays clean without the owner.
Cost: a wrong attach must be undone.
Changeability: the plan size is a setting; the upkeep list is one file.

## Rollout
Parts in order: 1 and 2, then 3, then 4 and 5; one PR each. A migration step drops `stories.caps.mains` and migrates this repo's config in the same PR.

## Contract
`story idea` without a description exits 1 and names what is missing. Upkeep prints one line per action and nothing when there is none.

## Test plan
Journey story-pipeline (`test/journeys/story-pipeline.test.js`): a temp project: parts make a main; last part closes it; an open line holds it; a plan of 6 warns and is taken; the next list equal in `/api/state` and `trickster next`; an idea without description refused; upkeep after a merge fact.

## Critique

## Status
Draft, 20-12. Next: critic, Q&A. Related: #693, #976, #1086, #967, #1115.
