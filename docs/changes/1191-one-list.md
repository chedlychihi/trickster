- The batch, the typed goal steps and `plan.json` are one ordered list with a line: `trickster story line` says how far the plan goes and `trickster story move` sets the order; no story below the line starts except a ship blocker, a hotfix and a story with its own open PR (#1191). The dashboard looks as before.

`/trickster:update` converts the list, counts it before and after and keeps the older copy. It raises the config format: commit `trickster.config.json` in a PR. Before going back to an older version, copy `<state>/stories.json` aside: an older version restores its copy without saving the newer list.

Gone, each printing the new command for one release: `story batch`, `story status step`, `story track order|move|remove|loose|keep|decline|first`, `story next-list`, `story plan`. Ideas no longer expire; `planSize`, `planOrder`, `prepareMinutes` and `findings.inboxDays` are still accepted.
