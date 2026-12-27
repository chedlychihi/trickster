<!-- template: spec -->
# Light and Turbo merge into Normal: counting, refusals, migration, places, old tests

Belongs to `light-one-builder.md`.

## Spec values
In `light-one-builder.md`.

## Counting the places
| Start | Place | Rule |
|---|---|---|
| `trickster:builder`, first build or fix round | builder | counts while its entry is live (as today: 30 minutes without a sign frees it) |
| `trickster:ci-fixer` | builder | counts, never refused by the places; still one per story (as today). With 1 builder it takes the only place |
| A resumed agent, or a message to one | builder | never refused, but counts (as today) |
| A Codex run | Codex | one running job per project; running while its `runnerPid` lives (`pidAlive`, `scripts/lib/parent-watch.js`) and it is younger than its timeout plus 10 minutes. `codex/jobs.js:run` keeps its own exact check (`runs`: pid and start time). Collect and a Codex review take no place |
| test-writer, reviewers, pr-shipper, spec agents (#1415's preparing agent too) | none | their own numbers, as today |

- A builder start passes while builder places in use are below `builders`. Cloud agents count nowhere, as today.
- Checked first, for any card: this story's own job runs, or is `done` and not collected. Nobody takes the story (Refusals).
- The card rule is for the first build only: a story with a `built` fact, or an `agent-started` fact of role `builder` newer than the card's save, goes to a builder.
- Codex can take a story: first build; Codex on; no Codex job running; and no job of this story and no `codex-refused` newer than the card's save. So a crashed job of this story leaves it to a builder.
- A job saves its `timeoutMinutes` (new field: `--timeout-minutes` can raise it); a job without it uses `codex.timeoutMinutes`, else 45.
- The card rule and the own-job check (value 12) come before the count, also when a builder place is free.
- A refused start saves no job today (`codex/jobs.js:run` throws). For value 12's four cases it now records `codex-refused` on the story.
- A new card save ends it: the fact counts only when newer than the card's `at`. `codex-red` is not reused (it shows `check red`).
- A builder place frees by value 14's earliest time. `quietMinutes` 0 reads as 10, as today.
- A job is saved only after its clone (`codex/jobs.js:run`): until then a second card saved for Codex is still sent to Codex, and that run is refused by `codex.lock` (not tried).

## Who takes this card
One function, in `hooks/agent-slots.js`, asked by the start hook, `can-start`, the call line (`steps-plan.js:textOf`, row `card-saved`) and the idle line.

| Card | Answer |
|---|---|
| Any, this story's job running or not collected | nobody; the line says wait, or collect |
| Any, not a first build | a builder |
| `--for codex`, Codex can take it | `trickster codex run <id>`; a builder start is refused |
| `--for codex`, still needs its `tests-written` fact | the line names the test-writer |
| `--for codex`, Codex cannot take it | a builder |
| `--for builder` | a builder, never `codex run` |
| `--for either` | a builder (`codex run` is allowed); with Codex free, the note `Codex could take this`; builder places full and Codex free: the line `trickster codex run <id>` |

Choosing `--for`: with Codex on and free, the conversation saves the next card, then asks `trickster codex kind <id>` (it reads the saved card). On `takes`, it saves that card `--for codex`.

## Refusals
| When | Line |
|---|---|
| A builder start, this story's job runs | `#<id> is being built by Codex: wait for it.` |
| A builder start, this story's job is not collected | `#<id> has a Codex job to collect: trickster codex collect <id>.` |
| A card saved `--for codex` and Codex can take it | `#<id> is saved for Codex and Codex is free: trickster codex run <id>.` |
| All builder places are taken | `<n> builder places are taken: <job> (no sign for <m> min; free at <hh:mm> if it stays silent). Start it when one is done.` |
| `builders` 0 | today's line, unchanged |
| A second Codex job | today's line, unchanged |
| A clone turns Codex on where the project says off | `Codex is off for this project: its config turns it on (codex.enabled).` |

- Any other card that passes while Codex is free gets the note `Codex could take this`.
- The idle line adds `Idle slot: #<id> is ready for Codex` when Codex is free and a ready story's card is saved for Codex.

## Migration
Format 26. The config step changes `trickster.config.json`; the state step changes this clone's saved settings and never throws.

| Config before (`work.default`) | `work.profiles.normal` after |
|---|---|
| none, or `normal` | unchanged |
| `light` | `light`'s own settings, plus `builders` 1 and `pcBusy` true where it saved none; its `heavy` and `priority` are left out (PC busy says them) |
| `turbo` | `turbo`'s own settings, plus `builders` 3 where it saved none |

- With `light` or `turbo` in use, the old `normal` settings are dropped. A `light.builders` 0 that was saved stays 0.
- `work.default` and both profiles are removed. Every dropped setting is one line in the update's message: name and value.
- Formats before 14 still pass through format 14, which writes the old names; 26 then merges them.

| Clone before (`trickster.work`, else `trickster.mode`) | After |
|---|---|
| nothing saved | its settings of the project's old default profile move to `normal` |
| `light` or `turbo` | the key is removed; that profile's saved settings move to `normal`; `builders` (1 or 3) and, for `light`, `pcBusy` are saved in the clone where the project says otherwise |
| `normal`, in a project on Light or Turbo | the key is removed; its `normal` settings stay; `builders` 2 and `pcBusy` false are saved where it saved none |
| `night`, or a night run on | that state is unchanged; its `light` and `turbo` settings are dropped and named |

- A clone that pulls a config a colleague already migrated: the old default is gone, so only `light` or `turbo` in `trickster.work` can be told apart; a saved `normal` gets the project's numbers.
- A clone whose state step has not run: `light` or `turbo` in `trickster.work` reads as `normal`, and `trickster doctor` names it.

## Per place
The numbers live once, in `DEFAULTS`. The sentence on the places lives in `skills/orchestrate/modes.md`; other texts do not repeat it.

| Place | Becomes | Part |
|---|---|---|
| `hooks/agent-slots.js` | counts builder and ci-fixer together; the card rule; the free times; "who takes this card" | 1 |
| `hooks/start-list.js:canStart`, `story/steps-plan.js:textOf` | ask the same function | 1 |
| `story/facts.js` | kind `codex-refused` | 1 |
| `codex/jobs.js:run` | records `codex-refused` (value 12's four); saves `timeoutMinutes` on the job | 1 |
| `story/planner.js:idleLines`, `story/orchestrate.js:202` | the same count as the start; no Away cap at 1 | 1 |
| `ship/ship.js` | records `built` for a head `hotfixOf` accepts that has none | 1 |
| `lib/config-work.js` | `NAMES` is `normal`, `night`; `pcBusy`; no `default` | 2 |
| `lib/workflow-mode.js` | `profileName` gives `normal` or `night`; `profileOf` applies PC busy and works out `stories`; the shortcuts | 2 |
| `lib/config.js`, `lib/migrations.js`, `lib/migrations-26.js` (new) | format 26; `MODES` without Light and Turbo | 2 |
| `lib/heavy-slot.js:95`, `lib/machine.js:27`, `codex/jobs.js:112` | read PC busy through the profile, not the name Light | 2 |
| `codex/collect.js`, `lanes/check.js`, `lanes/why.js`, `ship/merge-gate.js`, `ship/ship.js` | pass the profile's limit, not the mode's name | 2 |
| `lib/settings.js`, `codex/settings.js` | `work.pcBusy`; `codex.enabled` for a clone, off only | 2 |
| `work/cli.js`, `bin/trickster.js:64` | the shortcuts; help text | 2 |
| `story/one-list.js:storyCap`, `story/needs-you.js:63` | `stories` from the profile | 2 |
| `settings/ready-table.js`, `ready-list.js`, `ready.js` | Careful and Fast write to `normal` (Fast: 3 builders); the `pace` question writes only `builders`; no "also in" rows but Night's | 2 |
| `hooks/built-gate.js:47` | no Light exception for the After picture | 2 |
| `checks/tool-facts.js:9` | records only where `builders` is 0 | 2 |
| `checks/cheap-gates.js:31`, `story/watch-results.js:133`, `ship/auto-ship.js`, `codex/review.js:48`, `codex/kinds.js:8`, `dashboard/launch.js:92`, `hooks/chat-titles.js:46`, `hooks/welcome.js:108,128` | no Light or Turbo by name; the session start names PC busy while it is on | 2 |
| `lib/cost.js:141`, `lib/runs.js:46` | still read old records that say Light or Turbo | 2 |
| `story/workflow-map-events.js`, `workflow-map-kinds.js` | the profile lines | 2 |
| `trickster.config.json` | format 26; `light` goes | 2 |
| `skills/orchestrate/job-card.md` | the one home of: Codex on and free, kind `takes`, save `--for codex` | 2 |
| `skills/orchestrate/modes.md` | the model in one place; no Light or Turbo section; the hotfix rule; PC busy; shorter than today | 2 |
| `skills/orchestrate/SKILL.md`, `notice.md`, `plan.md` | no Light exception, no number | 2 |
| `skills/where`, `feature-build:52`, `ship-a-branch:9`, `ci-failure:45`, `codex`, `docs/rules/team-playbook.md:54`, `docs/features/switches.md:18`, `rules/no-shortcuts.md:52`, `CLAUDE.md:63` | no "outside Light", no "main conversation builds" | 2 |
| `rules/feature-spec.md:47,92` | "Where no builder agent runs ..."; no net growth | 2 |
| `docs/specs/work-profiles.md`, `agents-per-profile.md` values 5 and 6, `spec-ready.md:84` | one line each: replaced by this spec | 2 |
| `docs/changes/1078-light-one-builder.md` | new change note | 2 |

- Same word, other thing, unchanged: `check --light`, light and dark colours, `prGate.profiles`, a card's path "light" (`route.js`, `cli-cards.js`).
- Running agents finish; a new number applies to the next start.

## Files and callers
- `workflow-mode.js:profileOf` → agent-slots, codex jobs and kinds, orchestrate, auto-ship, open-steps, machine.
- `workflow-mode.js:currentMode` → the callers of `heavy-slot.js:acquireHeavy` named in Per place.
- `agent-slots.js:take` ← `hooks/agents-status.js`; `wouldTake`, `placeFor` ← `start-list.js:canStart`, `steps-plan.js`.
- `steps-plan.js:textOf` ← `callLines` (`trickster next`, session start).
- `tool-facts.js` ← `lanes/check.js` (which ship runs); `codex/jobs.js:run` ← `codex/cli.js`.
- Migration steps ← `install/update.js` (config and state) and `config.js` (config only, in memory).

## Test plan
Read, not run. The test-writer adds every other test that names Light or Turbo (about 70 files, by `git grep`).

| Test file | Do | What | Part |
|---|---|---|---|
| `test/story/codex-place.test.js`, `test/ship/hotfix.test.js` | keep | failing tests already on this branch; Light in their setup becomes 1 builder | 1 |
| `test/unit/agents-per-profile.test.js`, `test/story/agents-per-profile.test.js` | update | places and lines; Light's cases become 1 builder | 1, 2 |
| `test/story/start-list.test.js` | update | the pinned `builder runs: #2` line | 1 |
| `test/story/story-list-safety-rules.test.js` | update | the idle lines pinned for Light 0 and Away 1 | 1, 2 |
| `test/unit/work-profiles.test.js`, `test/unit/work-profiles-cap.test.js`, `test/lib/phase2-config.test.js` | update | two profiles; the defaults table | 2 |
| `test/lib/heavy-slot*.test.js` | update | the limit comes from PC busy | 2 |
| `test/lib/ready-sets.test.js`, `test/install/setup-asks.test.js` | update | the sets write to `normal` | 2 |
| `test/story/spec-ready-light.test.js` | update | a gap stops at 1 builder too; the warning stays for a saved `warn` | 2 |
| `test/story/story-facts-by-check.test.js` | update | its project sets `builders` 0 | 2 |
| `test/story/workflow-map.test.js`, `test/unit/workflow-map-events.test.js`, `test/unit/workflow-self-fixes.test.js`, `test/ship/next-step-local.test.js` | update | names and lines on Light | 2 |
| `test/codex/codex-job-kinds.test.js`, `test/ship/ship-gates.test.js`, `test/story/review-release.test.js` | keep | run them: a start or ship default may read differently | 1, 2 |

## Status
In `light-one-builder.md`.
