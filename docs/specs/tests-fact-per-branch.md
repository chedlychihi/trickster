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
- Docs-only exemption: a branch is exempt from tests-first, like a test-only one, when it has at least one own
  (first-parent, non-merge) commit and every file of every such commit is under `docs/` (the folders `docs/` and
  `doc/`, any letter case) and is a document: only the extensions md, txt, rst, adoc, png, jpg, jpeg, gif, svg, webp
  and pdf, in a regular file of mode 100644, are docs. Everything else under `docs/` is code (`docs/conf.py`,
  `docs/x.sh`, `docs/build.cmd`, `docs/x.json`, `docs/Makefile`, an extensionless `docs/run`, a 100755 file), and a
  `docs/` path under `runtime.paths`, `runtime.protected` or `runtime.scanRoots` is code, compared without letter
  case. A symlink, submodule or any non-100644 entry is never docs. Every first-parent commit counts: code added and later
  reverted, or moved in by a rename from `src/x.js` to `docs/x.js`, keeps the branch non-exempt. A side branch's
  internal commits are not read: its net diff is what merges. A base-sync merge counts through its own files only.
  Config files, README and other root files are not docs; a branch of test files plus docs files is neither test-only
  nor docs-only and is refused. The exempt branch is still reviewed. `merge`'s `ready()` applies the same rule at the
  PR head.
- The net diff too (both exemptions, test-only included): a sync's own files are read against its other parent, which
  can be an old base commit, so a fake sync could roll base code back unseen. An exemption also requires the whole PR
  diff (merge-base of base and head, to head, no renames) to be docs-only or test-only by the same file rules; one net
  code file refuses it. `checkFeatureTests` takes it as `net` (the file list).
- Which branch the check reads: the check inspects the checked-out branch (`HEAD`); the fact lookup uses that
  branch's name (`ctx.branch`), passed as `inspectFeatureTests(root, store, story, { factBranch })`, never the
  literal "HEAD". A story with only another branch's fact is "missing tests-written fact" there too.

## Test plan

- `test/tests-first-test-only.test.js` (lane `unit`): the fact of another branch is missing; a forged branch or commit
  does not qualify; docs-only exempt (with a sync); attacks refused (revert, a sync's own code, a runtime `docs/gen/`
  file, `DOCS/` letter case, config beside docs, `docs/conf.py`, `docs/site/app.js`, `docs/x.sh`, test plus docs mix,
  no own commit); the net-diff rule (unit); real git over `inspectFeatureTests`: a fact per branch, a revert, a fake
  sync with an old base parent for the test-only and the docs-only exemptions, a symlink and a submodule under
  `docs/`, a rename into `docs/`, the checked-out branch (`factBranch`). One old line rewritten: "markdown only"
  (`docs/x.md`) became "root markdown only" (`README.md`), still refused.
- `test/phase4-tests-first.test.js`: brief and card save refuse a fact of another branch; the newest fact of this
  branch wins.
- `test/ship-merge-test-only-train.test.js`: a docs-only PR merges without a fact; a code PR with another branch's
  fact stays open.

## Status

spec 01-12, owner Q&A on #353; security round 1 folded in. tests first: this branch's first two commits. built: fact per branch, docs-only and test-only share branchExempt (net diff, fail closed).
