<!-- template: spec v4 -->
# A helper edit selects only the lanes that use it (#710)

Goal: editing one test helper no longer runs the whole suite.

## Root cause
`test/helpers/**` is listed in the files of all 9 lanes, so `makePlan` (scripts/lanes/plan.js) selects every lane,
and the import map then runs each whole ("shared by 9 lanes", scripts/lanes/import-map.js). 80 helper edits in 7 days.
The per-file lane cache is off here: no lane in trickster.config.json sets `cache: true`, and its key holds every
file under `test/helpers/` (scripts/lanes/cache.js), so a helper edit would drop all entries anyway.

An earlier draft, `docs/specs/helper-edit-lanes.md` on branch `fix/a-710-helper-edit-lanes` (06-12, never built),
set the safe cases taken over here and measured them: 6.8 lanes per helper edit instead of 9, about 3.3 once the 21
test files with computed helper requires use literal ones. Since then the import map is on main.

## Behaviour
1. A changed JS file under `test/helpers/` selects a lane only when one of the lane's test files reaches it, directly
   or through other files or by path, by the existing import map.
2. A selected lane runs in full. A lane the globs do not select stays unselected.
3. In doubt every lane the globs select runs: no test reaches the helper, a helper that is deleted or renamed, a
   non-JS helper, a file outside `test/` that names it, or a map that cannot be built. A lane with no test list, or
   with a test whose computed require can reach helpers, runs too.
4. The same plan is made by the PC check, the unapproved-lane list, CI and the merge gate.
5. The check prints the lanes left out: `not selected: <lanes> (no test imports <file>)`.

## Use cases
- A git helper used by the merge tests changes and only those lanes run → Spec value 1
- A helper every test loads changes and every lane runs → Spec value 1
- The map cannot tell who uses a helper → Spec value 2

## User journeys
First and daily:
- a helper used by one lane changes; only that lane is planned, with the reason. → test: helper-lanes
Failure and recovery:
- a computed require or an unbuilt map keeps the lanes. → test: helper-lanes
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
scripts/ship/merge-gate.js and the CI check; `walk` (scripts/lanes/import-map.js); docs/checks.md.
**Old tests:** test/journeys/lanes.test.js, test/lane-skip.test.js, test/ship-merge-fixes.test.js.
**Lanes:** plan.js and import-map.js are on the risky router list. **Build items:** 3.
**In flight:** the story's branch holds only the earlier draft.
**Reuse:** `walk` (import-map.js); a `reach` input to the pure planner, as `configLanes`; without it today's plan.

## Alternatives and non-goals
Removing `test/helpers/**` from the lanes' files: rejected, a helper change could run nothing. A hand-kept list of
helper users: rejected, it goes stale. Non-goals: picking single tests; turning the file cache on; narrowing source
files shared by lanes.

## Design probe
Uncovered: a helper read by a computed path, unseen by the map.
General form: the import map says who uses a file; lane globs say who might.
Wins: many helper edits run fewer lanes.
Cost: the map is built once per plan, bounded to 20 seconds as today.
Changeability: one function chooses the lanes for a helper.

## Rollout
Next trickster version; no config or state change. The pinned CI copy takes it at its next pin.

## Contract
The check's `not selected:` line. No new setting.

## Test plan
Journey helper-lanes (`test/journeys/helper-lanes.test.js`): a fixture with lanes and helpers; one user, all users,
indirect import, spawned by path, computed require, deleted and non-JS helper; the merge gate plans as the check does.

## Status
Draft. Build items: (1) lane selection by reach with the safe cases, (2) every caller passes it, (3) printed reasons
and the cache note in docs/checks.md.
Open question: is the small saving (6.8 of 9) worth it without literal requires (recommended: yes, then a chore story
makes the 21 test files require literally).
Open question: is the helper folder fixed as `test/helpers/`, as in the cache key (recommended: yes).
Open question: turn `cache: true` on for this repo (recommended: no, measure after this change).
