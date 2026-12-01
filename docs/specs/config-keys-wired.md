<!-- template: spec -->
# Bug spec: config keys the code ignores (story #318)

Bug: two documented config keys do not do what the docs promise.
Cause 1: `modes.awayPriority` is validated and documented (`skills/orchestrate/modes.md`, attended-away spec),
  but `scripts/lib/priority.js` `lowerPriority` has no caller: no agent work starts below normal in Away.
Cause 2: `codex.timeoutMinutes` is read by `scripts/codex/settings.js` (default was 15, now 45) and reaches the Codex job through
  `scripts/codex/jobs.js` (since #229). The remaining literal 15 is the lane default in `scripts/lanes/runner.js`
  (`lane.timeoutMinutes ?? 15`, a lane's own key, set per lane): it stays, as the spec's lane default.
Who: the owner, in Away, with a game or the browser open.

## Spec values

- Owner Q&A 29-11 (1 round): wire both keys.
- `codex.timeoutMinutes`: > 0, <= 1440, default 45; `--timeout-minutes` wins, else the key, else 45. One reader
  (`settings.js`), so `jobs.js` and `cli.js` carry no number of their own. No config change, no migration.
- Codex timeout (#422, owner 01-12): with no flag and no key the default is 45 minutes (was 15); the flag and the key stay.
- `modes.awayPriority` (`below-normal` default, `normal`): in Away, the Codex job's process starts through
  `lowerPriority` (right after spawn; the job's children inherit it). `normal` leaves it alone. Outside Away: normal.
- Check, ship and merge lanes never lower their priority, whatever the mode or key (#281).
- A new key's schema goes in its own small file if `config.js` would pass 260 lines; none is needed here.

## Test plan

- `test/codex-away-priority.test.js` (lane `codex`; fake Codex node script, temp folders with spaces and non-ASCII):
  Away default: the job's process reports below-normal; Away with `awayPriority: "normal"`: normal; not in Away: normal.
- Lanes at normal in Away: `test/attended-away-rules.test.js` (exists). Codex timeout from config:
  `test/phase7-codex.test.js` (exists, #229).

## Status

spec 29-11, owner Q&A 1 round; tests first: 45a323c; built 29-11.
