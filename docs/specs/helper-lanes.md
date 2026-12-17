<!-- template: spec v4 -->
# A helper edit selects only the lanes that use it (#710)

Goal: editing one test helper no longer runs the whole suite.

## Root cause
`test/helpers/**` is listed in the files of all 9 lanes, so `makePlan` (scripts/lanes/plan.js) selects every lane,
and the import map then runs each whole ("shared by 9 lanes", scripts/lanes/import-map.js). 80 helper edits in 7 days.
The per-file lane cache is off here: no lane in trickster.config.json sets `cache: true`, and its key holds every
file under `test/helpers/` (scripts/lanes/cache.js), so a helper edit would drop all entries anyway.

## Behaviour
1. A changed JS file under `test/helpers/` selects a lane only when one of the lane's test files imports it, directly
   or through other files, by the existing import map.
2. Such a lane runs those tests where the existing narrowing applies, else whole.
3. In doubt the lane stays whole: no test list, a test with a dynamic require, a helper that is deleted or renamed,
   a non-JS helper, or a map that cannot be built.
4. The same plan is made by the PC check, the unapproved-lane list, CI and the merge gate.
5. The check prints one line per lane left out: `<lane>: no test imports <file>`.

## Use cases
- A git helper used by the merge tests changes and only those lanes run → Spec value 1
- A helper every test loads changes and every lane runs → Spec value 1
- The map cannot tell who uses a helper → Spec value 2

## User journeys
First and daily:
- a helper used by one lane changes; only that lane is planned, with the reason. → test: helper-lanes
Failure and recovery:
- a dynamic require or an unbuilt map keeps the lanes. → test: helper-lanes
Another person or machine:
- PC and CI plan the same lanes from the same commit. → test: helper-lanes
Leaving and off:
none: `check --all` still runs everything.

## Spec values
1. A helper edit selects only the lanes whose tests import it.
2. When that is not certain, the lane runs.
3. The reason is printed, and why the per-file cache is off is written down.

## Touches
**Files and callers:** `makePlan` (scripts/lanes/plan.js) with its callers check.js, unapproved.js, plan-line.js,
scripts/ship/merge-gate.js and the CI check; `select` and `walk` (scripts/lanes/import-map.js); docs/checks.md.
**Old tests:** the tests of plan.js and import-map.js (the builder lists them with `trickster map touches`).
**Lanes:** plan.js and import-map.js are on the risky router list. **Build items:** 3.
**In flight:** fix/a-710-helper-edit-lanes is linked to the story: read it first.
**Reuse:** `walk` and `affected` (import-map.js); a `helperLanes` input to the pure planner, as `configLanes`.

## Alternatives and non-goals
Removing `test/helpers/**` from the lanes' files: rejected, a helper change could run nothing. A hand-kept list of
helper users: rejected, it goes stale. Non-goals: turning the file cache on; narrowing source files shared by lanes.

## Design probe
Uncovered: a helper read by a computed path, unseen by the map, in a lane with no dynamic require.
General form: the import map says who uses a file; lane globs say who might.
Wins: most helper edits run a few lanes.
Cost: the map is built once per plan, bounded to 20 seconds as today.
Changeability: one function chooses the lanes for a helper.

## Rollout
Next trickster version; no config or state change. Reverting restores the old selection.

## Contract
The check's lines for lanes left out. No new setting.

## Test plan
Journey helper-lanes (`test/journeys/helper-lanes.test.js`): a fixture with two lanes and two helpers; one user, both
users, indirect import, dynamic require, deleted helper; the merge gate plans as the check does.

## Status
Draft. Build items: (1) lane selection by importers, (2) narrowing inside those lanes, (3) printed reasons and the
cache note in docs/checks.md.
Open question: is the helper folder fixed as `test/helpers/` or read from the lanes (recommended: any JS file that two
or more lanes list under a test folder, no project path in the core).
Open question: does the merge gate narrow too (recommended: yes, the same plan).
Open question: turn `cache: true` on for this repo (recommended: no, measure after this change).
