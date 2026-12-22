<!-- template: spec v4 -->
# Night run stays Normal, not Away (#934)

Goal: a night run is the Normal profile, unattended until a clock time, with auto merge; the owner's phrase "night run until HH:MM" sets only the `nightRun` switch (its clock time) and starts no Away and no `night` profile. The night-as-Away path of #1072 is deleted, not extended (the owner asked to "simplify the design").
- Status line: `work: normal` (the clone's own profile), `away: off`, `night run: until 12:00` (the switch line, printed by `trickster work` and `trickster doctor`).
- Weekly cap: the one every mode already has, `modes.usageCap` (default 85, `notice.md` "Slots"); the night's own cap (`trickster.awayCap`, `work.profiles.night.weeklyCap`) is no longer read.
- Auto merge: the owner's typed "auto merge on" (a standing switch); with `nightRun` on, `--auto` also merges a green approved risky PR until the clock time, then it lapses by itself (`nightOn`). No start question "auto merge on?" any more.
- Holds and merge policy: the Away holds (`awayHold`: lane approval, dashboard restart, switch changes, a merge after away's time ran out) and `work.awayMerge` do not apply, because Away is off; the unattended conduct (proposals logged, no questions) is the rule text of the night run, while the switch is on.
- `modes.awayLengths` ("until morning") and `modes.morning` are unchanged: no config format change, no migration.

Targets: none (no screen change).

Owner decisions: 20-12 a night run is Normal mode unattended, not Away (stated 07-12, 14-12); 21-12 "simplify the design".

## Root cause
| Cause | Where |
|---|---|
| #1072 built night as Away: `startNight` sets profile `night` and starts Away until a time | `scripts/lib/night.js:10-16` |
| The owner's phrase takes that path and answers "night run: Away on, profile night" and asks "auto merge on?" and a cap | `scripts/hooks/switch-chat.js:23-26` |
| `trickster work night [HH:MM] --auto-merge --cap` is the same start, and `work --away <t> --auto-merge` answers the start | `scripts/work/cli.js:7,44,67,71-77,87` |
| The rule says "A night is a way into Away, a kind of Away (#1072)", the "night" / "until morning" entry ends in `trickster work night`, and lists a night's cap and answers | `skills/orchestrate/modes.md` ("A night is a way into Away", "Starting Away or a night asks two things", "or until the night's `until`", "a night's cap: `trickster.awayCap`", "from `night` the profile returns") |
| The `nightRun` switch's `looser` text says the phrase "also starts a night (Away, profile night)" | `scripts/lib/switches.js` row `nightRun` |
| The skill, session-end and the leaving hook offer "Away for 1 h / 3 h / 5 h / until morning" and "night" | `skills/orchestrate/SKILL.md:36-37`, `skills/session-end/SKILL.md:37`, `scripts/hooks/guided-collab.js:40`, `skills/orchestrate/batch.md:6`, `skills/orchestrate/notice.md` (a night's cap) |
| `rules/feature-spec.md:16` "Unattended (Away, night)" | product rule |
| The existing night tests and specs describe night as Away | `test/lib/night-run-rules.test.js` (header: "a night is Away with a longer timer and a weekly cap"), `test/merge/night-run.test.js`, `docs/specs/night-run.md`, `one-away-mode.md`, `work-profiles.md`, `attended-away.md`, `README.md` |

## Why delete, not extend
The `nightRun` switch already carries the clock time and lapses by itself (`nightOn`: the first HH:MM after it was set), and `--auto` already reads it (`scripts/ship/auto-merge.js`, `scripts/story/next.js`). Everything a night needs on top of Normal exists; the Away start only added a mode, a second timer, a cap and a question. Deleting is right. Kept on purpose: the `night` profile name and its config keys (removing them is a config format change and a migration; the keys stay accepted and unread), and legacy `trickster.mode night` (reads as Away until the next morning: `attended-away.test.js`, `one-away-mode.test.js` value 7). A later story may remove the keys with a migration step.

## Use cases
- Owner types "night run until 12:00": `nightRun` set to 12:00 only; reply is the switch line; profile and away unchanged → Spec value 1
- Owner types "night run off": the switch clears as today → Spec value 2
- Owner types "auto merge on" (before or after): auto merge on; a risky PR merges only while `nightRun` is on, never after its time → Spec value 3
- Typed `trickster work night` by hand: sets the profile `night` and nothing else; no Away, no question, no `--auto-merge` / `--cap` flags → Spec value 4
- Owner says "night" or "until morning" at the block: the plan is offered as a night run (a clock time, default `modes.morning`) or as Away; both wordings in one question → Spec value 5
- A clone with its own work profile (turbo, light): the night run keeps it, never replaces it → Spec value 6
- The clock time passes: the switch lapses, the merge rule for risky PRs returns to day, nothing to end or return from → Spec value 7
- "away", "brb", "gaming": Away as today with its holds → Spec value 8

## User journeys
First and daily:
- "night run until 12:00" then "auto merge on": status shows work normal, away off, night run until 12:00, auto merge on; a green approved risky PR merges by `--auto`. → test: night-stays-normal
- The reply to the phrase has no "Away on", no "profile night", no question. → test: night-stays-normal
Failure and recovery:
- After the clock time a risky PR waits again; the switch line reads `night run: off (lapsed at 12:00)`. → test: night-stays-normal
- A config or workflow PR still waits at night. → test: night-stays-normal
Another person or machine:
- A clone on profile `turbo`: after the phrase it is still `turbo`. → test: night-stays-normal
Leaving and off:
- Plain Away still holds as today, and legacy `trickster.mode night` still reads as Away. → test: night-stays-normal
- "night run off" clears the switch. → test: night-stays-normal

## Behaviour
| Rule | What |
|---|---|
| R1 | `switch-chat.js` takes no night branch: "night run until HH:MM" goes through `changeFromChat` like every switch; `night.js` is deleted |
| R2 | `work/cli.js`: no `--auto-merge`, no `--cap`, no HH:MM argument; `night` is an ordinary profile name; `trickster work` also prints the `nightRun` switch line when it is on |
| R3 | Code left without a caller after R1-R2 is deleted (grep first: `WM.tuneAway` cap, `awayCap`); `awayOk` on `autoMerge` and `nightRun` stays (plain Away) |
| R4 | `modes.md`: a **Night run** entry (Normal profile, unattended rules, `nightRun` + `autoMerge`, the clock time, lapses by itself, no Away) and the **Away** entry without night; one shared unattended list; the cap is `modes.usageCap` |
| R5 | One block question in `SKILL.md`, `session-end/SKILL.md` and `guided-collab.js`: "Night run until <clock> / Away for 1 h / 3 h / 5 h"; `rules/feature-spec.md:16` reads "night run or Away"; `batch.md:6`, `notice.md`, the `looser` text and `README.md` follow |
| R6 | `ship/auto-merge.js`: the risky refusal for a subagent no longer asks whether Away is on, only whether the night run is on; everything else there stays |
| R7 | `merge` and `merge --train` read who runs them once, at their start, and the risky refusal uses that answer; the call log keeps `merge` with its words, matched as `work` is |
| R8 | While the night run is on, `--auto` leaves a ship-blocker's or hotfix's fix for the owner, as Away does |
| R9 | Each train asks again right before each member's merge; a refused member leaves the train and the rest is rebuilt, as for a moved head |

## Spec values
1. The phrase sets `nightRun` only; no mode, profile or question changes.
2. "night run off" clears it.
3. Risky auto merge needs `autoMerge` on and `nightRun` on; it ends at the clock time by itself.
4. `trickster work night` sets the profile only.
5. The block question offers both a night run and Away; "until morning" is a night run until `modes.morning` unless a clock time is given.
6. The clone's work profile is never replaced by a night run.
7. A night run needs no end step; the report is `trickster story status` as before.
8. Away is unchanged for "away", "brb", "gaming".
9. A subagent's `--auto` never merges a risky PR while `nightRun` is on and not past its end, in Normal as in Away; the main conversation's merges as before.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | delete the night-as-Away start (code) | 3 |
| B | rule and question texts | 3 |
| C | tests and notes | 3 |
| D | who merges during a night run | 4 |

One unit in one PR, one commit per part, in this order; the PR is not shippable by part. Build items: A1 delete `scripts/lib/night.js`, drop the night branch of `scripts/hooks/switch-chat.js:23-26` (R1) · A2 `scripts/work/cli.js` (R2) · A3 the `looser` text of `nightRun` in `scripts/lib/switches.js`, dead helpers (R3), the subagent refusal in `scripts/ship/auto-merge.js` (R6) · B1 `skills/orchestrate/modes.md` (R4) · B2 `SKILL.md`, `session-end/SKILL.md`, `scripts/hooks/guided-collab.js`, `rules/feature-spec.md`, `batch.md`, `notice.md` (R5) · B3 `README.md` and the superseded sections of `docs/specs/night-run.md`, `one-away-mode.md`, `work-profiles.md`, `attended-away.md` · C1 `test/lib/night-stays-normal.test.js` (new) · C2 rewrite `test/lib/night-run-rules.test.js` and `test/merge/night-run.test.js` · C3 edit `test/lib/attended-away-rules.test.js:212-228` and `docs/changes/934-night-run-normal.md` (new). D1 the caller read once and `merge` logged, `scripts/ship/merge.js`, `scripts/ship/train.js`, `scripts/story/call-log.js` (R7) · D2 the ship-blocker screen in `scripts/ship/auto-merge.js` (R8) · D3 the re-ask before each train merge, `scripts/ship/train.js`, `scripts/ship/train-github.js` (R9) · D4 the end-time sentence in `skills/orchestrate/modes.md`. Total 13.

## Product or this repo
| Change | Which |
|---|---|
| `scripts/`, `skills/`, `rules/`, `scripts/hooks/` edits | product (shipped to every user) |
| `docs/`, `README.md`, `test/` | this repo only (not part of what users need) |
| the owner's night setup (profile, `nightRun`, `autoMerge`) | per-clone switches; nothing committed, no config key, no migration |

## Reuse
`changeFromChat`, `nightOn`, `switchLine`, the `nightRun` and `autoMerge` rows, `modes.usageCap`; helpers `test/helpers/switch-chat.js`, `merge-train.js` as the old tests use them.

## Touches
| What | Files |
|---|---|
| Delete / cut | `scripts/lib/night.js`, `scripts/hooks/switch-chat.js:23-26`, `scripts/work/cli.js` (flags, line 87), `scripts/lib/switches.js` (`looser` text) |
| Left alone | `scripts/lib/config-work.js` (night profile keys stay valid, unread), `scripts/lib/workflow-mode.js` legacy `night` readers, `scripts/story/next.js`, `scripts/lib/migrations.js` (no step) |
| Small change | `scripts/ship/auto-merge.js` (the subagent refusal, R6; the ship-blocker screen, R8) |
| Part D | `scripts/ship/merge.js`, `scripts/ship/train.js`, `scripts/ship/train-github.js`, `scripts/story/call-log.js` |
| Rule text | `skills/orchestrate/modes.md` (the lines with "a way into Away", "asks two things", "the night's `until`", "a night's cap", "from `night` the profile returns"), `skills/orchestrate/{SKILL.md:36-37,batch.md:6,notice.md}`, `skills/session-end/SKILL.md:37`, `rules/feature-spec.md:16`, `scripts/hooks/guided-collab.js:40` |
| Docs | `README.md`, `docs/specs/{night-run,one-away-mode,work-profiles,attended-away}.md` (a superseded note), `docs/changes/934-night-run-normal.md` (new) |
| Tests, red (rewritten) | `test/lib/night-run-rules.test.js` (all but the knobs test), `test/merge/night-run.test.js` (start through the phrase and `auto merge on` instead of `work night --auto-merge`) |
| Tests, edited | `test/lib/attended-away-rules.test.js:212-228` one combined test: "night is a way into Away" and the `Night` not-a-mode regex (must allow "Night run"); `test/lib/attended-away-rules.test.js:193` (the block question, R5); `test/unit/work-profiles.test.js` (`work night` starts no Away; "back ends away" passes `--away open`) |
| Tests, guards kept | `test/unit/attended-away.test.js:120`, `test/lib/one-away-mode.test.js:130`, `test/unit/switch-chat-words.test.js`, `test/unit/switches-from-chat.test.js`, `test/merge/auto-merge-switch.test.js`, `test/unit/local-gate-switch-registry.test.js`, knobs test of `test/lib/night-run-rules.test.js` |
| In flight | `gh pr list` before build; nobody else edits these files |

## Alternatives and non-goals
- Not chosen: text-only (the phrase would keep starting Away).
- Not chosen: a new `work --night HH:MM` command or a new unattended flag (more code; `nightRun` is the flag).
- Not in scope: removing the `night` profile keys (a migration), changing `modes.awayLengths`, Away's own rules.

## Threat model
Less code, no new gate. `nightRun` and `autoMerge` stay owner-only (the owner's chat phrase or the owner-confirmed `trickster switch`); no safety gate gets weaker: the subagent refusal of a risky `--auto` merge now follows the night run, not Away (R6); part D closes the late caller read, the ship-blocker fix and the night that ends mid-train (R7-R9). Not covered, openly: a merge without `--auto` (`merge <pr>`, `merge --train`) has no extra night limit (Spec value 9: merges as before); after the end time only risky merges stop by code, the rest by the rule text in `modes.md`. Risk: no Away hold during a night run, so a session could restart the dashboard or approve lanes; lane approval and switches already need the owner's own chat message, and the rule text forbids the rest.

## Design probe
Screens: none.
Test: real CLI and hooks in throwaway projects, as the old night tests do.
Uncovered: an unattended run with no clock time (that is Away open-ended).
General form: any profile, unattended until a time, auto merge as a switch.
Wins: three concepts (profile, away, switches) stop overlapping; code deleted.
Cost: the unattended conduct is a rule, not a hold, while a night run is on.
Changeability: one switch and one rule entry.

## Rollout
One PR, 13 items. No migration, no `REPAIRS` step: no config or state format changes (the night keys stay valid).

## Contract
The phrase "night run until HH:MM" changes only the `nightRun` switch; `trickster work night` sets only the profile; the `--auto-merge` and `--cap` flags of `work` are gone.

## Test plan
Journey night-stays-normal (`test/lib/night-stays-normal.test.js`). Red today (the old path starts Away): the phrase leaves away off and the profile as it was; the reply has no question; `work night` sets the profile only; the flags are refused; the status prints `night run: until`; a risky PR merges with `autoMerge` and `nightRun` on and waits after it lapses; a clone on turbo keeps turbo; in a Normal night run a subagent is refused a risky `--auto` merge and the main conversation merges it (`test/merge/night-run.test.js`). Part D, red (`test/merge/night-run.test.js`): a subagent is refused though its logged call is over 30 s old at the decision; the main conversation is not refused for a builder's call 5 s before; a ship-blocker's fix waits during a night run; a night that ends between pick and merge stops the risky member of both trains. Part D, guards: the same night end on a single merge; the end-time sentence in `modes.md` and the whole old-style night ending by "back" or its time (`test/lib/night-run-rules.test.js`). Guards (pass today, kept): config or workflow PR waits; plain Away holds; legacy `trickster.mode night` reads Away; "night run off" clears; `auto merge on` alone leaves risky waiting.
Rewritten: `test/lib/night-run-rules.test.js`, `test/merge/night-run.test.js`. Edited: `test/lib/attended-away-rules.test.js:212-228`.

## Open questions
None.

## Critique
Critic: spec-reviewer 21-12 at 3efa8a26, 7 findings
- Finding 1: Taken: the phrase still started Away; the design now deletes that path (R1-R3).
- Finding 2: Taken: Touches names `night-run-rules.test.js`, `journeys/night-run.test.js`, `night.js`, the `modes.md` lines, `batch.md`, the `looser` text, `README.md` and the four specs.
- Finding 3: Taken: lines re-pinned by quoting phrases.
- Finding 4: Taken: tests labelled red or guard; `attended-away-rules.test.js:212-228` is one combined test to edit.
- Finding 5: Taken: the new test is `night-stays-normal`, not confusable with `night-run-rules`.
- Finding 6: Taken: the parts are one unit in one PR.
- Finding 7: Taken: the test that the clone's work profile wins.
Owner: agreed 22-12, values 2487d430, main 5c943acd5

## Status
Drafted 21-12, redesigned after the owner's "simplify the design" and the critic's 7 findings. No open owner questions. Agreed 22-12; tests first: c6239491.
Owner answers 21-12 (recommended, taken under the standing rule):
- 1: the `night` profile and its `until` / `weeklyCap` keys stay, unread; removed later with a migration.
- 2: `awayHold` does not cover a night run (the main risk, named in the Threat model).
- 3: "until morning" with no clock time is a night run until `modes.morning` (08:00); no new key.
