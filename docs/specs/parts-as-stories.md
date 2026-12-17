<!-- template: spec v4 -->
# A spec's parts become child stories (#993)

Goal: a part after the first is a story of its own, filed with its spec, never a flat story with a one-line text.

Targets: none (no screen change).

## Root cause
The `## Parts` table (checked by `ready-check.js`, #987) is prose. A story has one PR and closes Done when it merges, so
the rest of a split spec was filed by hand as flat stories (#987, #989): the relation lives in the title, the text has one
line, no parts, no target pictures. `story set <id> --parent <id>` refuses a child under a Done parent (`rules.js`). The
model for parts exists: a main story with child stories (`links.js`, `mains.js`; the board shows "parts 32/40 merged",
`status.js`, #404). Nothing connects a spec to it, and no command reopens a Done story (`undoStory` has no caller but
list-notes).

## Behaviour
1. `trickster story spec-ready <id> --agreed` on a spec whose `## Parts` table has 2 or more rows creates one child story
   per row after the first, once the `Owner:` line is written. Row A is the story's own PR; rows B, C, ... are children.
2. A child: title `<short parent title>, part B: <concern>`, parent = the story, a detail text with the spec path, the
   part's Touches (its own list when the row has one, else the spec's) and the spec's `Targets:` pictures.
   A marker line `Part: <spec file> B` in the text makes a second run create nothing twice.
3. The parent becomes a main story and stays open. The board and `story list` show "parts n/m merged" until every child
   is Done (`groupStage`); it turns Done after the last one.
4. A child's PR ships with `trickster ship --story <child>`; one story, one PR holds (`samePr`).
5. `trickster ship --story <parent>` ships the parent's own PR (part A). Its merge does not close the parent while a child
   is open (`ruleFor`: "sub-story still open"); the output says `parts 1/3 merged, open: #12, #13` and exits 0.
6. A one-part spec, or no table: unchanged, nothing created.
7. A spec edited after the children exist: a new row gets a child, a removed row is listed in the output and left alone.
   Nothing is deleted.
8. The existing split: `trickster story reopen <id> "<why>"` (new; wraps `undoStory`, which counts `reopened` for the
   retro) opens a Done story again. Main conversation only: a subagent is refused with the #376 text. For #973 and #965:
   reopen each, then `story set 987 --parent 973` and `story set 989 --parent 965` (a home: main conversation only,
   `homeRefusal`), then give each child the spec path and pictures in its text. No agent may do these steps; the
   orchestrator asks the owner, who runs or approves them.

## Use cases
- A 3-row spec is agreed: two children appear, with their text. -> Spec value 1
- `spec-ready --agreed` runs twice: no third child. -> Spec value 2

## User journeys
First and daily:
- an agreed 2-row spec: one child, "parts 0/1 merged" on the parent; the child ships, "parts 1/1". -> test: parts-as-stories
Failure and recovery:
- the story list cannot be written: nothing is half-created (one atomic change). -> test: parts-as-stories
- `reopen` from a subagent: refused, nothing changed. -> test: parts-as-stories
Another person or machine:
- a clone that reads the list after the pull shows the same children; no setup. -> test: parts-as-stories
Leaving and off:
- a one-part spec creates nothing; a story with no spec is unchanged. -> test: parts-as-stories

## Spec values
1. `--agreed` on a spec with 2 or more parts creates one child per part after the first, titled and filled as in
   Behaviour 2, parent set.
2. A second run, or a spec edited with the same rows, creates nothing.
3. The parent stays open while a child is open and shows "parts n/m merged".
4. `story reopen` exists, counts the reopening, and is refused for an agent.

## Touches
scripts/story/spec-agree.js, a new scripts/story/spec-parts.js, scripts/story/ready-check.js (`partsOf` also returns the
concern), scripts/story/cli.js, scripts/story/stories.js, scripts/ship/ (the parent's message), docs/rules/team-playbook.md,
test/

**Reuse:** `partsOf` (ready-check.js), `addStory` and `checkParent` (stories.js, links.js), `groupStage`, `undoStory`,
`homeRefusal` (triage-pass.js), `shortOf`, the parts line of `status.js`, the spec reader of `spec-ready.js`.

The story panel is unchanged (children and "parts n/m merged" as for #404); the child's text holds the picture paths.

## Alternatives and non-goals
A new "part" concept next to child stories: rejected, one exists. Creating children when the spec is drafted: rejected, a
spec that changes in the Q&A leaves orphans; the agreed point is stable. Non-goals: a reopen button on the dashboard;
migrating every older flat follow-up story; several PRs on one story.

## Design probe
Uncovered: a parent with no PR yet; a part changed after its child started (the child keeps its text); a spec of a
story that is itself a child (refused, one level only).
General form: a plan written in a spec becomes the stories that carry it, by one command at the agreed point.
Wins: each part has its own text, pictures, PR and place on the board; a Done parent can no longer hide open parts.
Cost: one new command; a reopened story counts in the retro.
Changeability: the row-to-child mapping lives in one file.

## Rollout
Next trickster version. No format change: `parent`, `level` and `details` exist. #987 and #989 are moved by hand (Behaviour 8).

## Contract
CLI: `trickster story reopen <id> "<why>"`. `spec-ready --agreed` prints `parts: created #12, #13` or `parts: none new`.

## Test plan
Journey parts-as-stories (`test/journeys/parts-as-stories.test.js`): a 3-row spec, `--agreed`, two children with title,
text, marker and parent; a second run; a 1-row spec; a failing write; "parts n/m merged" and the parent's Done after the
last child; `reopen` from a subagent refused.
Rule tests (`test/story/story-reopen.test.js`): reopen counts, refuses a not-Done story and an agent; `partsOf` concern.

## Parts
| Part | One concern | Build items |
|------|-------------|-------------|
| A | `story reopen` and `partsOf` concern | 2 |
| B | children made by `spec-ready --agreed` | 3 |
| C | the parent's ship message and playbook text | 2 |

## Open questions
- Open question: does row A stay on the parent, or do all rows become children? (recommended: row A stays on the parent;
  a story with its own PR keeps it, children start at B, as the title "part B" says)
- Open question: is a parent with its own PR promoted to main on its first child, or must the owner pick? (recommended:
  promoted automatically, not counted as a new main against the cap of 7)
- Open question: should a removed spec row retire its child? (recommended: no, list it, the owner retires it)

## Critique
Not run yet: the critic reads this before the Q&A (rule `feature-spec`).

## Status
Drafted 17-12 from the owner's note on #989. Next: critic, Q&A, then tests first.
