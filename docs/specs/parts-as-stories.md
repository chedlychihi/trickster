<!-- template: spec v4 -->
# A spec's parts become child stories (#993)
Replaced in part by `docs/specs/story-three-things.md` (#1192): no main stories, parts, triage or sweep.

Goal: a part after the first is a story of its own, filed with its spec, never a flat story with a one-line text.

Targets: none (no screen change).

## Root cause
The `## Parts` table (checked by `ready-check.js`, #987) is prose. A story has one PR and closes Done when it merges, so
the rest of a split spec was filed by hand as flat stories (#987, #989): the relation lives in the title, the text has one
line, no parts, no target pictures. `story set <id> --parent <id>` refuses a child under a Done parent (`rules.js`). The
model for parts exists: a main story with child stories (`links.js`, `mains.js`; the board shows "parts 32/40 merged",
`status.js`, #404). Nothing connects a spec to it, and no command reopens a Done story (`undoStory` has no caller but
list-notes). Also: `stageOf` (`stages.js`) derives Done from the parent's own merged PR; `ruleFor` checks only a save, so
a merge does not wait for open children, and `groupStage` has no caller.

## Behaviour
1. `trickster story spec-ready <id> --agreed --split` (the owner's yes; without it the rows are steps, #1164) on a spec whose `## Parts` table has 2 or more rows
   creates one child story per row after the first, after the `Owner:` line is written. `--still-right` and `--changes`
   create nothing. Row A is the story's own PR; rows B, C, ... are children.
2. A child: title `<short parent title>, part B: <concern>`, parent = the story, a detail text with the spec path, the
   part's Touches (its own list when the row has one, else the spec's) and the spec's `Targets:` pictures.
3. The marker is the line `Part: <spec path> B` in the child's text; a second run finds it and creates nothing. After a
   spec rename the run matches by parent plus letter, so nothing is made twice.
4. The write: in one atomic save the parent gets `level: "main"` and the children are added. A parent counts against the
   cap of 7 mains only as before (it is not a new main). A parent that is itself a child is refused, nothing written:
   `#12 is a sub-story of #5: one level only, a part spec belongs on the main story`.
5. A parent's stage: its own until part A merges, then `groupStage` of the children (Done only when all are). One
   function, `stageWithParts`, in the new file, used where the list is at hand; a merge records the PR on the parent
   but its Done stays hidden while a child is open: the resolution may be stored, the derived stage is the children's. A reopened story (`reopenedPr`, its old PR) reads open until a new PR merges. The board shows "parts n/m merged" (`status.js`).
6. `trickster ship --story <child>` ships a child. `ship --story <parent>` with an open child ships part A, prints
   `parts 1/3 merged, open: #12, #13` and exits 0; the parent is not Done (Behaviour 5).
7. A one-part spec, or no table: unchanged, nothing created. A spec edited later: a new row gets a child, a removed row
   is listed in the output and its child left alone (the owner retires it). Nothing is deleted.
8. `trickster story reopen <id> "<why>"` (new, in a new file `scripts/story/reopen.js`; cli.js and stories.js are at
   256 lines and only gain one dispatch line each) opens a Done story: it wraps `undoStory` (counts `reopened` for the
   retro), keeps the old PR link, and sets `level: "main"` when the story gets children. Main conversation only: a
   subagent is refused with the #376 text. For #973 and #965: reopen each (both become main, old PR link kept), then
   `story set 987 --parent 973` and `story set 989 --parent 965` (a home: main conversation only), then give each child
   the spec path and pictures in its text. No agent does these steps; the orchestrator asks the owner.

## Use cases
- A 3-row spec is agreed: two children appear. -> Spec value 1
- Part A merges with a child open: the parent stays open. -> Spec value 2

## User journeys
First and daily:
- an agreed 2-row spec: one child, "parts 0/1 merged"; part A merges, parent shows the child's stage; the child ships,
  parent Done. -> test: parts-as-stories
Failure and recovery:
- the list cannot be written: nothing half-created. -> test: parts-as-stories
- `reopen` from a subagent: refused. `ship --story <parent>` with an open child: exit 0, parts line that counts part A too (1/3 for two children). -> test: parts-as-stories
Another person or machine:
- a clone reading the list after the pull shows the same children. -> test: parts-as-stories
Leaving and off:
- a one-part spec, `--still-right`, `--changes`, a removed parent: nothing created. -> test: parts-as-stories

## Spec values
1. `--agreed` and `--unattended` on a spec with 2 or more parts create one child per part after the first, titled and
   filled as in Behaviour 2, parent set; a second run, or the same rows, creates nothing.
2. A parent with parts is Done only when its own PR and every child are Done, and shows "parts n/m merged".
3. `story reopen` exists, counts the reopening, keeps the PR link and is refused for an agent.

## Touches
scripts/story/spec-agree.js, a new scripts/story/spec-parts.js, a new scripts/story/reopen.js, scripts/story/stages.js,
scripts/story/ready-check.js (`partsOf` also returns the concern), scripts/story/cli.js (one dispatch line),
scripts/story/stories.js (one export), scripts/ship/ (the parent's message), docs/rules/team-playbook.md, test/

**Reuse:** `partsOf`, `addStory`, `checkParent`, `groupStage`, `undoStory`, `homeRefusal`, `shortOf`, `status.js` parts
line. The story panel is unchanged (as for #404).

## Alternatives and non-goals
A second "part" concept, children at draft time (orphans after the Q&A): rejected. Non-goals: a dashboard reopen button.

## Design probe
Uncovered: a parent with no PR yet; a part changed after its child started (the child keeps its text).
General form: a plan written in a spec becomes the stories that carry it, by one command at the agreed point.
Wins: each part has its own text, PR and board place.
Cost: one new command.
Changeability: one mapping file.

## Rollout
Next trickster version; no format change. #987 and #989 move by hand (Behaviour 8).

## Contract
CLI: `story reopen <id> "<why>"`; `spec-ready --agreed` prints `parts: created #12, #13` or `parts: none new`.

## Test plan
Journey parts-as-stories (`test/journeys/parts-as-stories.test.js`): a 3-row spec with both flags, children with title,
text, marker and parent; a second run; a renamed spec; a removed row; a 1-row spec; `--still-right`; a spec on a child
(refused text); a failing write; the stage before and after part A merges; `ship --story <parent>` with an open child
(exit 0, parts line); reopen refused for a subagent, old PR link kept.
Rule tests (`test/story/story-reopen.test.js`): reopen counts and refuses a not-Done story; `partsOf` concern.

## Parts
| Part | One concern | Build items |
|------|-------------|-------------|
| A | `story reopen` and `partsOf` concern | 2 |
| B | children made by `spec-ready --agreed` | 3 |
| C | the parent's stage, ship message and playbook text | 3 |

## Critique
- 1 taken: children made in `--agreed` and `--unattended` only, never `--still-right` or `--changes`.
- 2 taken: `story reopen` in a new file; cli.js and stories.js (256 lines) get one line each.
- 3 taken: a parent shows its own stage until part A merges, then the children's; tested.
- 4 taken: `level: "main"` in the same atomic save as the children, refusal text for a child parent, cap 7 unchanged.
- 5 taken: checked: `stageOf` derives Done from a merged PR, `ruleFor` runs only on saves; Behaviour 5 fixes it, tested.
- 6 taken: #973 and #965 keep their old PR link and become main on reopen.
- 7 taken: marker keyed by spec path plus letter, rename rule stated, a removed parent tested.
Open questions taken as recommended: row A stays on the parent; auto-promotion to main; a removed row keeps its child.
Owner: recommended answers, unattended 17-12, values 0f487663, main 5fc2a0bd9

## Status
Drafted 17-12 (owner's note on #989); critic's 7 findings taken. Tests first: db879865a.
