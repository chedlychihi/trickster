This repo on the GitHub CI route (#672): `prGate.ci: "github"` with the generated `trickster-ci` workflow (`trickster check` on
Ubuntu and Windows on every PR, the full run nightly); a merge waits for `check (ubuntu-latest)`, the Windows run does not block
yet. The old `test.yml` (`npm test` on Ubuntu) is removed.
