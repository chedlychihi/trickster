- `trickster audit` reads how a project with its own workflow works today (agents, hooks, rules, plan files, checks, CI, open pull requests, secrets as `file:line: rule`) and changes nothing; `--plan` checks a take over plan, `--stories` makes its stories once, `--check` proves that nothing went without a row. Skill `setup` follows `takeover.md`. A commit on a branch from before the setup merge is refused with the way out, and git hooks an install switched off (husky) are chained again at session start (#1212).

`/trickster:settings` is new: the settings profile has its own command.
Setup asks the same questions the first time, from the same place.
