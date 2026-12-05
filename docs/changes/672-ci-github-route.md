This repo on the GitHub CI route (#672): `prGate.ci: "github"` with the generated `trickster-ci` workflow (`trickster check` on
Ubuntu and Windows on every PR, the full run nightly); a merge waits for `check (ubuntu-latest)`. Windows is not a gate yet: its
run is not waited for, a finished red run blocks, and a Windows-only regression can merge unseen (#673). The old `test.yml` stays
until a follow-up removes it.
