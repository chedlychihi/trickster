<!-- template: spec -->
# Bug spec: the tests-written fact is per branch, docs-only branches are exempt (story #353)

Bug: the card brief and the tests-first gate read a story's newest tests-written fact whatever its branch, so a later
  part or fix round on a new branch got the old branch's fact (#342); and a branch with docs only was refused
  ("missing tests-written fact") though it has no code to test.
Who: the owner and the agents shipping a story over more than one branch.

## Spec values

- Owner Q&A 01-12 (on #353's log). A tests-written fact carries its branch (`data.branch`, as today).
- Per branch: `story card brief`, `story card save`, `checkFeatureTests` (`inspectFeatureTests` passes the story's
  branch) and `merge`'s `ready()` (the PR's `headRefName`) read the newest tests-written fact OF THE BRANCH shipped. A
  story whose only facts are of other branches is "missing tests-written fact" for this branch. A story with no branch
  link keeps reading its newest fact.
- Still required of the fact: its commit is a qualifying "Tests first:" commit on this branch; a fact naming this
  branch whose commit is on another branch, or naming another branch, never qualifies.
- Docs-only exemption: a branch is exempt from tests-first, like a test-only one, when every file of every one of its
  own commits is under `docs/` and is not a code file (`isCodeFile`: a `docs/` path under `runtime.paths`,
  `runtime.protected` or `runtime.scanRoots` is code, compared without letter case). Every commit counts: code added and
  later reverted keeps the branch non-exempt. A base-sync merge counts through its own files only (the base's code
  arriving by a sync is not the branch's code). Config files, README and other root files are not docs. The exempt
  branch is still reviewed. `merge`'s `ready()` applies the same rule at the PR head.

## Test plan

- `test/tests-first-test-only.test.js` (lane `unit`): the fact of another branch is missing; a forged branch or commit
  does not qualify; docs-only exempt (with a sync); attacks refused (revert, a sync's own code, a runtime `docs/gen/`
  file, `DOCS/` letter case, config beside docs); real git over `inspectFeatureTests`. One old line rewritten:
  "markdown only" (`docs/x.md`) became "root markdown only" (`README.md`), still refused.
- `test/phase4-tests-first.test.js`: brief and card save refuse a fact of another branch; the newest fact of this
  branch wins.
- `test/ship-merge-test-only-train.test.js`: a docs-only PR merges without a fact; a code PR with another branch's
  fact stays open.
- Not decided here: a branch mixing test files and docs files only (neither rule alone covers it; refused).

## Status

spec 01-12, owner Q&A on #353. tests first: this branch's first commit.
