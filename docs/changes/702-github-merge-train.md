The merge train on the GitHub CI route (#702, Part 1, the run): `trickster merge --train` on `prGate.ci: "github"` builds the group's tip without a checkout,
pushes it to its own branch `trickster-train/<pid>-<8 hex>` (a lease that expects the ref absent) and opens one draft train PR; one `trickster-ci` run on that tip decides.
Green: one merge pinned to the tip, one Version commit and tag (dev channel), one `merged` fact per member (`via: "github-train"`); red: split in halves; a base or member that moved rebuilds
(at most `merge.trainRebuilds`, default 2, a run). A state file `train-github.json` marks a run's branch for the later recover (Part 2). `ready` now takes `approved` only at the PR's head
and refuses a `trickster-train/*` head. Spec: [github-merge-train](../specs/github-merge-train.md).
