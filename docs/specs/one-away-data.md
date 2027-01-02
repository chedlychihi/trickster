<!-- template: spec -->
# One Away: what stays, and the old tests

Belongs to `one-away.md`.

## What you can still do

Test names are the files as they are today or the new ones of the Test plan.

| You can | Test that stays |
|---|---|
| leave with one sentence, or "night run until HH:MM" | `test/unit/away-phrases.test.js` (new) |
| have only your own message start it | `test/unit/switches-from-chat-guards.test.js`, moved to `away.json` |
| set a run's limit in the start sentence | `test/unit/usage-limits.test.js` (changed) |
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

**Old tests**:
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
| `test/unit/usage-limits.test.js` | update | the cap no longer stays; run limit | D |
| `test/merge/own-start.test.js` | update | own merge start while away | B |
| `test/story/night-status.test.js`, `test/unit/menu-section.test.js` | update | `--away`, new words | E |
| other files naming `nightRun`, `riskyMerge` or `work --away` | update | set Away through the shared helper (`test/helpers/switch.js`) | B |
| `test/codex/codex-away-priority.test.js`, `test/codex/codex-job-kinds.test.js`, `test/dashboard/dashboard-needs.test.js`, `test/dashboard/dashboard-speed-cache.test.js`, `test/dashboard/kept-inputs.test.js`, `test/helpers/typed-setting.js`, `test/install/merge-into-normal.test.js`, `test/install/setup-asks.test.js`, `test/install/setup-install-deny.test.js`, `test/lib/ready-sets.test.js`, `test/lib/session-settings-rules.test.js`, `test/lib/session-settings.test.js`, `test/lib/unattended-prep.test.js`, `test/merge/design-gate.test.js`, `test/merge/next-step-merge.test.js`, `test/merge/red-main.test.js`, `test/merge/settings-and-day-merge.test.js`, `test/story/agents-per-profile.test.js`, `test/story/card-gaps.test.js`, `test/story/fact-recording-profiles.test.js`, `test/story/moments.test.js`, `test/story/owner-verbs.test.js`, `test/story/short-path-caps.test.js`, `test/story/status.test.js`, `test/story/story-screens.test.js`, `test/story/ux-round-knob.test.js`, `test/story/workflow-map.test.js`, `test/unit/builder-end-check-hook-new.test.js`, `test/unit/chat-titles-journey.test.js`, `test/unit/git-starts-rules.test.js`, `test/unit/git-starts.test.js`, `test/unit/old-settings-out.test.js`, `test/unit/short-messages-hooks.test.js`, `test/unit/short-messages-setting.test.js`, `test/unit/spec-use-cases-card.test.js`, `test/unit/spec-use-cases.test.js`, `test/unit/typed-setting-base.test.js`, `test/unit/work-profiles-cap.test.js`, `test/unit/work-profiles-cleanup.test.js`, `test/unit/work-profiles-ready.test.js` | update | the gone names go; Away is set through the shared helper (`test/helpers/switch.js`) | B |

87 files under `test/` name one of the removed words or `"night"` (the critic's wide count); the rows above are the ones found to matter.

## Box words

Same place and look; `awayHours` is read from the setting.

| Today | New |
|---|---|
| "Start night" | "Away", puts `away` in the message box |
| "Night to {time}" | "Away to {time}"; after the time "Away: time is up" |
| "End night" | "End away", puts `stop away` |
| "Night status" | "Away status" |
| "Night starting…" | "Away starting…" |
| "Start a night run until 12:00?" | "Go away for {awayHours} h?" |
| "Claude asks again before risky merges.", "Merges ask again." | "Claude asks questions again." |

## Contract

- `workflow-mode.js`: `away(root, now)` → `null | { since, until, over, cap, why }`; `startAwayFromChat(root, { hours | until, cap })`; `endAwayFromChat(root)` → the start or `null`; `runLimit(root, used?)`. `currentMode` keeps `Away | Normal`.
- An unreadable or linked `away.json` reads as not away, with the reason printed, as `switches.json` does.
- End phrases are handled by `switch-chat.js` (only it may write), which prints the return text.
- The time-up line's once-only marker is `night-over.json`, keyed by `at`.
- Start line: `Away until HH:MM. Read plan usage, run trickster story orchestrate --limits --used <n> and --ready, start what is ready, ask nothing.`
- A start phrase while away answers `Away until HH:MM.`; with a cap: `cap not changed: say "back" first`.
- `trickster work` prints `away: on, until HH:MM`, `away: on, time was up at HH:MM` or `away: off`.
- Refusals name `"back"`: `Away is on: only you <merge|approve|restart>. Say "back".`
- `auto merge on` answers: `Risky PRs merge by themselves too.` Its ask sentence and the switch's text say the same.
- Leaving phrases, and now a whole message "I'm off", with Away off: `Send "away" (<awayHours> h) or "away until HH:MM".`, then the question of value 12 (nothing open: the line only). "going gaming" no longer triggers it.
- The block keeps its steps; `Then Away for up to <h> h` takes `awayHours`; its last question becomes the line above.
- `PREPARATION` (`ready-list.js`) is sent on a prepare request only.
- `story status --away`; `--night` stays as a second spelling (plugin and pinned copy may differ).
