<!-- template: spec -->
# Fix spec, test rows: the second merge gate (story #733)

Companion of `docs/specs/version-only-second-gate.md` (the values are numbered there).

## Spec values
1. Tests: `test/version-only-second-gate.test.js`. A real git fixture (`test/helpers/merge-gate.js`, `ship.js`),
   the fake gh, fake lane commands that append their name to a log file; lane runs are counted from the log. Temp
   folders with spaces and non-ASCII letters; each test stops its children.
2. A direct `devHead` call (exported by `dev-release.js`) passes a foreign certificate: the head, base or tree of
   another run. No test reaches the certificate through a file.
3. Tests-first (fail today, for the stated reason): rows J1-J5, A9, A10, A14. Regression guards (pass today,
   because today every case runs the full gate): the other attack rows. They stay, to fail if the narrowing ever
   widens.

## Test plan
Journeys (a narrowed second pass means the log shows each lane once plus the version lanes again):
- J1 (fails today: 6 runs, not 4). GitHub fallback, dev channel, lanes a, b, fallback `all`: second pass runs only
  `all`; log 3 + 1; merge completes; the narrowed line printed.
- J2 (fails today: `v` runs once, no second). A lane `v` listing package.json and reading `version`: it runs again
  on the bumped number (its test prints the version it read; the second is the Version commit's); others once.
- J3 Local route (`ci: local`), same lane `v` with a run counter: `v` runs twice (no reuse, no cache), the other
  lanes once and carried; one checks.json entry for V, `complete`, `lanes` the full plan; fails today because `v`
  is reused from the first run (its key blanks versions): counter 1, not 2.
- J4 Local route, a file-less lane and a forced lane (config change in the PR) cannot be carried: the entry is
  `complete:false`; `Status.reusable(V, fullLanes)` null; `greenAt` at V none (fails today: complete true, lanes
  all).
- J5 Zero lanes and checks.json: no lane lists the files, no fallback: the full gate runs (no zero-lane save); no
  entry is `complete` with an empty `lanes`.
- J6 Behind: the branch is behind main by a clean commit: first gate on the temp merge, V on M (`upToDate`): tree
  shas equal, narrowed, merge completes (fails today: full twice).
- J7 Behind, the two merge trees differ (a fixture where `merge-tree` gives another tree with the swapped order, or
  a stub of `upToDate`'s tree): full gate, reason `tree differs`.
- J8 Train: one gate for the group; `localGate` never given `narrow`.
- J9 The first gate red: `devHead` never reached, no `narrow`. Two merges in one process: no shared certificate.
- J10 A lane that edits a tracked file during the first gate: no certificate, the full gate twice.
- J11 The narrowed pass: audit red and lint red each stop the merge; a red narrowed lane stops it, nothing pushed,
  recorded as `redGate` today; an unapproved lane still refuses; a `cache:true` lane really runs; the narrowed run
  returns no certificate (a third commit is not narrowed).

Attacks (each expects the full gate, every lane twice, and the reason line):
- A1 V also changes a source file; A2 also `trickster.config.json`; A3 also `.gitattributes`; A4 a rename.
- A5 two parents that are not {head, base} (a merge of another branch); A6 a version file mode 100755; A7
  package.json a symlink (120000); A8 JSON other than `version` differs; a BOM; CRLF or key order only (the
  expected result is written in the test: equal after parse, narrowed).
- A9 a gitlink at a version path and at a third path with `diff.ignoreSubmodules=all` set: full gate (fails today
  for `parentGreen`; the new `--ignore-submodules=none` shows it).
- A10 the base moved between the runs (a push to origin/main after the first gate), and moved during the first gate
  (the ref advanced by another fetch): full, `base moved`.
- A11 a foreign certificate to `devHead`: head not P; base other; tree other.
- A12 a version string not of the dev form; dev form but not `versionCommit`'s; the two files carry different
  versions; one version file only (narrows, `<n>` is 1 in the line).
- A13 the PR head pushed between the gates: `head moved`, nothing pushed.
- A14 a retry after a death between the runs: a new process, first gate full, then narrowed.

## Status
Written 06-12 with spec review round 1. Failing rows are verified failing in the tests-first commit.
