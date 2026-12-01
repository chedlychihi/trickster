# Hook timeouts: a safety hook that times out lets the action through unchecked (#410)

## Spec

Bug fix. Under load (a merge train and 5 agents), Claude Code printed "A hook didn't answer in time" three times and ran the action unchecked.
- `hooks/hooks.json` runs one combined `shell-gates` hook for Bash|PowerShell PreToolUse (pr-format, no-python, shell-traps and git-flags in one node start, first refusal wins, their messages kept); every safety (PreToolUse) hook has a 60 s timeout; story-state and known-errors stay 10 s (not gates). The git hooks stay the backstop.
- A reviewer's APPROVED verdict with a full sha that matches the story's PR head writes the `approved` fact also after the story reached Waiting merge, even when the local branch moved on; a short sha prints a visible refusal line (the full sha is needed) on the stop hook's stderr.
- Tests: test/hook-timeouts.test.js, test/journeys/hook-timeouts-verdict.test.js.
