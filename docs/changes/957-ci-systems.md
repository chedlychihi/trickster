Linux and Windows can be switched on or off for each check on GitHub (`build`, `pr`, `main`, `nightly`) and for what a
merge waits for, without a PR: `trickster profile --ci pr=linux,windows`, back with `--ci default` (#957). Lasting
choice: `prGate.ciSystems`. Defaults equal what ran before. The generated workflow changes; take it in with
`trickster setup`, until then nothing about runs or merges changes.
