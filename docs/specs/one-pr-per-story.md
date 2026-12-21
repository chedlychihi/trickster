<!-- template: spec v4 -->
# A main story ships as one branch and one PR; a split into part PRs is only suggested (#1164)

Goal: a feature with parts is built on one branch and merged in one PR; parts are steps inside it. Separate part PRs only when the owner says yes to a suggested split.

Targets: none (no screen change).

Owner decision 21-12 (final):
- A main story ships as ONE branch and ONE PR by default; its parts are steps and commits inside it (tests-first commit first; one card review and one security review at the end of the whole branch).
- The spec step SUGGESTS a split into part PRs only over a size line (more than 8 build items in total, or parts a user sees apart); the owner says yes or no.
- Parts that are split stay stories as today.

## Root cause
| Cause | Where |
|---|---|
| `spec-ready --agreed` files one child story per `## Parts` row after A, the parent made main: each part pays its own branch, PR, two reviews, merge and a re-review when main moves (tracks tidy A, B, C took three PRs) | `scripts/story/spec-parts.js` `create`, called by `spec-agree.js:78` |
| every part is a story, so plan and track counts, the cap `inFlightPerMain`, the plan size and the board grow with each part | `mains.js` `heldBy`, `status.js` `rowOf`, `next-list.js` |
| a split is the default, never a question; `partItems` only stops a part that is too big | `ready-check.js:35-37` |
| the rule texts teach one branch and PR per part | `skills/orchestrate/plan.md:36-38`, `batch.md:16`, `docs/specs/story-pipeline.md` R1-R2, `parts-as-stories.md` Behaviour 1 |
| `samePr` answers "put the rest in a child story" | `scripts/story/links.js:19` |
| a reopened main with a merged PR cannot take a new branch: `samePr` sees a changed `branch` against the merged `link.pr` | `links.js:13-19`; `reopen.js:17` sets `level: "main"` |
| a parent reads Done from its children although its own work is open: for a reopened parent `stageWithParts` returns the children's `groupStage`, so all-done children show it Done while its new branch is unmerged | `spec-parts.js:16-18` |

## Use cases
- A feature spec has 3 parts and 6 build items in total: one story, one branch, one PR; the parts are steps and commits → Spec value 1
- A spec has 12 build items in total: the spec step suggests a split; the owner says no, still one PR → Spec value 2
- Same spec, the owner says yes: parts B and C become stories as today → Spec value 3
- An open story already has sub-stories from before this change → Spec value 4
- A story merged in one PR is reopened for more work → Spec value 5
- The owner reads plan, tracks and board: a feature is one row with `parts n/m done` → Spec value 1

## User journeys
First and daily:
- A spec with Parts A, B, C (6 items) agreed: story #7 gets 3 steps `Part A: ...`; no sub-story; #7 not main. → test: one-pr-per-story
- One tests-first commit, one commit per part, steps ticked; one PR; one card review and one security review on the branch. → test: one-pr-per-story
- `status` and the Plan panel show #7 as one row `parts 1/3 done`; counts count one story. → test: one-pr-per-story
- 9 items: `story spec-ready 7` prints `suggest: split into part PRs (9 build items, over 8)`; the yes is `--split` on the agreeing run. → test: one-pr-per-story
Failure and recovery:
- Over the line and no answer: the agreeing run still makes steps (no split); a suggestion never refuses. → test: one-pr-per-story
- `--split` on a story that already has part steps: refused, nothing written, the line says how to continue. → test: one-pr-per-story
- A spec with more than 10 rows (the steps cap `MAX_OPEN`): refused with the split suggestion; nothing written. → test: one-pr-per-story
- A rerun makes no step twice (match by the `Part: <spec> <letter>` marker). → test: one-pr-per-story
Another person or machine:
- An open story with sub-stories made before this change is unchanged; a rerun makes no step, and a child only for a row that has none (it keeps its split). → test: one-pr-per-story
- A parent whose children are all done but whose own branch is open (reopened) reads open, not Done. → test: one-pr-per-story
Leaving and off:
- A merged story is reopened (`story reopen`): not made main; it takes a new branch and a new PR; the old merged PR does not refuse it. → test: one-pr-per-story
- A one-part spec or no table: nothing made, as today. → test: one-pr-per-story

## Behaviour
| Rule | What |
|---|---|
| R1 | The agreeing run (`--agreed` or `--unattended`) on a spec with 2+ `## Parts` rows adds one typed step per row (A included) to the story: text `Part <letter>: <concern>`, marker line `Part: <spec path> <letter>` in its detail; a rerun matches by letter. The story stays one story: no child, not main. This replaces `spec-parts.create` as the default |
| R2 | A split is made only with `--split` (the owner's yes): `spec-parts.create` then runs as today (children for rows after A, the parent main). `--split` is refused, nothing written, on a story that has part steps, and with `--still-right` |
| R3 | The size line: `story spec-ready <id>` (no flag) and the flagged runs print `suggest: split into part PRs (<n> build items, over 8)` when the Parts total is over 8 (constant `SPLIT_ITEMS = 8`, owner question 1), or when the spec carries a line `Split: suggested, <why>` for parts a user sees apart. A suggestion never refuses; with no `--split` the answer is no. The Q&A round asks it (question tool, the recommended option first) and the spec records `Split: yes <dd-mm>` or `Split: no <dd-mm>`. Unattended takes no split (owner question 2) |
| R4 | Steps give progress: the row of a story with part steps reads `parts n/m done` (the slot of `parts n/m merged` of a main); stage, plan and track counts, the in-flight caps and the plan size count the story once. `partItems` still stops a part with too many items (a part is one concern, now one commit) |
| R5 | Gates apply once to the branch: the tests-first commit holds the failing tests of every row, then one commit per part (`Part B: <concern>`); the card review and the security review run once on the whole branch before the PR; the merge gate and CI are those of one PR. No part-level review, PR or merge |
| R6 | `links.js`: `samePr` keeps one story, one PR; its text names the way out: "a step of the same story, or a split with the owner's yes (`--split`)". A story whose `reopenedPr` equals `link.pr` (merged, reopened) may take a new `pr` or `branch`: `samePr` returns null for it (the old PR is merged; `stageOf` already clears `reopenedPr` on a new PR) |
| R7 | `reopen.js` no longer sets `level: "main"`; a story becomes main only when a split makes children (`spec-parts.create` adds the `main-added` event, as today) |
| R8 | `stageWithParts` reads a parent Done from its children only when the parent's own work is finished: a reopened parent, or one with an unmerged own branch or PR, returns its own stage. Fixes the done-child-keeps-parent-Done case (`spec-parts.js:16-18`) |
| R9 | Migration: open stories with sub-stories stay as they are, no conversion, no config or state change: `stageWithParts`, `ownCard`, `shipLine`, `groupStage` and the main rules keep serving them. A rerun on such a parent that lacks a row's child makes that child |
| R10 | Texts: `skills/orchestrate/plan.md` (a story grown by merging: one branch and PR, parts as commits, split suggested) and `batch.md` (a main story comes from a split), `skills/feature-build/SKILL.md` (Parts are steps in one branch; tests-first commit first; one review at the end; the split question), `rules/feature-spec.md` (Workflow step 7 and the Parts text), `docs/specs/story-pipeline.md` R1-R2 (a main exists after a split; a story keeps its own card), `docs/specs/parts-as-stories.md` (Behaviour 1: default changed by #1164) |

## Spec values
1. A feature with parts is one story, one branch, one PR; its parts are steps and commits, reviewed once at the end.
2. A split into part PRs is suggested only over a size line or for parts a user sees apart; the owner says yes or no.
3. A split part stays a story, as today.
4. Open stories with sub-stories are not changed.
5. A reopened merged story takes a new branch and PR; a parent is Done only when its own work is.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | steps by default, `--split`, `stageWithParts` fix | 4 |
| B | size line suggestion, row progress | 2 |
| C | `links.js`, `reopen.js`, rule and doc text | 2 |

Build items: A1 `spec-parts.js` `steps` (default, by marker) beside `create` · A2 `spec-agree.js` parses `--split`, picks one path, refuses `--split` over steps and over 10 rows · A3 `stageWithParts` own-work guard (R8) · A4 `spec-ready.js` usage and print · B1 `ready-check.js` `SPLIT_ITEMS` suggestion line · B2 `status.js` `rowOf` `parts n/m done` from steps · C1 `links.js` `samePr` (R6) and `reopen.js` (R7) · C2 the texts of R10 and `docs/changes/1164-one-pr-per-story.md`.

This spec has 8 build items in total: it ships as one PR, as its own rule says.

## Reuse
`partsOf` and `partItems` (`ready-check.js`), `S.stepStory` and `MAX_OPEN` (`steps.js`), `letterOf` marker of `spec-parts.js`, `rowOf` in `status.js`, `shipLine` and `ownCard` for old parents, `undoStory`.

## Touches
| What | Files |
|---|---|
| Steps and split | `scripts/story/spec-parts.js`, `scripts/story/spec-agree.js`, `scripts/story/spec-ready.js`, `scripts/story/ready-check.js` |
| Rows | `scripts/story/status.js` |
| Links and reopen | `scripts/story/links.js`, `scripts/story/reopen.js` |
| Texts | `skills/orchestrate/plan.md`, `skills/orchestrate/batch.md`, `skills/feature-build/SKILL.md`, `rules/feature-spec.md`, `docs/specs/story-pipeline.md`, `docs/specs/parts-as-stories.md` |
| Tests | `test/journeys/one-pr-per-story.test.js` (new) and its lane in `trickster.config.json` |
| Old tests | `test/journeys/parts-as-stories.test.js` (default is steps; the split cases get `--split`), `test/story/story-reopen.test.js` (no `level: main`), `test/story/spec-ready-agreed.test.js` |
| Docs | `docs/changes/1164-one-pr-per-story.md` (new) |

## Alternatives and non-goals
- Not chosen: split by default with a command to merge the parts back (the slowdown stays).
- Not in this spec: converting existing sub-stories to steps; a size line per profile; changing `partItems`; screens.

## Threat model
- `links.js` holds the one-story-one-PR rule: R6 loosens it only for a reopened story whose old PR is merged; every other change of `pr` or `branch` is still refused. The risky route applies: security review on this branch.
- The tests-first and merge gates are not weakened: they apply to one branch with a bigger first commit; no config key changes.

## Design probe
Screens: none.
Test: the journeys above.
Uncovered: a small part a user sees apart (judged by the drafter's `Split:` line).
General form: any project's feature spec with a Parts table.
Wins: one PR, one review round, no re-review per part, smaller plan and tracks.
Cost: a big PR is one big review; the size line and the owner's yes guard it.
Changeability: `SPLIT_ITEMS` is one constant; `--split` keeps the old path whole.

## Rollout
One PR (8 items). No config or state format change, so no migration step. Open stories with sub-stories keep working (R9). Texts ship with the code.

## Contract
`trickster story spec-ready <id> --agreed|--unattended` adds steps; `--split` makes part stories; the no-flag output gains the `suggest:` line; `story reopen` stops setting main; no new config key; exit codes unchanged.

## Test plan
Journey `one-pr-per-story` (`test/journeys/one-pr-per-story.test.js`); each case fails today:
- `3 rows, 6 items: 3 steps, no child, story not main`: fails today, children are made.
- `rerun makes no step twice`.
- `over 8 items: suggest line; no --split: steps; --split: children as today; --split over steps refused`.
- `more than 10 rows: refused, suggests the split`.
- `row reads parts 1/3 done; plan and track count one story`: fails today, no step progress.
- `tests-first commit, part commits, one card review and one security review on the branch`: the gate texts and facts name one PR.
- `story with sub-stories from before: unchanged on rerun; a missing row gets a child`.
- `reopened merged story takes a new branch and PR; story not main`: fails today, `samePr` refuses and reopen sets main.
- `reopened parent with all children done and own branch open reads open`: fails today (`spec-parts.js:16-18`).
- `another pr or branch change on a story with an open PR is still refused`.
Old tests updated as listed in Touches; the doc-size audit stays green.

## Critique

## Status
Draft 21-12. Next: critic, the Q&A with the owner questions below, then tests first. Related: story-pipeline R1-R2, `parts-as-stories.md`, tracks tidy (#1161).

## Owner questions
1. Size line: more than 8 build items in total (proposed), another number, or items per part?
2. Unattended or night runs: no split (proposed, no new stories while the owner is away), or take the suggestion?
3. More than 10 rows (the steps cap): refuse and suggest the split (proposed), or raise the cap for part steps?
