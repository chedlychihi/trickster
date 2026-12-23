<!-- template: spec v4 -->
# Agents per work profile: model, effort and how many at once (#1101, with #403 and #1078)

Feature: each work profile says which model and effort an agent gets and how many of a kind run at once, and the start holds to it.
Goal: the user, 19-12: "no agent above medium effort"; 01-12: four builders ran where the rule says two.
Who: every user of trickster; the conversation that starts agents. Notifications: none new. Settings: values 1, 2 and 4.
Screens: none.

**Build items:** 1 the knob and its defaults · 2 the start holds model and effort · 3 the start holds the number · 4 Light's two places

## Problem
| Today | Effect | Where |
|---|---|---|
| Model and effort stand in each agent's file, one for every profile | a user cannot make Light cheaper or Turbo stronger; an update brings the old value back | `agents/*.md` |
| The security-reviewer runs at high effort | against the user's rule of 19-12 | `agents/security-reviewer.md` |
| How many agents run at once is a sentence | 01-12: four builders in Normal | `skills/orchestrate/notice.md`, Slots |
| Light's second place for a Codex job is known only to the user | the job waits for the conversation, or runs beside a second one | #1078 |

## Use cases
- Wants good agents without setting anything → Spec value 1
- Makes one kind of agent cheaper or stronger → Spec value 2
- Starts one agent too many → Spec value 4
- Works in Light and gives Codex a job beside it → Spec value 6

## User journeys
First and daily:
- 1. The user says "the critic on Sonnet in Light" 2. the conversation sets it and says so in one line 3. the next critic in Light runs on Sonnet, in Normal still on Opus. → test: agents-per-profile
Failure and recovery:
- 1. A third builder is started in Normal 2. the start is refused and names the two that run and on what 3. one ends, its notice wakes the conversation as today 4. the start passes. → test: agents-per-profile
- 1. An agent died without a word 2. its place is free after 30 minutes without a sign. → test: agents-per-profile
Another person or machine:
- 1. A second clone keeps its own settings. → test: agents-per-profile
Leaving and off:
- 1. The user clears the setting 2. the shipped value counts again. → test: agents-per-profile

## Spec values
1. **Shipped defaults** per profile and kind of agent, medium effort at most:

   | Kind | Light | Normal, Turbo | Night |
   |---|---|---|---|
   | builder, test-writer, card-reviewer, ci-fixer, pr-shipper, screens-checker, module-reviewer | Sonnet, medium | Sonnet, medium | Sonnet, medium |
   | security-reviewer, spec-reviewer, ux-reviewer | Opus, medium | Opus, medium | Opus, medium |
   | docs-checker, researcher, retro | Sonnet, low | Sonnet, low | Sonnet, low |
   | explore-cheap, prompt-reader, qa-runner, tracker | Haiku, low | Haiku, low | Haiku, low |
   - They are the values of the agents' own files. This story changes one: the security-reviewer from high to medium. The two critics move to Opus with #1181. A test keeps every file at medium or below.
2. **One setting a kind**: `work.profiles.<name>.agents.<kind>: { model, effort, most }`, each key optional, kept in the clone by `trickster settings`, no pull request. Models: `haiku`, `sonnet`, `opus`, `fable`. Efforts: `low`, `medium`. Kinds are trickster's own; a project edits its own agents' files. An unknown kind or value is refused with the list. `trickster settings` prints only agent rows that are set.
3. **The start holds to it**: effort above medium is always refused. With a setting, a given or missing model that ends up different from it is refused, and so is a different effort; a missing effort passes with a warning.
   - A brief with `Route: tiny` or `Stronger: <why>` may name another model.
   - `trickster story orchestrate` prints a line for each setting (`start spec-reviewer with model: sonnet`), `card brief` the one of its own kind, so the first start is right. The number is checked first, and one refusal names everything that is wrong.
4. **How many at once**: `most` of the kind; for the builder the knob `builders` (`most` is refused there). Defaults: test-writer 2, spec-reviewer 2, explore-cheap 3, every other kind 1; the card-, security- and ux-reviewer 1 per story and lens (the spec-reviewer keeps its 2 over all stories). Past it the start is refused: `2 builders run: guard fixes (12 min), UX workflow (4 min). Start it when one is done.` The completion notice is the reminder; nothing is stored.
   - Count and add happen under one lock of the list. An entry counts while its last sign (`doingAt`, else `since`) is under 30 minutes old; one that no agent claimed counts 5 minutes.
   - A resumed agent is never refused but counts. Cloud entries and agents that are not trickster's do not count. All sessions of a clone share the number.
   - A list that cannot be read refuses nothing and says so.
5. **Light has two places**: the conversation builds, one Codex job runs beside it. `builders` in Light is 0 (today the setting says 1 and the text says 0), and the refusal says so. The idle-slot line reads `builders` instead of a table of its own; Away keeps its 1.
6. **One Codex job at a time**, as today in every profile; no knob.
7. The Slots text of `notice.md` names the knobs and keeps no number of its own.

## Reuse
The running agents' list (`agents-status*.js`) and its lock; `profileOf`; the settings lines `trickster story orchestrate` already prints; `jobs.js`, which already refuses a second Codex job.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The setting and the start's model and effort | 2 |
| B | How many at once, Light's places | 2 |

## Touches
| What | Files |
|---|---|
| Setting | `scripts/lib/config-work.js`, `scripts/lib/settings.js`, new `scripts/lib/agent-knobs.js` |
| Start | new `scripts/hooks/agent-slots.js`, `scripts/hooks/agents-status.js`, `scripts/story/cli-cards.js`, `scripts/story/orchestrate.js`, `scripts/story/planner.js` |
| Texts | `agents/security-reviewer.md`, `skills/orchestrate/notice.md`, `skills/orchestrate/modes.md` |
| Docs | new `docs/changes/1101-agents-per-profile.md`, `docs/specs/work-profiles.md` |
| New tests | `test/story/agents-per-profile.test.js`, `test/unit/agents-per-profile.test.js` |
| Old tests | `test/unit/work-profiles.test.js`, `test/story/story-list-safety-rules.test.js`, `test/unit/agent-effort.test.js` |

## Alternatives and non-goals
| Rejected | Why |
|---|---|
| A hook that changes the start's model by itself | the documentation does not say that it works for agents |
| Write the values into the agents' files | the installed copy is never edited, an update would bring them back |
| Queue the start, or remember it | a hook cannot start an agent, and an agent's end already wakes the conversation |
| A number for Codex jobs | more than one needs another job runner; today's one is enough |
- Out: the main conversation's own model; agents of other plugins; a price limit.

## Safety
- Threat: a sloppy conversation that starts too many or too strong agents. No protection against a user who wants it: the setting is theirs.
- A subagent never changes the setting (the rule for settings today).

## Design probe
Uncovered: an agent a project adds for itself, beyond reviewers.
General form: a profile says who works, how strong and how many.
Wins: the user changes one word, not files.
Cost: one read of the profile at an agent's start.
Changeability: a new kind needs only its file.

## Rollout
- After #1181 (same `config-work.js` and `notice.md`) and before #1178.
- No migration: no setting means today's behaviour, except the security-reviewer's effort, Light's `builders` and the number, which now holds.

## Contract
| New | Shape |
|---|---|
| `work.profiles.<name>.agents` | `{ "<kind>": { model?, effort?, most? } }` |

## Test plan
Journey agents-per-profile (`test/story/agents-per-profile.test.js`):
- a setting in one profile and not in another; a wrong start refused with its words, the right one passes; high effort refused without any setting; a missing effort warns; the tiny route's reader and a `Stronger:` brief pass; the line in `orchestrate` and `card brief`
- the third builder refused and named, free after an end; two starts at once give one; silent for 30 minutes frees the place; a resumed one passes and counts; three lenses on one story pass; an unreadable list refuses nothing; a builder in Light refused with the reason
Unit (`test/unit/agents-per-profile.test.js`):
- every agent file at medium or below and equal to value 1; unknown kind, model and effort refused

## Critique
Critic: spec-reviewer at 52c6b19c, 8 findings
- 1 taken: a dead agent would hold its place for 12 hours → value 4.
- 2 taken: the lenses of a risky story → value 4.
- 3 taken: high effort passed without a setting → value 3.
- 4 taken: a refusal costs a whole prompt → value 3, the line comes before the start.
- 5 taken → value 1, Rollout.
- 6 taken: Light had two answers → value 5; the user is told.
- 7 taken: nothing is remembered → value 4.
- 8 taken: no Codex knob, fewer settings rows → values 2 and 6.
Owner: recommended answers, unattended 22-12, values 9d0877ca, main 9bab971d8
Checked: 23-12 at main 0f8016d51, #1181 set the two critics' model in their agent files and changed only uxFindings in config-work.js; the setting per kind, the start's checks and the running list are untouched

## Status
- 22-12: drafted from the user's answers of the same day. Next: a critic, then the tests.
- 22-12: tests first: the failing tests are on the branch. Next: the build.
