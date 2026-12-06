<!-- template: spec -->
# Fix spec: a helper edit selects only the lanes that import it (story #710)

Bug: `test/helpers/**` is in the `files` of all 9 lanes (`trickster.config.json`), so any helper edit plans every
  lane (`plan.js:64`). 79 commits touched `test/helpers/` in the last 7 days (86 helper-file edits).
Who: every `check`, `ship`, merge gate and CI check on a branch that edits a helper.
"(D)": a decision this spec took itself, owner to confirm.

## Goal

A helper edit plans the lanes with a test that reaches the helper, each lane in full. Any unknown plans every lane
the globs select, as today (a gate fails closed).
No config key; approval is per lane command head (`approval.js`), never per selection.

## Reuse

- `makePlan` (`plan.js:55`) stays the one place lanes are chosen; `expandLane` (`globs.js:16`) gives a lane's tests
  from the command or `testGlob`, so the rule holds before and after #667's `test/<lane>/` folders.
- The edge scan of `fileHash` (`cache.js:67-83`) and the planned import map (A2 of `gates-read-profile-parts.md`).

## Spec values

1. **Scope**: only a file under `test/helpers/` is narrowed. Every other file selects lanes as today. (D)
2. **Reach**: a test reaches helper H when H is in its closure. Edges of file F: a literal relative `require` or
   `import` (resolved as `fileHash` does), or a reference by name: `helpers` as a path piece followed by the name,
   `"./<name>"`, `"<name>.js"` (a spawned fake, `path.join(ROOT, "test", "helpers", n)`). The name rule
   over-includes on purpose: a false edge adds a lane, a missed edge hides one. (D)
3. **Selection** for a changed helper H: each lane whose `files` match H and that has a test reaching H or an
   opaque test (5). The lane runs in full. A lane the globs do not select stays unselected. (D)
4. **Fail closed**: every lane whose `files` match H runs (today's plan), reason printed, when (a) no test
   reaches H (imported by nothing, new or old); (b) H is deleted or renamed (`changedFiles` lists both names);
   (c) H is not `.js`; (d) a file outside `test/` names H (a script reads it: `scripts/audit/test-quality.js:84`
   names `project.js`); (e) the scan fails, a file is unreadable or a 20 second deadline passes (injectable clock).
5. **Opaque test**: its closure holds a file with a non-literal `require(` or `import(` and a quoted `helpers`
   path piece, or that lists the helper folder. It counts as reaching every helper. (D, open question 1)
6. **A helper that requires a helper** passes the edge on (transitive); the first hop is printed.
7. **Several files**: the union over all changed files; a lane any file takes runs in full.
8. **Print** in the plan lines of `check`: `not selected: codex, ship (no test imports test/helpers/x.js)`.
9. **Untouched**: `--all`, `--lane`, the release run, docs-only plans, approvals, the cache key (`cache.js:61`
   still hashes all of `test/helpers/**`), `npm test` on CI.
10. **No reach, no change**: `makePlan` takes `reach` as an option; without it the plan is today's.

## How lanes are chosen today

- `makePlan` `plan.js:55-79`: per changed file every lane whose `files` match (`:64`); no match selects the
  fallback lane `unit` (`:70`); a `testGlob` joins `files` (`:33`). Ship runs `check`.
- `check.js:38` (`checkPlan`; `--no-post` with no match runs all lanes, `:39`); `unapproved.js:53`; the merge
  gate `merge-gate.js:161` (`planOf`, on the merged tree; empty plan: all lanes, `:162`); train and
  `behindPlan` reuse it. CI: `trickster-ci.yml:52` runs `check --no-post` of the pinned copy.

## Measured on origin/main 02be0556 (scratch scripts, not committed)

59 helpers; 305 test files in the lanes (`docs` 14, `dashboard` 34, `codex` 8, `story` 60, `ship` 16, `merge` 21,
`install` 29, `lib` 22, `unit` 101). Lanes with a test reaching the helper, edges only:
- 9: `fake-gh`, `lanes`, `project`. 7: `ship`, `story-mgmt`. 6: `codex`, `gate-lane`, `merge-gate`, `source`,
  `stage-moves`. 5: six (`board3`, `dev-pin`, ...). 4: three. 3: six. 2: eight. 1: 31 (`fake-cpu` lib, ...).
- 9 helpers are spawned by path (`fake-gh`, ...): only the name rule finds them. 21 files are opaque under value 5;
  marking every non-literal `require` gives 42 files and keeps all 9 lanes.

The 59 non-merge commits of the last 7 days that touch a helper (helper files only; other files add lanes):

| rule | lanes per edit (today 9) | test files per edit (today 305) |
|---|---|---|
| edges only, no opacity (unsafe) | 3.3 | 142 |
| value 5 (this spec) | 6.8 | 277 |

Lanes save 9 percent at once, 53 percent once the 21 files require literally. A test-level pick (#677 part 2b)
would run 23 (edges only) to 42 (value 5) files: the large saving.

## Touches

- `scripts/lanes/helper-reach.js` (new, under 120 lines): `scan(root, lanes, { now })` returns `reach(file)`: a
  set of lane names, or `null` (every matching lane) with a reason. `plan.js`: `makePlan` takes it,
  returns `skipped`.
- Callers pass it, built on the tree they plan for: `check.js:38` (root), `unapproved.js:53`,
  `merge-gate.js:161` (the merged tree).
- Old tests that plan helper edits (`test/journeys/lanes.test.js`, `test/lane-skip.test.js`,
  `test/ship-merge-fixes.test.js`) keep their result (value 10). Config: none (`files` keeps `test/helpers/**`).

## Alternatives
- Drop `test/helpers/**` from `files`, or a per-lane `helpers` config list: refused (an unscanned helper selects
  nothing; a second list drifts). Pick tests, not lanes: #677 part 2b.

## Rollout and Contract
One PR, no migration. The pinned CI copy (`trickster-ci.yml:39`) takes it at its next pin; until then CI plans
every lane as today. Revert is one commit. Contract: `makePlan(config, files, { reach })`,
`plan.skipped`, `reach(file)` as above; `reach` absent means today's plan.

## Test plan
Journey rows (scratch repo, lanes, fake base):
1. `fake-cpu.js` edit: only `lib`, `skipped` names the rest. 2. `project.js`: all 9. 3. A helper no test reaches,
   a delete, a rename, a new helper nothing imports, a `.json` helper, a script naming a helper: all lanes.
4. New helper plus a test importing it: the test's lane and importer lanes only.
5. `legacy-phase3-shared.js` (via `legacy-phase3-1.js`): `story` only, hop printed. 6. An opaque test: selected.
7. Unreadable test or deadline passed (injected clock): all, `scan failed`. 8. Helper plus a `scripts/dashboard/`
   edit: union. 9. #667 layout (`testGlob`, `test/<lane>/`): rows 1 and 5 give the same lanes. 10. Merge gate, PR
   behind the base: scanned on the merged tree. 11. `--all`, `--lane`, docs-only, config-only: unchanged.
12. `unapproved`: a skipped lane is not asked. `--no-post`, no match: all lanes.
Refusals: a missed edge hides a lane at the gate too (same rule); nets: CI `npm test`, nightly `--all`.
Rule unit tests (`scan`, `reach`): each edge form of value 2, a cycle, helper to helper, a missing file, an opaque
file, a name in a comment, CRLF text, `\` path pieces, no `reach` given.

## Open questions for the owner
1. Opaque rule (5): the narrow one (21 files) or every non-literal `require` (no saving)? Recommend narrow now,
   and a chore story to make the 21 files require literally (then about 3.3 lanes).
2. Lane or test granularity? Recommend lanes here, as the story says; the test-level pick stays #677 part 2b.
3. Build the small scan now, or wait for the import map (not on `main`; part 5 of `gates-read-profile-parts.md`
   on `feature/a-677-gates-read-profile`)? Recommend now: part 5 is this same rule (A5.3), behind 2a's go/no-go.
   Relation: a first slice of the same mechanism. `helper-reach.js` uses A2's edge forms; #677 later swaps its
   body for `closure` and keeps these tests.

## Status
06-12: draft, nothing built. Next: owner answers, spec review, failing tests first.
