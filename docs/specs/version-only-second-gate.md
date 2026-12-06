<!-- template: spec -->
# Fix spec: the second merge gate runs only the lanes the version files select (story #733)

Route: risky (a merge gate: a wrong narrowing merges a tree the gate did not test). Needs the security-reviewer's
APPROVED at the PR head. No config key, no extension: the narrowing is code and fails closed. The test rows are in
`docs/specs/version-only-second-gate-tests.md` (this file's Test plan names them).

## Bug
On the dev channel `trickster merge <pr>` gates twice. `merge.js:140` runs `localGate` on the PR head (the GitHub
route runs `CI.auditHead`, `:138`). `merge.js:143` calls `devHead` (`dev-release.js:122-130`): it builds the
Version commit and at `:128` runs `localGate` on it, when `prGate.ci` is not github or the route fell back
(`gate.githubFallback`). `runGate` plans from the whole PR diff (`merge-gate.js:170`): the same lanes run again.
Lane reuse (`:177`) needs `evidence`, false on the fallback (`:142`). PR 255, 06-12: 9 lanes at ab94a47, 9 at
fd7a7be, about 30 minutes lost. A branch behind its base is the usual case here (PR 253 and 254, 06-12): `upToDate`
(`dev-release.js:30-37`) puts a two-parent merge M under the Version commit V, so `versionParent` fails and the
full gate runs twice.

Owner decision 06-12: when the new head is proven a version-only child of the head the first gate certified in this
same merge, the second run takes only the lanes whose `files` match the changed version files (a test that reads
the version still runs on the bumped number). Not: skip it. Anything unproven runs the full gate.

## Spec values
1. **Certificate.** `runGate` returns `{ head, base, tree, ran }` only when the gate is green and the source was
   unchanged and clean while the lanes ran (`sourceVersion` before and after, on both routes; today `:214-216` acts
   only with `evidence`). `head`: the sha gated, lower case. `tree`: `rev-parse commit^{tree}` of the commit the
   lanes ran on (the temp merge when behind). `ran`: the names of lanes that ran green in this process on that
   tree, not reused (on the fallback `behindPlan` runs all: the full plan). `base`: `origin/<base>` resolved once,
   at the start of the gate, and that one sha is passed into `tempMerge` (today it reads the ref at `:68, 73, 78`:
   the `isBehind`, the merge-tree and the commit-tree parent). In memory only: no file, checks.json, status or PR;
   no module-level state. `localGate` returns it; `merge.js` passes it to `devHead` as its own parameter (not
   inside `before`, the PR's checks), `devHead` to `localGate` as `{ local: true, narrow }`.
2. **Where it applies.** Only under `local && !reuseFrom && narrow` (`merge-gate.js:153`: the train passes
   `reuseFrom`). The narrowed run returns no certificate (no chain to a third commit).
3. **Condition** (all; else the full gate runs and prints the reason, value 11). V = the head `devHead` built, P
   its one parent (`versionParent(root, V)` non-null, shas lower case):
   a. `origin/<base>` after `devHead`'s fetch (`dev-release.js:124`) equals `narrow.base`;
   b. P is `narrow.head` (the PR was not behind), or P has exactly the parents {`narrow.head`, `narrow.base`} (the
      branch was behind, value 4);
   c. `rev-parse P^{tree}` equals `narrow.tree`, and `git diff --name-only --no-renames --ignore-submodules=none -z
      P V` names only version files (also added to `versionParent`'s own diff, `merge-gate.js:55`: a gitlink moved
      under `ignore=all` must show);
   d. the new `version` in the changed files is `versionCommit`'s, the same in both when both change, and matches
      `^\d+\.\d+\.\d+-dev\.\d+$`;
   e. a certificate exists (the first gate was green in this process).
4. **The behind case (point 6 of the review).** First gate: `tempMerge` (`merge-gate.js:70-78`) builds `merge-tree
   --write-tree origin/<base> <head>` and commit-tree with parents [head, base]; the lanes ran on that tree.
   `upToDate` (`dev-release.js:34-37`) builds `merge-tree --write-tree <head> <base>`, parents [head, base]. Same
   two parents, same merge-ort, but the argument order is swapped and the two codes are separate: byte-equal trees
   are not guaranteed by construction (ort's rename and directory-rename heuristics are not promised symmetric). So
   the spec proves it at run time and never assumes: 3c compares the two tree shas; equal narrows, unequal runs the
   full gate (`tree differs`). A conflicting merge never reaches here (both throw).
5. **Lanes.** The narrowed pass computes the full plan of the PR (`planOf` on `filesOf(V)`, as the first gate) and
   the version plan: `makePlan(config, <changed version files>, { configLanes: [] })`. A lane is in the version
   plan when its `files` or `testGlob` match a version file, or it is the `fallbackLane` of an uncovered file
   (`plan.js:69-72`, not forced). Version-plan lanes always run: no reuse, `noCache` (a `cache:true` lane must see
   the new number, `cache.js` blanks versions). They run under the unapproved-lane refusal (`:173`) as today.
6. **Zero lanes** in the version plan (no match, no fallback): the full gate (security's pick; owner to confirm,
   Open question 1). So the narrowing never weakens a project that has no lane for the version files.
7. **Proof, local route (`evidence`): one rule for every lane of the full plan.** A lane is skipped only if it is
   in the certificate's `ran` or `Status.findGreens(certified, V, lanes, { root, forced })` carries it at V
   (`status.js:46-57`: same lane key; a forced lane needs the same version-blanked fingerprint, `:48,52`; a
   file-less lane needs the same tree, `:53`, so it is never carried: V's tree differs). Every other lane RUNS: a
   file-less lane, a lane the first gate only reused by `behindPlan`'s diff reasoning (`merge-gate.js:84-100,
   166-170`), a lane in V's plan that the first gate's plan did not hold. Version-plan lanes always run (5). So a
   green pass saves `Status.save(certified, V, <the full plan's lanes>, { root, keys, reusedFrom })` always
   complete; there is no "incomplete and merge anyway". A red lane `invalidate`s as today.
8. **Proof, GitHub fallback** (`evidence` false): nothing saved; the in-process certificate is the proof; `publish`
   and `finalChecks` read GitHub's checks as today.
9. **Still run in the pass:** the audit (`auditChanged`, `:218`) and lint (`:220`), with the real changed-file
   count (the bump may change one file); they see only the version files, so a finding the bump causes in another
   file (a doc citing the version) is not seen. Not run again, not needed: secret scan (not in `runGate`; 3d),
   tests-first, story check, `ready()`, verdicts: once before the first gate. Known limit: lanes see `node_modules`
   through a junction to the main checkout (`base-worktree.js:66-70`), outside the tree: a sibling `npm install`
   between the runs is not seen.
10. **Train.** `train.js:105-116` puts V inside the gated tip and gates once; it never calls `devHead`, passes no
    `narrow`: no double run. **Retry** after a death between the runs: new process, no certificate, first gate
    full. A PR head that already is the Version commit returns at `dev-release.js:127`, gated once as today.
11. **Printing.** Narrowed: `Merge gate: version-only commit <sha7> of <first7>: lanes <names> on <n> changed
    file(s); other lanes carried from <first7>`. Refused: `Merge gate: <sha7> is not proven a version-only child of
    the gated head (<reason>): full gate`, reason one of: no gate yet, two parents, other files, mode or link, JSON
    differs, base moved, tree differs, version form. The closing `Merge gate green: ...` line stays.

## Touches
`scripts/ship/merge-gate.js` (certificate, narrowed branch, `--ignore-submodules=none`), `dev-release.js`
(`devHead` forwards), `merge.js` (`:140` keeps the result, `:143` passes it). Callers of `localGate`: merge.js,
dev-release.js, train.js. This repository, today: no lane lists package.json or plugin.json; the fallback `unit`
takes both, so the second pass runs 1 lane of 9 (9 lanes about 15 minutes a pass, `unit` the largest, est. 4-6
minutes, to be measured from runs.jsonl). Old tests that must stay green: `version-only-checks`, `dev-pin-merge`,
`ship-merge`, `merge-train`, `lane-reuse-guards`, `ci-route-merge`; lanes `merge`, `ship`, `unit`.

## Alternatives and non-goals
- Skip the second run: rejected by the owner. Lane reuse on the GitHub fallback: rejected (keeps no checks.json).
- `versionParent` alone, no in-process certificate: rejected (a parent never gated here must run full).
- Non-goal: version-reading lanes of an unselected kind are not re-tested (owner decision).

## Rollout
A normal dev release; no config or state change, no migration.

## Contract
The printed lines of value 11; nothing else is a contract.

## Test plan
In `docs/specs/version-only-second-gate-tests.md`: which rows fail today (the tests-first commit) and which are
regression guards, the fixtures, and every attack row.

## Open questions for the owner
1. Zero lanes selected: the full gate (value 6, recommended, fails closed) or none run.
2. Let `unit` (fallback) cover the version files as now (recommended), or name the two files in the one lane that
   reads the version, so `unit` stays out too? Either way, on the local route the version lane now runs where
   `findGreens` reused it before: 4 to 6 minutes here, the price of testing the bumped number.

## Status
Specced 06-12; spec review rounds 1 and 2 applied (proof, certificate, `ran`, zero lanes, gitlink, behind case).
Next: round 3, the failing tests as the branch's first commit, then the code.
