<!-- template: spec v4 -->
# A main story ships as one branch and one PR; a split into part PRs is only suggested (#1164)

Goal: a feature with parts is built on one branch and merged in one PR; parts are steps inside it. Separate part PRs only when the owner says yes to a suggested split.

Targets: none (no screen change).

Owner decisions 21-12 (final): one branch and one PR by default, parts are steps and commits (tests-first commit first, one card review and one security review at the end of the branch); a split is only suggested, over a size line, the owner says yes or no; split parts stay stories as today; size line, unattended and 10-row answers are Spec values 6 to 8.

## Root cause
| Cause | Where |
|---|---|
| `spec-ready --agreed` files one child story per `## Parts` row after A, the parent made main: each part pays its own branch, PR, two reviews, merge, and a re-review when main moves (tracks tidy A, B, C took three PRs) | `scripts/story/spec-parts.js` `create`, called at `spec-agree.js:78` |
| every part is a story: plan and track counts, `inFlightPerMain`, plan size and the board grow with each part | `mains.js` `heldBy`, `status.js` `rowOf`, `next-list.js` |
| a split is never a question; `partItems` only stops a part that is too big | `ready-check.js:35-37` |
| the texts teach one branch and PR per part | `skills/orchestrate/plan.md:36-38`, `batch.md:16`, `story-pipeline.md` R1-R2, `parts-as-stories.md` |
| `samePr` says "put the rest in a child story"; a reopened main with a merged PR cannot take a new branch | `links.js:13-19`; `reopen.js:17` sets `level: "main"` |
| a reopened parent reads Done from all-done children while its own branch is open | `spec-parts.js:16-18` |
| a night run holds a story as too big by its total items | `cli-cards.js:65-75`, `route.js:141`, `needs-you.js:25`, `orchestrate.js:179`, `skills/orchestrate/notice.md:9` |

## Use cases
- 3 parts, 6 build items: one story, one branch, one PR; parts are steps and commits → Spec value 1
- 12 items: the spec step suggests a split; the owner says no, still one PR → Spec value 2
- Same spec, the owner says yes: parts B and C become stories as today → Spec value 3
- An open story already has sub-stories → Spec value 4
- A merged story is reopened for more work → Spec value 5
- A night run meets a story with part steps → Spec value 6
- Unattended run over the size line → Spec value 7
- A spec with more than 10 rows → Spec value 8

## User journeys
First and daily:
- A spec with Parts A, B, C (6 items) agreed: #7 gets 3 steps; no sub-story; not main. → test: one-pr-per-story
- One tests-first commit, one commit per part, each step ticked; one PR, one card review, one security review. → test: one-pr-per-story
- `status` shows #7 as one row `parts 1/3 done`. → test: one-pr-per-story
- 9 items: `story spec-ready 7` prints `suggest: split ...`; the yes is `--split`. → test: one-pr-per-story
Failure and recovery:
- `--split` over steps, with `--still-right` or with `--unattended`: refused, nothing written. → test: one-pr-per-story
- More than 10 open steps with the new rows: refused, names the open-step total. → test: one-pr-per-story
- No Done-when line on the story: refused, says to set one. → test: one-pr-per-story
Another person or machine:
- Story with part children: old path only, never steps. → test: one-pr-per-story
- Two agreeing runs at once make each step once. → test: one-pr-per-story
Leaving and off:
- Reopened merged story: takes a new branch or PR, stays plain. → test: one-pr-per-story

## Behaviour
| Rule | What |
|---|---|
| R1 | The agreeing run (`--agreed`, `--unattended`) on 2+ Parts rows adds one `task` step per row (A included) with text `Part <letter>: <concern>`, `--serves 1` (the story's first Done-when line; none: refused, "set a Done-when line first", nothing written). A step has no details field: a rerun matches by the text prefix `Part <letter>:`. One `story.change`, all-or-nothing |
| R2 | Cap: open steps of the story plus new rows must be 10 or fewer (`MAX_OPEN`, `steps.js:59`, `check-invariants.js:52`); else refused, nothing written, the line names the open-step total and suggests splitting into main stories. The cap stays |
| R3 | `--split` (owner's yes) runs `spec-parts.create` as today. It is the only record of the choice: the spec has no yes/no line. Refused, nothing written, on a story with part steps, with `--still-right`, and with `--unattended` |
| R4 | Size line: `story spec-ready <id>` and the agreeing runs print `suggest: split into part PRs (<n> build items, over 8)` over `SPLIT_ITEMS = 8` in total, or for a spec line `Split: suggested, <why>` (parts a user sees apart; set by the drafter). Never refuses. The Q&A asks it with the recommended first (no split). Unattended: no split, the suggestion goes in the return report |
| R5 | A story with part steps is one story: stage, plan, track and next-list counts, caps and plan size count it once; its row reads `parts n/m done` from the part steps (`Part <letter>:`); `stepCount` still counts all steps. A night run's "too big" counts the items of one part, never the total |
| R6 | Who ticks: the builder, with `story step done` after each part commit. The merge ticks the part steps left open (a merge's open steps get a question, never a refusal, `rules.js:17`: part steps are closed done by the merge repair). Gates apply once: tests-first commit for every row first, one commit per part, one card review and one security review on the whole branch |
| R7 | `samePr` keeps one story, one PR; its text says "a step of the same story, or a split with the owner's yes (`--split`)". A story with `reopenedPr == link.pr` may take a new `branch`, or a `pr` that differs and is observed OPEN; any other number is refused |
| R8 | `reopen.js` no longer sets `level: "main"`; the story keeps its Done-when lines, and with none the normal gate asks (`story set --done-when`, `management.js:21`). `stageWithParts`: a reopened parent returns its own stage |
| R9 | Migration: a story that already has part children keeps `create` only and never gets steps; open sub-stories stay as they are, no config or state change. A Parts table edited after steps exist: a new row gets a step (R2), a removed row is listed, its step left. A sub-story with a Parts table gets steps; `--split` on it is refused |
| R10 | Texts (net-zero size): `rules/feature-spec.md` (15.7 KB) and `skills/feature-build/SKILL.md` (7.1 KB) must not grow over 400 bytes (doc-growth), else a baseline raise with a reason in the PR; `plan.md` has 490 bytes of room; also `batch.md`, `story-pipeline.md` R1-R2, `parts-as-stories.md` Behaviour 1 |

## Spec values
1. A feature with parts is one story, one branch, one PR; its parts are steps and commits, reviewed once at the end.
2. A split into part PRs is only suggested; the owner says yes or no.
3. A split part stays a story, as today.
4. Open stories with sub-stories are not changed.
5. A reopened merged story takes a new branch and PR; a parent is Done only when its own work is.
6. A night run counts one part's items, or exempts a story with part steps; the total never holds it.
7. Unattended and night runs take no split; the suggestion is only logged for the owner.
8. More than 10 Parts rows (open steps over the cap): refused, shows the open-step total, suggests splitting into mains; the cap stays.
9. The size line is more than 8 build items in total, or a `Split: suggested, <why>` line for parts a user sees apart; suggestion only.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | steps by default, cap, `--split`, merge ticks, `stageWithParts` | 4 |
| B | size line, night size, row and readers | 2 |
| C | `links.js`, `reopen.js`, texts | 2 |

Build items: A1 `spec-parts.js` `steps` (R1-R2, prefix match) · A2 `spec-agree.js` `--split` and refusals (R3, R9) · A3 `stageWithParts` (R8) · A4 merge repair ticks part steps (R6) · B1 `ready-check.js` suggestion plus night size at `route.js`, `cli-cards.js`, `needs-you.js`, `orchestrate.js`, `notice.md` (R4-R5) · B2 `status.js` `rowOf` and the readers (R5) · C1 `links.js`, `reopen.js` (R7-R8) · C2 texts (R10) and `docs/changes/1164-one-pr-per-story.md`. Total 8: one PR.

## Reuse
`partsOf`, `partItems`, `makeStep`, `changeStep`, `MAX_OPEN`, `stepCount`, `rowOf`, `shipLine` and `ownCard` for old parents, `undoStory`.

## Touches
| What | Files |
|---|---|
| Steps, split | `scripts/story/spec-parts.js`, `spec-agree.js`, `spec-ready.js`, `ready-check.js` |
| Night size | `scripts/story/cli-cards.js`, `route.js`, `needs-you.js`, `scripts/story/orchestrate.js`, `skills/orchestrate/notice.md` |
| Readers | `scripts/story/status.js:57`, `plan-computed.js:22`, `next-list.js:39`, `scripts/ship/ship.js:196`, retro, dashboard rows |
| Links, reopen | `scripts/story/links.js`, `reopen.js`, merge repair |
| Texts | `skills/orchestrate/plan.md`, `batch.md`, `skills/feature-build/SKILL.md`, `rules/feature-spec.md`, `docs/specs/story-pipeline.md`, `parts-as-stories.md` |
| Tests | `test/journeys/one-pr-per-story.test.js` (new) and its lane in `trickster.config.json` |
| Old tests | `test/journeys/one-pr.test.js` (lines 15, 113 match the `samePr` text), `parts-as-stories.test.js`, `drift-lines.test.js`, `plan-panel-now.test.js`, `story-pipeline.test.js`, `story-check.test.js`, `new-finish.test.js`, `merge-ends-repair.test.js`, `test/story/story-reopen.test.js`, `spec-ready-agreed.test.js`, `test/phase5b-ship.test.js` |
| Docs | `docs/changes/1164-one-pr-per-story.md` (new) |

## Alternatives and non-goals
- Not chosen: split by default with a command to merge parts back.
- Not in scope: converting sub-stories to steps; a size line per profile; changing `partItems`; screens.

## Threat model
- `links.js` one-story-one-PR rule: R7 loosens it only for a reopened story whose old PR is merged and only to a new branch or an open PR; risky route, security review.
- Tests-first and merge gates are not weakened; no config key changes.

## Design probe
Screens: none.
Test: the journeys above.
Uncovered: a small part a user sees apart (the drafter's `Split:` line).
General form: any project's Parts table.
Wins: one PR, one review, smaller plan and tracks.
Cost: one big review; size line and yes guard it.
Changeability: `SPLIT_ITEMS` is one constant; `--split` keeps the old path whole.

## Rollout
One PR (8 items). No config or state change, so no migration step. Old stories keep working (R9).

## Contract
`story spec-ready <id> --agreed|--unattended` adds steps; `--split` makes part stories; the no-flag output gains `suggest:`; `story reopen` stops setting main; no new config key.

## Test plan
Journey `one-pr-per-story` (`test/journeys/one-pr-per-story.test.js`); each fails today:
- 3 rows: 3 task steps `--serves 1`, no child, not main; rerun, and two runs at once, make each once.
- No Done-when line: refused. Open steps plus rows over 10: refused with the total, all-or-nothing.
- Over 8 items: `suggest:`; `--split` makes children; `--split` with steps, `--still-right`, `--unattended`: refused.
- Parts table edited after steps: new row a step, removed row listed. A sub-story with a table gets steps.
- Story with part children: no steps; missing row gets a child.
- Row `parts 1/3 done`; plan, track and next-list counts treat it as one story; night size counts one part.
- Gate texts and facts name one PR (`scripts/hooks/review-gate.js`, `guided-collab.js`); merge ticks open part steps.
- Reopened story from a `level: main` fixture reads its own stage; new branch and an open PR accepted, a closed or equal PR refused.
Old tests updated as listed in Touches.

## Critique
Critic findings 21-12, all 8 taken:
- 1 taken: night size (`route.tooBig`, `needs-you`, `orchestrate`, `notice.md`) added to Touches, Spec value 6, R5, a test.
- 2 taken: R1 matches steps by text prefix, `task` with `--serves 1`, none refused; R2 counts open steps plus rows, all-or-nothing, names the total.
- 3 taken: R9 children keep `create` only; `--split` refused over steps; tested.
- 4 taken: R6 names who ticks and the merge; readers in Touches; R5 reconciles `stepCount` with `parts n/m done`; count test.
- 5 taken: R7 restricts `samePr`; R8 Done-when and own stage, `level: main` fixture test.
- 6 taken: old tests list extended (`one-pr.test.js` and the other readers).
- 7 taken: Spec values 7 to 9; `--split` is the only record; recommended options shown (R4).
- 8 taken: Test plan adds `--split` with `--unattended` and `--still-right`, a sub-story table, an edited table, two runs at once, the hook files, doc-size limits (R10).
Owner: agreed 21-12, values af2aeaff, main 391a2ab0d

## Status
Revised 21-12 with the owner's answers and the critic's findings. No open owner questions. Tests first: the commit "Tests first: one branch and one PR per main story (#1164) (failing)". Next: build. Related: story-pipeline R1-R2, `parts-as-stories.md`.
