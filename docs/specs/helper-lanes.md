<!-- template: spec v4 -->
# A helper edit selects only the lanes that use it (#710)

Goal: a typical helper edit plans 2 of 9 lanes in this repo (mean 3.3), not 9.

## Root cause
`test/helpers/**` is listed in the files of all 9 lanes, so `makePlan` (scripts/lanes/plan.js) selects every lane.
The import map cannot narrow it: its folder-list edge (`["test"]` in scripts/lib/switches.js and
scripts/audit/run.js) makes all 9 lanes reach all 118 helpers. The per-file lane cache is off here (no lane sets
`cache: true`), and its key holds all of `test/helpers/` anyway (scripts/lanes/cache.js).

Measured on d67fea8c with a scan of `test/` files only, over the 113 helper edits of the last 7 days:

| | lanes per edit (median, mean) | test files per edit (of 549, median) |
|---|---|---|
| today | 9, 9 | 549 |
| new edges, 6 test files still computed | 4, 4.6 | 379 |
| new edges, those 6 literal | 2, 3.3 | 241 |

`project.js` still plans 9, `fake-cpu.js` 4. Files changed besides helpers add their own lanes as today.

## Behaviour
1. Reach is its own scan, over files under `test/` only: a literal require or import, and a helper named in code (its
   file name, `helpers` followed by its name, `./<name>` between helpers). Comment lines and folder lists make no
   edge. Helpers pass edges on. The import map keeps its edges for everything else.
2. A changed `.js` file under `test/helpers/` selects a lane only when one of its test files (after `expandLane`)
   reaches it. That lane runs whole, in the affected plan and in Codex's `related` run too.
3. Opaque: a test's closure holds a computed require and a quoted `helpers` path piece, or a file that lists the
   helper folder. Its lane counts as reaching every helper.
4. Every lane the globs select runs, with the reason printed, when: no test reaches the helper; it is deleted,
   renamed or not `.js`; code outside `test/` and `docs/` names it; a file is unreadable or 20 seconds pass. A lane
   with no test list runs.
5. The tree scanned is the tree judged: the checkout in `check`, the PR head or temporary merge in the merge gate,
   read from git with that tree's test lists.
6. The six test files with computed requires (test/fixture-budget, journeys/state, one-away-mode, review-round-1,
   unit/check-github and helpers/affected.js) get literal ones.
7. A project without `test/helpers/` keeps today's plan. The name is fixed, as in the cache key.

Threat model: a sloppy PR whose helper change drops the lane that would fail it; missed edges (spawn by name, a new
test, a renamed helper), the wrong tree scanned, a scan error.

## Use cases
- A helper used by the merge tests changes and only those lanes run → Spec value 1
- A helper every test loads changes and every lane runs → Spec value 1
- The scan cannot tell who uses a helper → Spec value 2

## User journeys
First and daily:
- a helper used by one lane changes; only that lane is planned, and the others are named. → test: helper-lanes
Failure and recovery:
- an opaque test or a failed scan keeps the lanes, with the reason. → test: helper-lanes
Another person or machine:
- PC, CI and the merge gate plan the same lanes from the same tree. → test: helper-lanes
Leaving and off:
none: `check --all` still runs everything.

## Spec values
1. A helper edit selects only the lanes whose tests reach it, each run whole.
2. When that is not certain, the lane runs.
3. The reason is printed.

## Touches
**Files and callers:** a new scripts/lanes/helper-reach.js; `makePlan` (plan.js) and its callers check.js,
unapproved.js, plan-line.js, scripts/ship/merge-gate.js (`planOf`, `expand`), scripts/codex/collect.js (`checkPlan`
and its `related` run); `select` (import-map.js) marks a helper's lane whole; the six test files; docs/checks.md.
**Old tests:** test/unit/import-map.test.js, test/journeys/lanes.test.js, test/lane-skip.test.js,
test/ship-merge-fixes.test.js.
**Test files:** test/journeys/helper-lanes.test.js (new), test/unit/helper-reach.test.js (new).
**Lanes:** plan.js, import-map.js and collect's gate are risky route. **Build items:** 3.
**In flight:** branch `fix/a-710-helper-edit-lanes` holds only the 06-12 draft; its safe cases are taken over here.
**Reuse:** `scan` and `resolve` (import-map.js), `expandLane` (globs.js); a `reach` input to the pure planner.

## Alternatives and non-goals
Using the import map as it is: rejected, it saves nothing. Dropping its folder edges for all files: rejected, they
are right for source files. Removing `test/helpers/**` from the lanes: rejected, a helper change could run nothing.
Non-goals: picking single tests, the file cache, narrowing source files.

## Design probe
Uncovered: a helper path built from pieces the scan does not see, or reached by a copied tree; the full runs on main
and nightly are the net.
General form: reach by named use; lane globs still say which lanes may run.
Wins: about half the test files skipped on a helper edit.
Cost: one scan of `test/` per plan.
Changeability: one file decides reach.

## Rollout
Next trickster version; no config or state change. The pinned CI copy takes it at its next pin; reverting restores the old selection.

## Contract
`makePlan(config, files, { reach })`; `reach(file)` gives the lane names or none with a reason; without it today's plan. The check prints `not selected: <lanes> (no test reaches <file>)`.

## Test plan
Journey helper-lanes (`test/journeys/helper-lanes.test.js`): one user, all users, indirect use, spawned by name,
opaque test, deleted and non-JS helper, a PR adding the only user, the merge gate plans as the check does, a narrowed
lane runs whole under `affected` and `related`, a project with no helper folder.
Rule tests in helper-reach: each edge form, comments, folder lists, a cycle, the deadline.
Target check, once on this repo: a `fake-cpu.js` edit plans 4 lanes; the median helper edit plans 2.

## Critique
- 1 taken: own edges without folder lists; measured, with the target above.
- 2 taken: opaque is defined; six files get literal requires.
- 3 taken: a helper's lane is marked whole in `affected` and `related`.
- 4 taken: the judged tree is scanned; a test for a PR adding the only user.
- 5 taken: "names it" and "test list" are settled; fail-closed cases listed.
- 6 taken: the fixed folder name is stated with what other projects get.
- 7 taken: collect.js, old tests, test files and the `reach` input added; Threat model line.
Owner: agreed 17-12, values 402ff443, main 02be05569

## Status
Draft, redesigned after the critic (owner 17-12). Build items: (1) helper-reach and the six literal requires, (2) the planner and every caller, (3) printed lines and docs/checks.md.
