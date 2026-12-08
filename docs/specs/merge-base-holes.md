<!-- template: spec v3 -->
# Bug spec: merge gate base holes (#671)

Bug: code written before its tests, or never scanned for secrets, can reach the configured base through another base
branch: `merge` trusts that a tests-written fact exists, judges a PR into any branch by that branch's own config, and
`ship --base` scans only what is new over the branch it names.
Who: the owner of a repository whose agents ship and merge.

## Spec values

1. `merge <pr>` and `merge --train` check tests-first again (`checkFeatureTests`) for a story that needs tests: the
   commits of the PR's fetched head (never a local branch) since `origin/<the PR's base>`, with that base's config,
   against the story's tests-written fact of the PR's branch. Code before the first "Tests first:" commit, or a fact
   whose commit is not such a commit of this head, refuses. Test-only and docs-only PRs stay exempt.
2. Owner 08-12: `merge <pr>` refuses a PR into any branch but the configured base or live branch, before any gate or
   wait, naming the PR's base. `merge --train` takes the configured base's PRs only. Both read `branches.base` and
   `branches.live` from origin's config as the main checkout names it, never from the checkout they run in and never
   from the PR's base.
3. `ship --base <branch>` that is neither the configured base nor live (read as in 2) scans for secrets every line the
   branch adds over `origin/<configured base>`, so a parent branch's commits are scanned too. A hit stops the ship,
   nothing pushed.
4. `--base @{-1}`, `origin/main`, `refs/heads/main`: closed already, no change. `ship` stops at "base branch not
   found" with nothing pushed, and `check` takes no `--base`.

Reuse: `checkFeatureTests`, `branchCommits`, `exempt` and the fetched PR head of `testOnlyAtHead`; `scanText`.

## Touches

`scripts/ship/merge.js`, `train.js`, `context.js`, `scripts/checks/cheap-gates.js`.

Old tests: `test/journeys/story.test.js` "merge refuses missing tests fact and UI Look OK" rewritten (its fact named a
commit that does not exist; now a real "Tests first:" commit, checking the same refusals), and
`test/journeys/import.test.js` "import 3: actual merge gate" likewise (setup in `test/helpers/import.js`). All others kept.

## Alternatives and non-goals

- Refuse `ship --base <other>` too: the owner's rule is for merge and the train; a stacked PR may still be opened.
- Not covered: a secret added and removed again inside the branch's history; a main checkout whose own config was
  edited by hand to name another base; a PR retargeted between the train's last read and its merge.

## Design probe

Uncovered: a stacked PR can no longer be merged by trickster into its parent; retarget it to the base first.
General form: one reader of the trusted base and live names, used by merge, the train and ship's secret scan.
Wins: a fact from a narrower base, or a retargeted PR, no longer passes the gate.
Cost: one more git read of the PR head per merge; a rebased branch needs a fresh tests-written fact.
Changeability: the allowed bases are the two config keys; the next allowed one is added in that reader.

## Rollout

No config or state change.

## Contract

Nothing reaches the configured base or live branch through `merge` without tests-first counted at the head it merges;
no other branch is merged into.

Threat model: a sloppy agent. Bug classes: a gate reading its base from the branch it judges; a fact trusted without
its commits; a scan narrowed by an argument.

## Test plan

- `test/phase5b-merge.test.js`: code before the tests commit is refused though the fact exists; a PR head without the
  fact's commit is refused though the local branch holds it; a PR into another branch is refused (checkout's and that
  branch's config both naming it), the same PR into the live branch merges.
- `test/journeys/merge-train.test.js`: a train from a checkout naming another base merges the configured base's PR
  and leaves the other.
- `test/ship-gates.test.js`: `ship --base <parent>` stops on a secret in the parent's commit, nothing pushed.

## Status

Owner 08-12: base rule decided. Tests first: the commit "Tests first: #671 merge gate base holes (failing)".
