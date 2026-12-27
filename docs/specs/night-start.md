<!-- template: spec v4 -->
# Night start (#1318)
Feature: A night or Away starts with its stories listed and its open questions asked
Targets: none (no screen change)
Goal: the owner answers what would block a story before leaving, instead of finding it undone on return.
Concepts: design pre-flight check, default on timeout; implementation none known; code none known
Who: the owner, at the start of each night run and each Away block.
Flow:
  1. Owner types "night run until 07:00" → today's reply, the story table, one message with every open question.
  2. What is ready starts at once; the rest waits for the answer, "skip" or the timeout.
Who can do what: only the owner's own message sets `nightRun` (unchanged); only the main conversation asks and writes answers down.
Created / changed: nothing new is stored.
Ends / cleanup: the wait ends at the answer, "skip", the timeout, "night run off" or "back".
Settings: none.
Notifications: one table and one message per run.
Reuse: `assess`, `readRefusal` (`scripts/story/spec-ready.js`), `startsOf` (`next-start.js`), `heldBig` (`spec-parts.js`), `openProposals` (`needs-you.js`), skill `questions`, the phrase hook's `wordsOf`.
Not included: a new switch or a delayed one, a change to who may set it, a new setting, a dashboard view, any merge rule.
Open questions: see "Open questions, decided".

## Behaviour
"The night starts" means the unattended work starts. The switch is set by the phrase at once, as today, and merges are not held.

### The list: `trickster story orchestrate --ready`
One row per open story above the line, in line order: no agent, no GitHub call (`assess` with `readOnly: true`). `assess` gets a short `reason` code beside its line, so no English text is matched.

| Row (first match) | When |
|---|---|
| `left out: on hold` | `startsOf` (hold) |
| `needs your answer: <spec path or needs line>` | a `needs` line, open proposals; or, except for a story the fourth row leaves out, reason: no owner yes, or values changed since it |
| `running`, `goes on: <stage>` | a story already started: with an agent, without one |
| `left out: <risky route \| too big>` | a story not yet started: `startsOf` (risky: Away, or no night run; #1289), `heldBig` |
| "trickster writes its spec first" | reason: no spec, or no critic yet |
| "trickster finishes its spec first: (plain line)" | any other line of `assess` or `readRefusal` |
| `ready, starts after #n` | waits for a story, or shares a file with one |
| `ready, waits for a place` | all places taken |
| `ready, no spec needed` | a kind outside `prGate.testsFirst` |
| `ready` | otherwise |

The last line holds the counts.

### The preparation
One line, after an accepted night phrase and after `trickster work --away <time>`. It says:
1. Run `--ready` and show it.
2. Ask every open question in one message, each with a recommendation.
3. Start what is ready at once, and the spec and critic of the "spec first" rows.
4. Start the 10-minute timer.
5. If this run's list was already shown in this conversation, only take the new end time.

| Rule text | What |
|---|---|
| Questions | read by the session, only for rows that need an answer: the spec's open questions, critique points with no answer, open proposals, the `needs` line |
| A night's four questions (focus, how many, until when, done early) | join the same message, with recommendations |
| After a finished Away block with its question round | the table only |

### At the timeout or "skip"
| Open point | Then |
|---|---|
| Only the owner's yes missing | `trickster story spec-ready <id> --unattended`; the session adds the worktree first |
| Spec open question, critique point, proposal | the recommended answer (today's unattended rule) |
| What waits for the owner unattended (`modes.md` "Unattended") | stays open, its story waits, the recap names it |
| Round-cap question | `--unattended`; from chat the owner cannot answer it while the run is on, so the message gives the terminal command (`scripts/story/cli-inbox.js:58`) |
| `needs` line, or no recommendation | the story stays; the recap names it |

After the answers `--ready` runs again; only what it then calls ready starts. A row with an open question also names a risky route or too big.
A late answer applies to every story not yet built. Writing a decision while an agent works is refused today (`scripts/story/call-log.js:51` logs only notes): story #1299 lands before Part B.

## Use cases
- Owner types the night phrase and wants to unblock stories first → Spec value 1
- A story lacks its spec or the owner's yes → Spec value 2
- Owner leaves right after typing → Spec value 3
- Owner says "away until 12" → Spec value 4
- Owner types the phrase during work, or again → Spec value 5
- Nothing is ready → Spec value 6
- Owner wants the phrase to wait with the switch itself → Not included

## User journeys
First and daily:
- 1. Phrase typed 2. table and questions 3. ready stories start 4. answers 5. the rest starts → test: unattended-prep
Failure and recovery:
- 1. Phrase typed 2. owner leaves 3. timeout 4. defaults taken, stories only the owner can unblock are named → test: unattended-prep
Another person or machine: none: same as First and daily above
Leaving and off:
- "night run off" or "back" during the wait drops the questions → test: unattended-prep

## Spec values
1. The list and the question message come first; then what is ready starts at once.
2. Only a story with an open question waits, for the answer or "skip"; a story whose spec trickster writes first starts its spec and critic at once.
3. After 10 minutes, or at any later wake-up, recommended answers are taken; what only the owner can answer stays.
4. Away uses the same list, questions and wait.
5. Running work is never stopped; a list already shown in this conversation is not shown or asked again.
6. With nothing ready the run still starts and says so.
7. A night's four questions are part of the same one message.
8. The `nightRun` switch and the owner's proof are unchanged.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | `story orchestrate --ready` | 3 |
| B | the preparation: hook line, `work --away` line, rule texts | 3 |

A ships alone (a command). B needs A and story #1299.

## Touches
**Files and callers**

| Part | File | Change | Callers |
|---|---|---|---|
| A | `scripts/story/spec-ready.js` `assess` | a `reason` code beside `line` | `spec-agree.js`, `stale-specs.js`, `tool-facts.js`: the added field breaks none |
| A | `scripts/story/ready-list.js` (new) | rows and counts | `orchestrate.js` |
| A | `scripts/story/orchestrate.js` `main` | `--ready` flag | `scripts/story/cli-cards.js` |
| B | `scripts/hooks/guided-collab.js` | the line, on a night phrase from the owner (no `agent_id`) with the run on | `hooks/hooks.json` (after the phrase hook) |
| B | `scripts/work/cli.js` `main` | the line after `--away <time>` starts | `bin/trickster.js` |
| B | `skills/orchestrate/modes.md`, `SKILL.md` "Leaving" | the preparation; replaces "Phrase with no round" | skill `orchestrate` |

**Safety gate code**: the night phrase hook, `scripts/lib/switches.js` and `ask-gate.js` are not changed.

**Gone or changed**: changed `"Phrase with no round"` (B)

**Old tests**

| Test file | Do | What | Part |
|---|---|---|---|
| `test/lib/night-start.test.js` | update | lines 19-23: the phrase with no round | B |
| `test/lib/night-over-questions.test.js` | keep | same hook, other prompt | B |
| `test/unit/work-profiles.test.js` | keep | added output line only | B |

**Lanes**: those the files select
**Build items**: 6
**In flight**: story #1299 lands before B; check open PRs again before build.

## Alternatives and non-goals
Not chosen: holding the switch until answered (safety gate code; a gone owner gets no night); a stored run marker (state to clean); an agent reading every story (cost); the question tool (blocks a gone owner).

## Design probe
Uncovered: a story filed during the run: Not included. A second phrase after `/clear` shows the list again: accepted.
General form: one command and one rule entry for any unattended work.
Wins: stories are unblocked while the owner is there.
Cost: one command and one message per run.
Changeability: reasons stay in their commands, rows in `ready-list.js`.
Loop: the phrase or `work --away` opens it; answer, "skip" or the timeout closes it; the recap lists what was left out.

## Rollout
- No state, config or migration.
- An older pinned copy has no `--ready` and no line: it behaves as today.

## Contract
- New: `trickster story orchestrate --ready` and its rows.
- Kept: the night phrase, its reply, `trickster work` output (one line added after `--away`).

## Test plan
Journey unattended-prep (`test/lib/unattended-prep.test.js`, throwaway project, real hooks and CLI):
  1. Owner types the phrase → the switch line, then the preparation line
  2. `--ready` → the rows and the counts, nothing written
  3. Refused: a subagent's prompt, a refused phrase, "night run off" → no preparation line
  4. `work --away 1` → the line; `work --away off` → no line
Rules (unit tests, `test/story/ready-list.test.js`): row order; "on hold" before every other reason; an open question before running; running and goes on before "left out"; an `assess` or `readRefusal` line that matches no other row never reads `ready`; kind Other reads `ready, no spec needed`; a started story with and without an agent.
Not tested by code (rule text): the one message, the timer and the wake-up, the defaults taken, the second phrase.
Test files: `test/lib/unattended-prep.test.js`, `test/story/ready-list.test.js`

## Open questions, decided
The owner answers none tonight; each takes the recommended option.

| Question | Taken |
|---|---|
| Does the switch wait for the answers? | no (holding it is safety gate code) |
| Do ready stories wait? | no (decided at night; the owner can turn it back) |
| How long without an answer? | 10 minutes, as the rule says today |
| How many questions, which stories? | all in one message; open ones above the line |

## Critique
Critic: spec-reviewer 26-12 at 0411fe76, 8 findings
- 1: → Spec value 1, 2, 3
- 2: → Spec value 3; two rows under "The list"
- 3: → Spec value 3; the round-cap row, story #1299 before Part B, merges not held
- 4: → Spec value 1; "The list", unit test for kind Other
- 5: → Spec value 1; rows in plain words
- 6: → Spec value 1; Reuse, no rules in the list file
- 7: → Spec value 1; question sources under "The preparation"
- 8: → Spec value 5; later made smaller: no marker, no knob (findings 12, 14)

Critic: spec-reviewer 26-12 at 898c2218, 3 findings
- 9: → Spec value 2, 3; the preparation steps
- 10: → Spec value 1; the "finishes its spec first" row and its unit test
- 11: → Spec value 1; reasons from `startsOf` and `heldBig`, `awayPlan` dropped

Critic: spec-reviewer 26-12 at 87be8928, 5 findings (pass builder)
- 12: → Spec value 3; taken: the knob is dropped
- 13: → Spec value 1; taken: the smaller way
- 14: declined: no marker any more
- 15: → Spec value 1; taken
- 16: → Spec value 7; taken
Owner: recommended answers, unattended 26-12, values 03eef818, main 9fc70490c

## Status
Drafted 26-12, simplified after the third critic read. Tests first: the commit "Tests first: night start (failing)"; Built 26-12: parts A and B, on one branch.
