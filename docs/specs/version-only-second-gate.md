<!-- template: spec -->
# Fix spec: the second merge gate runs only the lanes the version files select (story #733)

Route: risky (a merge gate: a wrong narrowing merges a tree the gate did not test). Needs the security-reviewer's
APPROVED at the PR head. No config key, no extension: the narrowing is code and fails closed.

## Bug
On the dev channel `trickster merge <pr>` gates twice. `merge.js:140` runs `localGate` on the PR head (the GitHub
route runs `CI.auditHead`, `:138`). `merge.js:143` calls `devHead` (`dev-release.js:122-130`): it builds the
Version commit (package.json, .claude-plugin/plugin.json) and at `:128` runs `localGate` on it, when `prGate.ci` is
not github or the route fell back (`gate.githubFallback`). `runGate` plans from the whole PR diff
(`merge-gate.js:170`), so the same lanes run again. Lane reuse (`:177`) needs `evidence`, false on the fallback
(`:142`). PR 255, 06-12: 9 lanes at ab94a47, 9 at fd7a7be, about 30 minutes lost. `versionParent`
(`merge-gate.js:52-66`) proves a version-only child and carries the required checks (`dev-release.js:144`,
`merge.js:153`, `train.js:147`), never a gate.

Owner decision 06-12: when the new head is proven a version-only child of the head the first gate certified in this
same merge, the second run takes only the lanes whose `files` match the changed version files (a test that reads
the version still runs on the bumped number). Not: skip it. Anything unproven runs the full gate.

## Spec values
1. **Certificate.** `runGate` returns, on green only, `{ head, base, tree }`: the sha it gated, `origin/<base>`'s
   sha it ran against, the gated commit's tree (the temp merge's when behind). `localGate` passes it up. It lives
   in this process's memory: never in a file, checks.json, a status or a PR. `merge.js` gives it to `devHead`
   (`before.gate`), `devHead` to `localGate` as `{ local: true, narrow }`.
2. **Condition** (all, else the full gate runs and one line says why, value 9):
   a. `versionParent(root, head) === narrow.head` (one parent, only the two files differ, JSON equal without
      `version`, blobs `100644`);
   b. `origin/<base>` after `devHead`'s fetch (`dev-release.js:124`) equals `narrow.base` and `narrow.head` is not
      behind it (`isBehind`): no `upToDate` merge commit between (it has two parents, so a fails);
   c. `git diff --name-only --no-renames -z narrow.tree head^{tree}` names only the two version files;
   d. the new `version` in both files is `versionCommit`'s and matches `^\d+\.\d+\.\d+-dev\.\d+$`;
   e. the first gate was green in this process (no certificate, no narrowing).
3. **Lanes.** `makePlan(gate.config, <the changed version files>, { configLanes: [] })`, not the PR diff. A lane
   runs when its `files` or `testGlob` match a version file, or it is the `fallbackLane` of an uncovered file
   (`plan.js:69-72`; not forced for version files). `plan.empty` (no match, no fallback) selects zero lanes: the
   narrow path does not widen it to all lanes, as `planOf` (`merge-gate.js:165-168`) does today.
4. **Here today.** No lane lists package.json or plugin.json (`trickster.config.json`: docs, dashboard, codex,
   story, ship, merge, install, lib, unit). The fallback `unit` takes both: the second pass is 1 lane of 9. No
   per-lane time is kept on this machine; 9 lanes cost about 15 minutes a pass (PR 255), `unit` is the largest
   (estimate 4-6 minutes; the build reads runs.jsonl).
5. **Zero lanes.** Prints `Merge gate: version-only commit <sha7> of <first7>: no lane covers the version files;
   none run`, then values 6-7. Never a skipped gate: audit and lint still run.
6. **Still run in the second pass:** the audit (`auditChanged`, `:218`) and lint (`:220`) on the two files (cheap,
   not narrowed). Not run again, not needed: the secret scan (a hook and a doctor check, never in `runGate`; a
   version passes 2d), the tests-first gate, the story check, `ready()` and the review verdicts: all once, before
   the first gate (`merge.js:132-137`); the Version commit changes none of their inputs (`verdictAt` reads the
   parent).
7. **Proof.** Same kind as today. Local route (`evidence`): `Status.save(certified, head, lanes, { reusedFrom })`:
   lanes green at `narrow.head` whose `laneKey` is equal on both heads (versions blanked, `status.js:72`) are
   carried from `narrow.head`; the others run and are saved; then `Status.post` (`dev-release.js:142`). One
   checks.json entry for `head`, `complete` only when every lane of the full plan is carried or ran. A red lane
   `invalidate`s as today. GitHub fallback: nothing saved (`evidence` false); `publish` and `finalChecks` read
   GitHub's checks as today. What `ready` and the final check read does not change.
8. **Train.** `train.js:105-116` puts the Version commit inside the gated tip and gates the tip once (`localGate`,
   `local: true`, `reuseFrom`); `publish` per PR. It never calls `devHead`: no double run, no `narrow` passed.
9. **Printing.** Narrowed: `Merge gate: version-only commit <sha7> of <first7>: lanes <names> on 2 changed files`.
   Refused: `Merge gate: <sha7> is not proven a version-only child of the gated head (<reason>): full gate`; reason
   one of: no gate yet, two parents, other files, mode or link, JSON differs, base moved, tree differs, version
   form.
10. **Retry.** A merge that died between the runs starts at `merge.js:140` with no certificate: the first gate runs
    in full, `devHead` narrows after it. A PR whose head already is the Version commit returns at
    `dev-release.js:127`, gated once as today.

## Touches
`scripts/ship/merge-gate.js` (return the certificate, narrowed branch in `runGate`, a `narrowed` helper for 2a-d),
`scripts/ship/dev-release.js` (`devHead` forwards it), `scripts/ship/merge.js` (`:140` keeps the result, `:143`
passes it). Callers of `localGate`: merge.js, dev-release.js, train.js; none else passes `narrow`. Old tests that
must stay green: `version-only-checks`, `dev-pin-merge`, `ship-merge`, `merge-train`, `lane-reuse-guards`,
`ci-route-merge`. Lanes: `merge`, `ship`.

## Alternatives
- Skip the second run entirely: rejected by the owner (a test that reads the version would not see the new number).
- Lane reuse on the GitHub fallback: rejected here; it trusts checks.json on a route that keeps none
  (`merge-gate.js:142`) and would not cover a lane that reads the version.
- `versionParent` alone, no in-process certificate: rejected; a parent never gated here (retry, pushed head) runs
  full.

## Rollout
A normal dev release; no config or state change, no migration; `versionParent`, planner, `Status` untouched.

## Contract (printed lines)
The lines of values 5 and 9; the closing `Merge gate green: <lanes>; ...` line stays, with the narrowed list.

## Test plan
`test/version-only-second-gate.test.js`: real git fixture (`test/helpers/merge-gate.js`, `ship.js`), the fake gh, a
fake lane command that appends its name to a log; lane runs counted from the log. Temp folders with spaces and
non-ASCII letters.
1. GitHub fallback, dev channel, lanes a, b, fallback `all`: second pass runs only `all`; log 3 + 1; merge
   completes.
2. A lane `v` listing package.json: the second pass runs `v`. No lane covers them, no fallback: zero lanes, the
   zero-lane line, audit and lint ran, merge completes.
3. Local route: one checks.json entry for the Version sha (carried with `reusedFrom`, narrowed ones run,
   `complete`), the status posted, `ready` and the final check accept it.
4. Train: one gate for the group, `localGate` never given `narrow`.
5. Attacks, each expects the full gate (all lanes twice) and its reason line:
   - the "version" commit also changes a source file, or `trickster.config.json`;
   - two parents (a branch behind the base, merged up to date before the bump);
   - a version file's mode 100755; package.json a symlink (120000); JSON other than `version` differs;
   - the base moved between the runs (a commit pushed to origin/main after the first gate);
   - `devHead` asked for a head whose parent the first gate did not run on (a foreign `narrow`);
   - a version string not of the dev form; no first gate in the process (no certificate);
   - a retry after a death between the runs: new process, first gate in full, then narrowed.
6. A red narrowed lane: the merge stops, nothing pushed, the red recorded as `redGate` records it today.

## Open questions for the owner
1. Zero lanes (value 5): run none (recommended: the first gate certified the tree, only the version string changed,
   audit and lint still run), or widen to every lane as `planOf` does?
2. This repo: let `unit` (fallback) cover the version files as now (recommended: one lane, no config change), or
   name the two files in the one lane that reads the version, so `unit` stays out too?

## Status
Specced 06-12 (fix; owner decision fixed; two open questions). Next: one Q&A round, the failing tests as the
branch's first commit (`Tests first: #733 ...`), then the code.
