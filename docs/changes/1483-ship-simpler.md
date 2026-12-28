# Shipping and merging get simpler (#1483)

- Story branches are gone, with their setting (`--story-branch`) and guard; `update` removes their two deny rules. A branch on GitHub is deleted only when the base or live branch holds all its commits, `story/` or not.

- The proof choice per work mode is gone (`prGate.profiles.<name>.proof`, `trickster profile --proof`): `prGate.ci` alone says what proves a PR.

- `trickster story catch-up` and the `merge` settings are gone: no branch is brought up to the base after a merge; the merge that needs it does it.

- A PR behind its base with a clean merge and no shared file now merges as it is, also where `merge.behindOk` was off; the switch `behindOk` is gone. Any other behind PR gets the base merged in only on a story's branch of this clone (#1232).

Spec: `docs/specs/ship-simpler.md`.

- The merge train is gone, on both routes: `merge --train`, `merge.trainMax`, `trainWaitMinutes`, `trainRebuilds` and the value `train` of `proof`. PRs merge one at a time.
- `trickster update` removes these keys from the config and a clone's settings, with one notice per key; they are also dropped whenever the config is read.
- `work.awayMerge` is gone: merging while away follows the `autoMerge` switch alone, also where it was `none` or `train`.
- A leftover `trickster-train/*` PR is still never merged by hand.
