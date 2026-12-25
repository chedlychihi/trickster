<!-- template: spec v4 -->
# One story pipeline: the orchestrator keeps stories, plan and next in order (#1116)
Replaced in part by `docs/specs/story-three-things.md` (#1192): no main stories, parts, triage or sweep.

Goal: the owner talks about work; stories, plan and next stay clean by themselves, in every project.

**Build items:** 1 main stories by themselves · 2 plan of 3 to 5 · 3 one next list · 4 intake · 5 upkeep

## Root cause
| Cause | Where |
|---|---|
| a main story is added and retired by hand, with a limit that refuses | `scripts/story/mains.js` |
| the plan holds 3 at most, refusing | `scripts/story/batch.js` `MAX_FEATURES` |
| next is worked out in several places (batch, planner path, typed goal steps) | `planner.js`, `dashboard/new/state.js`, `goal-steps.js` |
| filing matches nothing and needs no description | `scripts/story/inbox.js` |
| nothing closes finished main stories; cleanup only on a sweep | `scripts/story/sweep.js`, `drift.js` |

## Use cases
- The owner states an idea; it lands on the right story or a new one, described → Spec value 1
- The owner opens the board and sees one order of work → Spec value 2
- A feature's last part merges; the feature closes without anyone asking → Spec value 3

## User journeys
First and daily:
- an idea with the same goal as an open story becomes its part; one line says so. → test: story-pipeline
- a story given its first part is a main story, with no command and no limit. → test: story-pipeline
- `trickster story next-list` names blockers, the plan's stories in order, then the planner's path. → test: story-pipeline
Failure and recovery:
- a wrong attach is undone with `story set <id> --parent none`, a wrong close with `story reopen <id>`; the record keeps both. → test: story-pipeline
- a story with its own branch gets a part; it still takes its card and its merge. → test: story-pipeline
Another person or machine:
- a project with today's main stories and an open plan keeps both after the update, and the first upkeep only lists what it would close. → test: story-pipeline
Leaving and off:
- an unattended run changes no plan; its proposal waits. → test: story-pipeline

## Behaviour
| Rule | What |
|---|---|
| R1 | A story with part stories (only after the owner's `--split`, #1164) is a main story: the first part makes it one; no limit refuses it; `stories.caps.mains` is dropped |
| R2 | A story with its own branch, PR or agreed spec keeps taking its card and merge as its own first part (part steps stay inside it, #1164); it closes only when that and every part is done. One level of parts: a match that is a part attaches to its parent |
| R3 | A main whose parts are all done or dropped closes by itself; an Inbox part keeps it open. With open Done-when lines the orchestrator checks each against what was built, closes if all hold, and asks only about one that does not. A picked feature is treated the same |
| R4 | The plan holds top-level stories, main or single. `work.profiles.<name>.planSize` is 3 to 5 (default 3); unfinished stories count, blockers and hotfixes stay beside; over the size warns and is taken |
| R5 | One function gives the next list: blockers, then the plan's stories in order with their open parts, then the planner's path. `trickster story next-list` prints it; the board and the Plan panel read the same function, built with #1115 (the screen story). A typed goal step naming no story is never in it |
| R6 | `trickster story idea` (command line only) needs `--why "<what and why>"`; it prints at most 3 open stories with close words, then files. The dashboard, round cap, sweep and learn filers are unchanged |
| R7 | For a same-goal match the orchestrator attaches (`story set <id> --parent <n>`, any open story) and says so in one line; attaching inside a planned story is not a plan change |
| R8 | The merge's story repair and `story watch` close finished mains; `drift` lists stories with no description, and the orchestrator writes them. Duplicates are matched at filing, not later |
| R9 | The owner is asked only for a plan change (add, remove, order) and before a story is dropped |
| R10 | A track is an area label: it groups and counts, and never changes the plan's order |
| R11 | The first run after the update lists the mains it would close and waits for one yes; later runs close by themselves |

## Spec values
1. No story is filed twice or without saying what and why.
2. One order of work on every screen and command.
3. Nothing finished stays open.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | main stories and plan size | 2 |
| B | one next list | 1 |
| C | intake and upkeep | 2 |

## Who can do what
| Who | What |
|---|---|
| Owner | plan changes, drops, the first-run yes |
| Orchestrator | file, attach, undo, close by the rules |
| Agents | propose only; a subagent closes and merges nothing |

## Settings
`work.profiles.<name>.planSize`, per clone, no PR.

## Reuse
`batch.js` promote and feature flag, `drift.js`, the watcher tick after `trickster merge`, `planner.rankPath`, `reopen.js`.

## Touches
| What | Files |
|---|---|
| Main stories | `mains.js`, `stories.js`, `links.js`, `spec-parts.js`, `cards.js`, `sync.js`, `check-invariants.js`, `watcher.js` |
| Plan and next | `batch.js`, `planner.js`, `goal-steps.js` |
| Intake and upkeep | `cli-inbox.js`, `inbox.js`, `drift.js` |
| Settings | work profiles, `scripts/lib/config.js`, `scripts/lib/migrations.js` |
| Words | `skills/orchestrate/SKILL.md`, `list.md`, `plan.md`, `skills/session-end/SKILL.md` |
| Tests | `test/journeys/story-pipeline.test.js` and its lane |
| Old tests | `story-management-mains`, `story-management-rules`, `story-migration-parts`, `story-caps`, `journeys/plan-features` |
| In flight | #1115 (To do order, ships first), plan panel parts #1097 to #1099 (wait) |

## Alternatives and non-goals
Not chosen by the owner: tracks removed; asking on every new story.
Not in this spec: the fuller story page and pictures (next spec); a cleanup pass for existing projects (after that).

## Design probe
Test: an idea matching by words but not by goal, a main with an open Done-when line, an old plan of 3, two clones.
Uncovered: whether two goals are the same is the orchestrator's judgment, not a script's.
General form: any project's story list.
Wins: the list stays clean without the owner.
Cost: a wrong attach must be undone.
Changeability: the plan size is a setting.

## Rollout
Parts A, B, C, one PR each. Part A has the migration step that drops `stories.caps.mains` and migrates this repo's config in the same PR; an older pinned version reads the migrated config, since the key is optional.

## Contract
`story idea` without `--why` exits 1 and names it. `story next-list` prints one line per story: place, number, title. Upkeep prints one line per action. After the update, `trickster story upkeep` lists the mains it would close and `trickster story upkeep --yes` (main conversation only) closes them; from then on they close by themselves. `story set <id> --parent <n>` where #n is a part sets #n's parent.

## Test plan
Journey story-pipeline (`test/journeys/story-pipeline.test.js`): a temp project: parts make a main; a branch story keeps its card; last part closes it; an open line holds it; a plan of 6 warns and is taken; the next list equal in `/api/state` and `story next-list`; an idea without `--why` refused; the first run lists and closes nothing.

## Critique
- 1 taken: R2
- 2 taken: R3; owner: the orchestrator checks the lines
- 3 taken: R7, R2; owner: attaching in a planned story is not a plan change
- 4 taken: R6
- 5 taken: R5; the screens that read the list move to #1115, so this spec changes no screen
- 6 taken: R8, Reuse
- 7 taken: R4, R11; owner: list, then ask
- 8 taken: Parts, Reuse, Who can do what, Settings, Touches, Rollout
Owner: agreed 20-12, values 2389339c, main 8814d23a0

## Status
Agreed in Q&A, 20-12, critic done. Next: owner's build yes, then tests. Related: #693, #976, #1086, #967, #1115.
Part A: tests first in commit `Tests first: main stories by themselves and plan size (failing)`, `test/journeys/story-pipeline.test.js`.
Part B: tests first in commit `Tests first: one next list (failing)`, `test/journeys/story-next-list.test.js`.
Part C: tests first in commit `Tests first: intake and upkeep (failing)`, `test/journeys/story-intake.test.js`.
