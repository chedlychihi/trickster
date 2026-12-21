<!-- template: spec v4 -->
# Night run stays Normal, not Away (#934)

Goal: the words "night" and "until morning" start a night run (the Normal profile, unattended until a clock time, auto merge on), never the `night` profile and never a mode called Away; the rule offers both ways and a clone's own choice wins.

Targets: none (no screen change).

Owner decision 20-12: a night run is Normal mode unattended, not Away; fix the text that says Away. Stated 07-12 and 14-12.

## Root cause
| Cause | Where |
|---|---|
| The rule makes night a way into Away: "night is a way into Away (`trickster work night` turns away on until `modes.morning`)" and the "night" / "until morning" entry ends in `trickster work night` | `skills/orchestrate/modes.md:19,24-25` |
| `trickster work night` selects the profile `night` (2 builders, 8 stories, `builderCheck: related`, "Away's profile") and sets away until the next `modes.morning`; the owner's night run is the Normal profile | `scripts/lib/config-work.js:11`, `scripts/work/cli.js:60`, `scripts/lib/workflow-mode.js:111-114,127-128`, `scripts/story/workflow-map-kinds.js:13` |
| The block question lists "until morning" as an Away length, in the skill and in the hook text that fires when the owner says goodnight | `skills/orchestrate/SKILL.md:36-37`, `scripts/hooks/guided-collab.js:40`, `skills/session-end/SKILL.md:37` |
| The unattended-spec rule names "Unattended (Away, night)" | `rules/feature-spec.md:16` |
| The owner's real night run already exists as parts: profile `normal` + `trickster work --away HH:MM` (away is a switch on top of any profile) + the `nightRun` switch (lets `--auto` merge a risky PR until HH:MM, "the work mode stays Normal") + `autoMerge` on. No text puts them together under the word "night" | `modes.md:3-5,21`; `scripts/lib/switches.js:33-41`; `skills/orchestrate/batch.md:6` |
| Tests pin the old wording: night "is a way into Away"; "Away for 1 h / 3 h / 5 h / until morning" | `test/attended-away-rules.test.js:193,216` |

## Use cases
- Owner says "night run until 12:00" or "night": the plan is offered as a night run: Normal profile, away until 12:00 (the unattended rules), `nightRun` and `autoMerge` set by the owner's own chat words → Spec value 1
- Owner says "away until 12" or "brb": Away as today, the profile unchanged → Spec value 2
- Owner says "goodnight" / "going to bed": the hook offers the block, then the length question names both "night run until <clock>" and "Away for 1 h / 3 h / 5 h" → Spec value 3
- `trickster work night` typed by hand: still works as today (profile night, away until morning), never advised by the rule → Spec value 4
- A clone that always runs nights as Normal: its own per-clone setting wins over the rule's first offer → Spec value 5
- Night run ends at its clock time: away lapses by itself, the profile is still Normal, the hand-off is saved; nothing to "return" from a mode → Spec value 6
- A risky PR during a night run: waits unless `nightRun` is on (unchanged) → Spec value 7

## User journeys
First and daily:
- The owner reads `modes.md`: finds "night run" as an entry of its own (Normal + away until a time), and Away as the second entry; neither calls night a mode or a way into Away. → test: night-run-rule
- Session start offers the block; the length question reads the same words in `SKILL.md`, `session-end/SKILL.md` and the hook. → test: night-run-rule
Failure and recovery:
- Old hand-set `trickster.mode = night` or `trickster work night`: reads as Away until the next morning exactly as today. → test: night-run-rule
Another person or machine:
- Another clone with another profile default: the night run keeps that clone's `work.default`, never forces `normal`. → test: night-run-rule
Leaving and off:
- "back", "stop away" or "normal mode" still ends the unattended run; the night run's own end is the clock time. → test: night-run-rule

## Behaviour
| Rule | What |
|---|---|
| R1 | `modes.md` gets an entry **Night run**: the owner's words "night" / "night run until HH:MM" / "until morning" start it; it is the clone's work profile (not `night`) with away until that time (`trickster work --away HH:MM`) and the unattended rules of the Away list apply; merging follows `autoMerge` and `nightRun`, which only the owner sets (`switches-from-chat`) |
| R2 | The Away entry stays for "away", "brb", "gaming": open-ended or timed, the owner's call; "night" is no longer listed as one of its ways in |
| R3 | The block question reads "Night run until <clock> / Away for 1 h / 3 h / 5 h": one wording in `SKILL.md`, `session-end/SKILL.md`, `guided-collab.js` |
| R4 | The unattended rule list in `modes.md` is shared by both entries (stays one list; the Away test that counts one `- **Away**` entry keeps passing) |
| R5 | `rules/feature-spec.md:16` reads "Unattended (night run or Away)" |
| R6 | No code change to `trickster work night`, `config-work.js`, `workflow-mode.js` or the `nightRun` switch: old hand-set nights keep their meaning (`one-away-mode.test.js:130`) |

## Spec values
1. "night", "night run until HH:MM", "until morning": a night run (R1); the rule never says it turns Away on.
2. "away", "brb", "gaming": Away; unchanged.
3. The leaving hook and the block question offer both, in R3's words.
4. `trickster work night` and `trickster.mode night` keep working; the rule does not advise them.
5. A clone's own choice wins: no committed config key; the choice is the clone's `trickster work <profile>` setting (per clone, profile knob), which a night run keeps.
6. A night run ends at its time; the profile stays; hand-off saved and `trickster story status` printed (as Away today).
7. `nightRun` and `autoMerge` stay owner-only switches set by the owner's own chat words; the rule names them and never sets them.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A: rule text | `modes.md` Night run entry, Away entry, one unattended list; `feature-spec.md:16` | 2 |
| B: question wording | `SKILL.md`, `session-end/SKILL.md`, `guided-collab.js` say one thing | 3 |
| C: tests and notes | update the two pinned tests, new rule test, changes note | 2 |

Build items: A1 `skills/orchestrate/modes.md` (R1, R2, R4) · A2 `rules/feature-spec.md:16` (R5) · B1 `skills/orchestrate/SKILL.md:36-37` · B2 `skills/session-end/SKILL.md:37` · B3 `scripts/hooks/guided-collab.js:40` (R3) · C1 `test/attended-away-rules.test.js:193,216` and new `test/night-run-rule.test.js` · C2 `docs/changes/934-night-run-normal.md`. Total 7 with parts of 2, 3, 2: one story, one branch, one PR (each part ships alone).

## Reuse
`work --away HH:MM`, the unattended list of `modes.md`, `nightRun` and `autoMerge` switches (`switches.js`), `switch-chat.js` phrases `night run until HH:MM` (already exist), the text helper of `attended-away-rules.test.js`.

## Product or this repo
| Change | Which |
|---|---|
| `skills/orchestrate/*.md`, `skills/session-end/SKILL.md`, `rules/feature-spec.md`, `scripts/hooks/guided-collab.js` | product: shipped to every user |
| `docs/changes/934-night-run-normal.md`, tests | this repo only (tests, docs are not shipped) |
| the owner's night setup (profile, `nightRun`, `autoMerge`) | per-clone settings of the owner's clone; nothing committed, no `trickster.config.json` key, no migration |

## Touches
| What | Files |
|---|---|
| Rule text | `skills/orchestrate/modes.md:19,24-25` (and the line-3 intro if it names night), `rules/feature-spec.md:16` |
| Question wording | `skills/orchestrate/SKILL.md:36-37`, `skills/session-end/SKILL.md:37`, `scripts/hooks/guided-collab.js:40` |
| Unchanged on purpose | `scripts/lib/config-work.js`, `scripts/lib/workflow-mode.js`, `scripts/work/cli.js`, `scripts/lib/switches.js`, `scripts/hooks/switch-chat.js` |
| Other readers to check | `skills/orchestrate/batch.md:6` (already says "work mode stays Normal"), `skills/orchestrate/notice.md:8-9`, `README.md`, `docs/rules/owner-playbook.md:15` ("offer a Night plan": keep; it names the plan, not a mode) |
| Tests | `test/attended-away-rules.test.js:193,207-222` (pinned wording), `test/night-run-rule.test.js` (new) |
| Guards kept | `test/attended-away.test.js:120` (night reads as Away), `test/one-away-mode.test.js:130`, `test/hooks/switch-chat-words.test.js`, `test/journeys/switches-from-chat.test.js`, `test/journeys/auto-merge-switch.test.js` |
| Docs | `docs/changes/934-night-run-normal.md` (new) |
| In flight | `gh pr list` before build: nobody else edits `modes.md` or `guided-collab.js` |

## Alternatives and non-goals
- Not chosen: remove the `night` profile and `work night` (breaks hand-set clones and `one-away-mode` value 7).
- Not chosen: a new `modes.nightProfile` config key (committed config for a per-clone choice).
- Not chosen: a code command `trickster work --night HH:MM` that sets profile, away, `nightRun` and `autoMerge` in one go (the owner's switches may be set only by the owner's own words).
- Not in scope: the usage cap or the `night` profile's knobs; the next-morning hold of `awayMerge`.

## Threat model
None new: text only. `nightRun` and `autoMerge` stay owner-only, set from the owner's own chat message; the rule never sets them and no safety gate changes.

## Design probe
Screens: none.
Test: the rule files read as the journeys above; the hook text is read from `guided-collab.js` as the existing test does.
Uncovered: a project that wants a different night default than the clone's `work.default`; its way is `trickster work <profile>` before the night.
General form: any unattended run with a clock end, with any profile, with or without auto merge.
Wins: the rule matches how the owner already runs nights; no code, no migration.
Cost: "unattended" still rides the away flag underneath; the text hides it, the status line still prints `away`.
Changeability: text only; `work night` stays for old clones.

## Rollout
One PR (7 items, text and tests). No `REPAIRS` step, no migration.

## Contract
None (no config, state or CLI change).

## Test plan
Journey `night-run-rule` (`test/night-run-rule.test.js`, helper `text()` as in `attended-away-rules.test.js`). Red today for the right reason (the files say the old thing):
- `modes.md` has a Night run entry that names `trickster work --away`, the profile staying Normal, `nightRun` and `autoMerge`; and no line says night turns Away on or runs `trickster work night`.
- `modes.md`, `SKILL.md`, `session-end/SKILL.md` and `guided-collab.js` contain the one block question ("Night run until" with "Away for 1 h / 3 h / 5 h") and none contains "until morning" as an Away length.
- `rules/feature-spec.md` reads "night run or Away".
- `modes.md` still has one `- **Away**` entry and no `**Night**` mode.
Changed old tests: `attended-away-rules.test.js:193` (question wording) and `:216` (night is no longer "a way into Away"). Guards (pass today, kept): `attended-away.test.js:120`, `one-away-mode.test.js:130`, `switch-chat-words.test.js`, `auto-merge-switch.test.js`.

## Open questions
1. Does the night run still need the away flag underneath? Recommended: yes (A): `work --away HH:MM` on the Normal profile reuses the time box, the hold and the unattended rules with no code; the text names it a night run. Other (B): a new flag, more code.
2. Name in the owner's words: "night run" for the entry. Recommended: "Night run" (the switch is already `nightRun`).
3. "until morning" without a time: Recommended: until `modes.morning` (08:00 default) as the Away length does today; the owner's "until 12:00" gives a clock time.
4. Should `trickster work night` print a note that the owner's night run is the Normal profile? Recommended: no, not in this story (code change, no one asked).
5. One PR or the three parts? Recommended: one PR, three commits, one per part.

## Critique

## Status
Drafted 21-12 on branch `docs/a-934-night-stays-normal`. Open owner questions: 5, each with a recommended answer. No critic yet.
