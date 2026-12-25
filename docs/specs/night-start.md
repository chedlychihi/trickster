<!-- template: spec v4 -->
Feature: A night or Away starts with its stories listed and its open questions asked
Targets: none (no screen change)
Goal: the owner answers what would block a story before leaving, instead of finding it undone on return.
Concepts: design pre-flight check, default on timeout; implementation none known; code none known
Who: the owner, at the start of each night run and each Away block.
Flow:
  1. Owner types "night run until 07:00" → today's switch reply, then a table of the stories (`ready` or `needs an answer`) and one message with every open question, each with a recommendation, and the time work starts without answers.
  2. Owner answers or types "skip" → work starts.
  3. No answer by that time → work starts; see "A story that needs an answer".
Who can do what: only the owner's own message sets `nightRun` (unchanged); only the main conversation asks and writes answers down; a subagent does neither.
Created / changed: nothing new is stored. Answers are written by today's commands (`story spec-ready`, `story log --kind decision`), after the answer.
Ends / cleanup: the wait ends at the first of answer, "skip", the timer, "night run off" or "back".
Settings: `work.profiles.<name>.prepWaitMinutes`, 0-60, default 10 (0: do not wait).
Notifications: one table and one question message per start, never repeated.
Reuse: `assess` (`scripts/story/spec-ready.js`), `startsOf` (`scripts/story/next-start.js`), `openProposals` and `needsSpec` (`scripts/story/needs-you.js`), `wordsOf` (the night phrase hook, `scripts/hooks/`), "Unattended" and "Night run" (`skills/orchestrate/modes.md`).
Not included: a new switch, a delayed switch, a change to who may set it, a dashboard view, any merge rule.
Open questions: see "Open questions, decided".

## Behaviour
"The night starts" means the unattended work starts. The switch is set by the phrase at once, as today.

| Case | What happens |
|---|---|
| Phrase typed, owner there | table, questions, start on the answer |
| Owner already gone | start at the stated time, with the defaults below |
| Away | same list and questions; `work --away` still runs first, so its Allow tap happens while the owner is there |
| Away block already asked (`skills/orchestrate/SKILL.md`, "Leaving") | the list comes before its spec questions; no second round |
| Work already running | agents go on, nothing is stopped; their rows end `, running` |
| Phrase typed twice | the new time replaces the old one (today); no second table or question, the timer is not restarted |
| Nothing ready | the questions are still asked; if no story is ready afterwards, say so: the line's specs are written beside, "night run off" ends the run |
| No story above the line | one line saying so; nothing is asked, nothing starts |
| Phrase refused (bad cap) or "night run off" | no list; a pending round is dropped |

### A story that needs an answer (skipped or timed out)
| Open point | Then |
|---|---|
| Spec missing or not agreed, spec open question | recommended answer, written by `trickster story spec-ready <id> --unattended`, then built |
| Proposal or round-cap question | today's unattended rule (`modes.md`) |
| `needs` line, or a question with no recommendation (only the owner can act or decide) | left out; it stays on the story and the recap names it |

A late answer applies to every story not yet built.

## The list: `trickster story orchestrate --ready`
One row per open story above the line, in line order. It reads the list, git and the facts: no agent, no GitHub call.

| Row | When (first match) |
|---|---|
| `#<id> <title>: needs an answer: <needs line>` | the story has a `needs` line |
| `…: needs an answer: <n> proposals` or `round cap` | open proposal or round-cap step |
| `…: needs an answer: <assess line>` | the spec is not ready |
| `…: ready` | otherwise |

- A row ends with `, running`, `, waits for #n`, `, on hold` or `, left out: <reason>` (`risky route`, too big) where that applies.
- Last lines: `ready <a>, needs an answer <b>`; the auto merge switch line; `no answer by HH:MM: work starts with the recommended answers`.

## Use cases
- Owner types the night phrase and wants to unblock stories first → Spec value 1
- Owner leaves right after typing → Spec value 3
- Owner says "away until 12" → Spec value 4
- Owner types the phrase during work, or again → Spec value 5
- Nothing is ready → Spec value 6
- A project wants a shorter or no wait → Spec value 7
- Owner wants the phrase to wait with the switch itself → Not included

## User journeys
First and daily:
- 1. Phrase typed 2. table and questions 3. answers 4. work starts → test: unattended-prep
Failure and recovery:
- 1. Phrase typed 2. owner leaves 3. timer ends 4. work starts, owner-only stories left out and named → test: unattended-prep
Another person or machine: none: same as First and daily above
Leaving and off:
- "night run off" or "back" during the wait drops the round → test: unattended-prep

## Spec values
1. Before the unattended work starts, the stories are listed, each `ready` or `needs an answer`, and the open questions are asked in one round.
2. Work starts when the questions are answered or skipped.
3. No answer by the stated time: work starts; recommended answers are taken, owner-only points leave their story out.
4. Away uses the same list, questions and wait.
5. Running work is never stopped; a second phrase asks nothing again.
6. With nothing ready the run still starts and says so.
7. The wait is `prepWaitMinutes` of the work profile, default 10.
8. The `nightRun` switch and the owner's proof are unchanged.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | `story orchestrate --ready` | 2 |
| B | the preparation: hook line, `work --away` line, rule text | 4 |
| C | the `prepWaitMinutes` knob | 2 |

A ships alone (a command). B needs A and waits 10 minutes until C. C needs B.

## Touches
**Files and callers**

| Part | File | Change | Callers |
|---|---|---|---|
| A | `scripts/story/ready-list.js` (new) | rows and totals | `orchestrate.js` |
| A | `scripts/story/orchestrate.js` `main` | `--ready` flag | `scripts/story/cli-cards.js` |
| B | `scripts/hooks/guided-collab.js` | on a night phrase from the owner (no `agent_id`) with the run on: one line, "run `--ready`, then modes.md" | `hooks/hooks.json` (after the phrase hook) |
| B | `scripts/work/cli.js` `main` | the same line after `--away` starts | `bin/trickster.js` |
| B | `skills/orchestrate/modes.md` | one entry "Before a night or Away"; replaces "Phrase with no round" | skill `orchestrate` |
| B | `skills/orchestrate/SKILL.md` "Leaving" | the list before the spec questions | skill `orchestrate` |
| C | `scripts/lib/config-work.js` `PLAN_DEFAULTS`, `knobs` | `prepWaitMinutes` | `profileOf` readers |
| C | `scripts/settings/ready-table.js` | its settings row | `trickster settings` |

**Safety gate code**: the night phrase hook, `scripts/lib/switches.js` and `ask-gate.js` are not changed.

**Gone or changed**: changed `"Phrase with no round"` (B)

**Old tests**

| Test file | Do | What | Part |
|---|---|---|---|
| `test/lib/night-over-questions.test.js` | keep | same hook, other prompt | B |
| `test/unit/work-profiles.test.js` | keep | added output line only | B |
| `test/unit/switch-chat-words.test.js` | keep | the phrase is unchanged | B |

**Lanes**: those the files select
**Build items**: 8
**In flight**: PR #681 (spec concepts line), no file in common as far as read; check again before build.

## Alternatives and non-goals
| Option | Result |
|---|---|
| Hold the switch until the questions are answered | not chosen: changes safety gate code and can leave a gone owner with no night |
| Ask first, the owner types the phrase afterwards | not chosen: the phrase typed first would still skip the preparation |
| An agent reads every story for open points | not chosen: cost; the list already knows |
| Question tool for the typed phrase | not chosen: it blocks a gone owner |

## Design probe
Uncovered: a story filed during the run: not listed, Not included.
General form: one preparation for any unattended work: one command, one rule entry, night and Away.
Wins: stories are unblocked while the owner is there; later, the dashboard can show the same rows.
Cost: one command and one message per start; up to 10 minutes' wait when the owner has left.
Changeability: rows in `ready-list.js`, the wait in one knob, the conduct in one rule entry.
Loop: the phrase or `work --away` opens it; answer, "skip" or the timer closes it; the recap lists what was left out.

## Rollout
- No state change and no migration: the new knob is optional.
- An older pinned copy has no `--ready` and no hook line: it behaves as today.
- A config that sets `prepWaitMinutes` needs the version with Part C.

## Contract
- New: `trickster story orchestrate --ready`, its rows, `work.profiles.<name>.prepWaitMinutes`.
- Kept: the night phrase, its reply, `trickster work` output (one line added after `--away`).

## Test plan
Journey unattended-prep (`test/lib/unattended-prep.test.js`, throwaway project, real hooks and CLI):
  1. Owner types the phrase → the switch line, then the preparation line
  2. `--ready` → a `ready` row, a `needs an answer` row per cause, totals, the start time
  3. Refused: a subagent's prompt, a refused phrase, "night run off" → no preparation line
  4. `work --away 1` → the line; `work --away off` → no line
  5. Knob 0 and 30 → the printed time; absent → 10 minutes
  6. No story above the line → one line
Rules (unit tests, `test/story/ready-list.test.js`): row order of causes; each suffix; a running story.
Not tested by code (rule text): the one message, the timer, the second phrase, the defaults taken.
Test files: `test/lib/unattended-prep.test.js`, `test/story/ready-list.test.js`

## Open questions, decided
The owner answers none tonight; each takes the recommended option.

| Question | Taken | Other option |
|---|---|---|
| Does the switch wait for the answers? | no: the work waits, the switch is as today | hold the switch (safety gate code) |
| How long without an answer? | 10 minutes, the rule's value today, as a profile knob | a fixed value |
| A story whose spec is not agreed, unanswered? | build it on recommended answers (today's unattended rule) | leave it out |
| How many questions? | all in one message, numbered | at most 4, the rest skipped |
| Which stories? | open ones above the line | the whole list |

## Status
Drafted 26-12. Not tried: nothing was built or run. Critic not run.
