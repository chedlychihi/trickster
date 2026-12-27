- `codex collect` takes a story branch that got commits after `codex run`, when both changed different files; every
  refusal says the way out, and `codex discard` prints where the job clone and report are now (#1283).
- `codex collect` takes one part of a story although a later part's tests are still red: they are printed by name and
  the build waits for you. An agent quiet for 30 minutes (`collectQuietMinutes`) no longer blocks it (#1283).
