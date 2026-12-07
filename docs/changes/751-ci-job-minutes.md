The generated CI workflow's job time limit is a setting, `prGate.ciJobMinutes` (5 to 120, default 30), not the literal 15
minutes that cancelled a long `unit` lane (#751). `trickster update --workflow` writes it; the merge gate compares the
workflow against the value of the base's config (or the old 15 minutes), and of the PR's own config for a PR that changes both.
