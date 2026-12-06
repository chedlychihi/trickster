<!-- template: spec -->
# Fix spec, test rows: the second merge gate (story #733)

Companion of `docs/specs/version-only-second-gate.md` (the values are numbered there).

## Spec values
1. Tests: `test/version-only-second-gate.test.js`. A real git fixture (`test/helpers/merge-gate.js`, `ship.js`),
   the fake gh, fake lane commands that append their name to a log file; lane runs are counted from the log. Temp
   folders with spaces and non-ASCII letters; each test stops its children.
2. A direct `devHead` call (exported by `dev-release.js`) passes a foreign certificate: the head, base or tree of
   another run. No test reaches the certificate through a file.
3. Red today, for the stated reason: J1-J4, J6, J12, every attack row (value 11 line missing), A9 through a direct
   `versionParent` call. Guards (pass today, full gate runs): J5, J8-J11 mostly, the CRLF row.

## Test plan
Journeys (a narrowed second pass means the log shows each lane once plus the version lanes again):
- J1 (fails today: 6 runs, not 4). GitHub fallback, dev channel, lanes a, b, fallback `all`: second pass runs only
  `all`; log 3 + 1; merge completes; the narrowed line printed.
- J2 (red today: lanes other than `v` run twice; asserts once). A lane `v` listing package.json and reading
  `version`: it runs again on the bumped number (it prints the version it read; the second is V's).
- J3 Local route (`ci: local`), same lane `v` with a run counter: `v` runs twice (no reuse, no cache), the other
  lanes once and carried; one checks.json entry for V, `complete`, `lanes` the full plan; fails today because `v`
  is reused from the first run (its key blanks versions): counter 1, not 2.
- J4 Local route: a file-less lane (never carried: V's tree differs) runs in the narrowed pass; a forced lane
  (config change in the PR) is carried only when its version-blanked fingerprint is equal, else it runs. The entry
  is always `complete`, `lanes` the full plan; `Status.reusable(V, fullLanes)` set. Red today: the file-less lane
  runs once, not twice.
- J5 Zero version lanes and checks.json: no lane lists the files, no fallback: the full gate runs and prints the
  reason line; no entry is `complete` with an empty `lanes`. A guard (planOf widens today), plus the new line.
- J6 Behind: the branch is behind main by a clean commit: first gate on the temp merge, V on M (`upToDate`): tree
  shas equal, narrowed, merge completes (fails today: full twice).
- J7 Behind, the two merge trees differ: a directory-rename fixture (the base moves a folder, the branch adds a
  file in it) or a `merge=union` attribute, where the swapped argument order may give another tree: full gate,
  `tree differs`. If the fixture gives equal trees, a stub of `upToDate`'s tree stands in.
- J12 Behind plus local route: a lane the first gate only reused by `behindPlan`'s diff reasoning (not in `ran`,
  not carried at V) runs again in the narrowed pass; a lane in V's plan that the first gate's plan did not hold
  runs.
- J8 Train: one gate for the group; `localGate` never given `narrow`.
- J9 The first gate red: `devHead` never reached, no `narrow`. Two merges in one process: no shared certificate.
- J10 A lane that edits a tracked file during the first gate: no certificate, the full gate twice.
- J11 The narrowed pass: audit red and lint red each stop the merge; a red narrowed lane stops it, nothing pushed,
  recorded as `redGate` today; an unapproved lane still refuses; a `cache:true` lane really runs; the narrowed run
  returns no certificate (a third commit is not narrowed).

Attacks: each asserts the refused-reason line of value 11 and that every lane ran twice. Every one is red today for
the missing line (today the full gate runs, silently), and stays as a guard once the line exists.
- A1 V also changes a source file; A2 also `trickster.config.json`; A3 also `.gitattributes`; A4 a rename.
- A5 two parents that are not {head, base} (a merge of another branch); A6 a version file mode 100755; A7
  package.json a symlink (120000); A8 JSON other than `version` differs; a BOM; CRLF or key order only (expected
  and written in the test: equal after parse, narrowed; no reason line).
- A9 a gitlink at a version path and at a third path with `diff.ignoreSubmodules=all`: full gate. Red today only
  through a direct `versionParent` call (today `ignoreSubmodules=all` hides the gitlink and it returns the parent).
- A10 the base moved between the runs (a push to origin/main after the first gate), and during the first gate (the
  ref advanced by another fetch): full, `base moved`.
- A11 a foreign certificate passed to a direct `devHead` call: head not P; base other; tree other; `ran` empty.
- A12 a version string not of the dev form; dev form but not `versionCommit`'s; the two files carry different
  versions; one version file only (narrows, `<n>` is 1 in the line).
- A13 the PR head pushed between the gates: `head moved`, nothing pushed (a guard: red today only by no line).
- A14 a retry after a death between the runs: a new process, first gate full, then narrowed.

## Status
Written 06-12, rounds 1 and 2. The red rows are verified failing in the tests-first commit.
