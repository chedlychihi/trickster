# Shipping and merging get simpler (#1483)

Spec: `docs/specs/ship-simpler.md`.

- The merge train is gone, on both routes: `merge --train`, `merge.trainMax`, `trainWaitMinutes`, `trainRebuilds` and the value `train` of `proof` and `work.awayMerge`. PRs merge one at a time.
- `trickster update` removes these keys from the config and a clone's settings, with one notice per key; they are also dropped whenever the config is read.
- A leftover `trickster-train/*` PR is still never merged by hand.
