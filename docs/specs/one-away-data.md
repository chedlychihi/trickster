<!-- template: spec -->
# One Away: what stays, and the old tests

Side file of `one-away.md` (#1491); no spec of its own.

## What you can still do

Test names are the files as they are today or the new ones of the Test plan.

| You can | Test that stays |
|---|---|
| leave with one sentence, or "night run until HH:MM" | `test/unit/away-phrases.test.js` (new) |
| have only your own message start it | `test/unit/switches-from-chat-guards.test.js`, moved to `away.json` |
| set a weekly stop in the start sentence | `test/unit/usage-limits.test.js` |
| have the open points asked before you leave | `test/lib/unattended-prep.test.js` |
| have reviewed, green work merged while gone | `test/merge/night-run.test.js`, `test/merge/away-merge.test.js` |
| keep config and workflow changes for yourself | `test/merge/settings-wait.test.js` |
| keep lane approval and your dashboard untouched | `test/lib/switch-part-d-away.test.js` |
| see a short table while it runs | `test/story/night-status.test.js` |
| get the recap and questions when back | `test/story/away-return.test.js`, `test/lib/night-over-questions.test.js` |
| see which stories fit before a night | `test/story/ready-list-night.test.js`, `test/story/night-sized.test.js` |
| clear the open points when you say you are leaving | `test/unit/away-phrases.test.js` (new) |
| keep working while you game | `test/codex/codex-away-priority.test.js` |

## Old tests

Found by search for the removed names; each was not read in full.

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/lib/one-away-mode.test.js`, `test/lib/attended-away-rules.test.js`, `test/unit/attended-away.test.js` | update | one state file; 24 h and mode keys cases drop | A, C |
| `test/lib/night-stays-normal.test.js` | drop | there is one profile | A |
| `test/unit/work-profiles.test.js`, `test/unit/work-owner-terminal.test.js` | update | `night` and `--away` cases drop | A, C |
| `test/unit/typed-setting-chat.test.js`, `test/unit/typed-setting-base.test.js` | update | typed `work` line drops; hold names Away | A |
| `test/lib/switch-part-d-away.test.js`, `test/lib/switch-part-d-errors.test.js`, `test/lib/switch-part-d-log.test.js` | update | time up keeps Away on | B |
| `test/merge/auto-merge-switch.test.js`, `test/merge/away-merge.test.js`, `test/merge/night-run.test.js` | update | value 8: risky merges with auto merge alone; `riskyMerge` cases drop | B |
| `test/lib/night-run-rules.test.js`, `test/story/ready-list-night.test.js`, `test/story/next-start.test.js` | update | Away in place of the switch | B |
| `test/unit/ask-gate.test.js`, `test/unit/local-gate-switch-registry.test.js` | update | two switch rows gone | A, B |
| `test/lib/night-start.test.js`, `test/lib/night-over-questions.test.js` | merge | into `test/lib/unattended-prep.test.js` and the "back" case | D |
| `test/unit/switch-chat-words.test.js`, `test/unit/switches-from-chat.test.js` | update | new phrases | D |
| `test/story/night-status.test.js`, `test/unit/menu-section.test.js` | update | `--away`, new words | E |
| other files naming `nightRun`, `riskyMerge` or `work --away` | update | set Away through the shared helper (`test/helpers/switch.js`) | B |
