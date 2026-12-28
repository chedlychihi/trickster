# Shipping and merging get simpler (#1483)

Spec: `docs/specs/ship-simpler.md`.

- The merge train is gone, on both routes: `merge --train`, `merge.trainMax`, `trainWaitMinutes`, `trainRebuilds` and the value `train` of `proof`. PRs merge one at a time.
- `trickster update` removes these keys from the config and a clone's settings, with one notice per key; they are also dropped whenever the config is read.
- `work.awayMerge` is gone: merging while away follows the `autoMerge` switch alone, also where it was `none` or `train`.
- A leftover `trickster-train/*` PR is still never merged by hand.
