# Remote refs: origin's branch, never a tag of its name (#389, bug fix)

## Problem

git resolves `origin/<base>` to a tag named `origin/<base>` before the remote-tracking branch (`refs/tags/` comes
before `refs/remotes/`). A pushed tag of that name can then supply what the merge gate trusts or be what a green
train builds on and tags against. Found in #377's security round 2 (30-11), high, on main.

## Spec values

Owner Q&A 01-12, logged on #389:

- One shared helper names the remote-tracking branch in full: `scripts/lib/branches.js` exports
  `remoteBase(base)` → `"refs/remotes/origin/<base>"`. Every site uses it: `scripts/ship/train.js` (the group's base,
  the tag's tree check), `scripts/ship/merge-gate.js` (behind check, temp merge, its parent; also the base's
  baselines and the audit's base commit), `scripts/checks/feature-tests.js` `baseRef`, `scripts/lanes/plan.js`
  `mergeBase`, `scripts/ship/dev-release.js` `devHead`, `scripts/ship/base.js` `syncBase`.
- A tag regression test per site: a repo where a tag named `origin/<base>` exists and points elsewhere; the site
  uses the branch.
- `trickster doctor` warns when a tag has the same name as the base branch or `origin/<base>`: it names the tag and
  says "a tag shadows the base branch; delete or rename it". The warning does not change the exit code.

## Test plan

- Unit (`test/remote-refs.test.js`): `remoteBase`; `mergeBase`, `baseRef` and `syncBase` with a tag `origin/main`
  elsewhere; `doctor` warns about a tag `origin/main` and a tag `main`, and names no tag otherwise.
- Merge gate (`test/ship-merge-fixes.test.js`): a PR behind the base, a tag `origin/main` on a commit breaking lane
  A: the temp merge uses the branch, the PR merges.
- Dev merge (`test/dev-pin-merge.test.js`): a tag `origin/main` conflicting with the PR: merged and tagged.
- Train (`test/journeys/merge-train.test.js`): a tag `origin/main` conflicting with PR 1: the train merges it; on the
  dev channel it is also tagged `v<version>` (the tree check reads the branch).

## Status

Built: `remoteBase(base)` is shared by the listed Git callers, including traps, orchestration and the spec reader.
Local fallbacks in lane planning and the tests-first check use `refs/heads/<base>`. Tests first: `14849a8` (10 failures
verified before implementation). The base-config reader in `scripts/ship/context.js` belongs to #377 and is unchanged.
