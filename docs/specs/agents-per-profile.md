<!-- template: spec v4 -->
# Agents per work profile: model, effort and how many at once (#1101, with #403 and #1078)

Feature: each work profile says which model and effort an agent gets and how many of a kind run at once, and the start holds to it.
Goal: the user, 19-12: "no agent above medium effort"; 01-12: four builders ran where the rule says two.
Who: every user of trickster; the conversation that starts agents. Notifications: value 5. Settings: values 1 to 4.
Screens: none.

**Build items:** 1 the knob and its defaults · 2 the start holds model and effort · 3 the start holds the number · 4 Codex slot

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
- 1. A third builder is started in Normal 2. the start is refused and names the two that run and on what 3. one ends, a line says the place is free and which story waited 4. the start passes. → test: agents-per-profile
- 1. An agent died without a word 2. its place is free again after the check of running agents that exists today. → test: agents-per-profile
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
   - They are the values of the agents' own files. A test keeps every file at medium or below; the security-reviewer goes from high to medium.
2. **One setting a kind**: `work.profiles.<name>.agents.<kind>: { model, effort, most }`, each key optional, kept in the clone by `trickster settings`, no pull request. Models: `haiku`, `sonnet`, `opus`, `fable`. Efforts: `low`, `medium`. A project's own reviewers (`review.reviewers`) can be named too; an unknown kind or value is refused with the list.
3. **The start holds to it**: when a kind has a setting that differs from its file, a start without exactly these values is refused with the words to add: `start it with model: sonnet, effort: low (work.profiles.light.agents)`. `card brief` prints the same line, so the first start is right.
   - No setting: nothing is checked. The tiny route's own `model: haiku` stays allowed.
   - An app too old to take `effort` at the start: the model is held, the effort is a warning.
4. **How many at once**: `most` of the kind; for the builder the knob `builders`, as today. Defaults: test-writer 2, spec-reviewer 2, every other kind 1; the reviewers count per story, so two stories may be reviewed side by side. Past it the start is refused: `2 builders run: guard fixes (12 min), UX workflow (4 min). Start it when one is done.`
   - A resumed agent and an agent that is no trickster kind do not count.
   - Running is what the running agents' list says after its own check. A list that cannot be read refuses nothing and says so.
5. **When a place is free**: the end of an agent of that kind adds one line for the conversation: `a builder's place is free: <story> waited`. The refused start is remembered until it starts, its story is done or the session ends.
6. **Codex beside the conversation**: knob `codexJobs`, how many Codex jobs run at once: 1 in every profile, 0 to 3. In Light it is the second place next to the conversation's own work. Past it `codex run` is refused with the same form of line.
7. The Slots text of `notice.md` names the knobs and keeps no number of its own.

## Reuse
The running agents' list and its recovery (`agents-status*.js`); `profileOf`; the start gate of `agent-gates.js`; the job list of `scripts/codex/jobs.js`; `trickster settings`.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The setting and the start's model and effort | 2 |
| B | How many at once, Codex too | 2 |

## Touches
| What | Files |
|---|---|
| Setting | `scripts/lib/config-work.js`, new `scripts/lib/agent-knobs.js` |
| Start and end | new `scripts/hooks/agent-slots.js`, `scripts/hooks/agents-status.js`, `scripts/story/cli-cards.js`, `scripts/codex/cli.js` |
| Texts | `agents/security-reviewer.md`, `skills/orchestrate/notice.md`, `skills/orchestrate/modes.md` |
| Docs | new `docs/changes/1101-agents-per-profile.md`, `docs/specs/work-profiles.md` |
| New tests | `test/story/agents-per-profile.test.js`, `test/unit/agents-per-profile.test.js` |
| Old tests | `test/unit/work-profiles.test.js` |

## Alternatives and non-goals
| Rejected | Why |
|---|---|
| A hook that changes the start's model by itself | the documentation does not say that it works for agents |
| Write the values into the agents' files | the installed copy is never edited, an update would bring them back |
| Queue the start and run it later | a hook cannot start an agent |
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
- No migration: no setting means today's behaviour, but for the number, which now holds.

## Contract
| New | Shape |
|---|---|
| `work.profiles.<name>.agents` | `{ "<kind>": { model?, effort?, most? } }` |
| `work.profiles.<name>.codexJobs` | 0 to 3 |

## Test plan
Journey agents-per-profile (`test/story/agents-per-profile.test.js`):
- a setting in one profile and not in another; a wrong start refused with its words, the right one passes; no setting checks nothing; the tiny route's reader passes
- the third builder refused and named, free after an end with its line, once; a dead agent frees its place; a resumed one passes; an unreadable list refuses nothing; the second Codex job in Light refused
Unit (`test/unit/agents-per-profile.test.js`):
- every agent file at medium or below and equal to value 1; unknown kind, model and effort refused

## Critique

## Status
- 22-12: drafted from the user's answers of the same day. Next: a critic, then the tests.
