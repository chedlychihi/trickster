<!-- template: spec v4 -->
# Night start (#1318)
Feature: A night or Away starts with its stories listed and its open questions asked
Targets: none (no screen change)
Goal: the owner answers what would block a story before leaving, instead of finding it undone on return.
Concepts: design pre-flight check, default on timeout; implementation none known; code none known
Who: the owner, at the start of each night run and each Away block.
Flow:
  1. Owner types "night run until 07:00" → today's switch reply, then always first: the story table and one message with every open question, each with a recommendation, and a time.
  2. `ready` stories start at once; only a story with an open question waits, for the answer or "skip".
  3. The session starts a background timer of `prepWaitMinutes`; any later wake-up after the printed time (notice, report, message) counts too.
Who can do what: only the owner's own message sets `nightRun` (unchanged); only the main conversation asks and writes answers down; a subagent does neither.
Created / changed: one run marker, `<state>/prep.json`. Answers are written by today's commands (`story spec-ready`, `story log --kind decision`), after the answer.
Ends / cleanup: the wait ends at answer, "skip", the first wake-up after the time, "night run off" or "back"; the run marker goes with its run.
Settings: `work.profiles.<name>.prepWaitMinutes`, 0-60, default 10 (0: do not wait).
Notifications: one table and one question message per start, never repeated.
Reuse: `assess` (`scripts/story/spec-ready.js`), `startsOf` and `lines` (`scripts/story/next-start.js`), `readRefusal` (`scripts/story/spec-ready.js`), `heldBig` (`scripts/story/spec-parts.js`), `openProposals` (`scripts/story/needs-you.js`), skill `questions` (sources and how an answer closes; one message instead of the question tool), `wordsOf` (the night phrase hook, `scripts/hooks/`), "Unattended" and "Night run" (`skills/orchestrate/modes.md`).
Not included: a new switch, a delayed switch, a change to who may set it, a dashboard view, any merge rule.
Open questions: see "Open questions, decided".

## Behaviour
"The night starts" means the unattended work starts. The switch is set by the phrase at once, as today. Merges are not held during the wait.

| Case | What happens |
|---|---|
| Owner already gone | `ready` stories run; the others take the defaults below at the timeout |
| Away | same list and questions; `work --away` still runs first, so its Allow tap happens while the owner is there |
| Away block (`skills/orchestrate/SKILL.md`, "Leaving") | the list comes before its spec questions; no second round |
| Work already running | agents go on, nothing is stopped; their rows end `, running` |
| Phrase typed again in the same run | the new time replaces the old one; the marker stops a second table, question or timer, also after `/clear` |
| Nothing ready | the questions are still asked; if nothing can start afterwards, say so: "night run off" ends the run |
| No story above the line | one line saying so |
| Phrase refused (bad cap) or "night run off" | no list; a pending round is dropped |

### A story with an open point, at the timeout or "skip"
| Open point | Then |
|---|---|
| Spec missing or no critic yet (not asked) | trickster writes the spec and runs the critic beside the work, then takes the recommended answers |
| Only the owner's yes missing (asked now) | `trickster story spec-ready <id> --unattended`; the session adds the worktree first |
| Proposals | today's unattended rule (`modes.md`) |
| Round-cap question | cannot be answered from chat while the run is on (`scripts/story/cli-inbox.js:58`): its row prints `trickster story answer <id>.<n> "<answer>"` for the owner's terminal; at the timeout `--unattended` |
| `needs` line, or no recommendation | left out; it stays on the story and the recap names it |

A late answer applies to every story not yet built. Writing a decision while an agent works is refused today (`scripts/story/call-log.js:51` logs only notes): story #1299 lands before Part B.

## The list: `trickster story orchestrate --ready`
One row per open story above the line, in line order: no agent, no GitHub call. The file holds no rules of its own: readiness is `assess` and `readRefusal`; risky, hold, waits, places and shared files come from `startsOf`, "too big" from `heldBig`.

| Row | When (first match) |
|---|---|
| `needs your answer: <n> questions` | a `needs` line, open proposals, a round-cap step, a spec that lacks only answers or the yes, or "values changed since the owner agreed" |
| `trickster writes its spec first` | spec missing or no critic yet |
| `ready, no spec needed` | a kind outside `prGate.testsFirst` (`needsTests`, `scripts/story/cards.js`) |
| `trickster finishes its spec first: <line in plain words>` | any other line of `assess` or `readRefusal`; the session handles it at once |
| `ready` | neither gives a line |

- `ready` means it starts tonight. A story on hold, waiting for another or left out (risky route, too big) says that instead and is counted apart; a running one ends `, running`.
- "All places taken" and "shares <file>" read `ready, starts after #n` or `ready, waits for a place` and count as ready.
- Question text, read only for rows that need an answer: the spec's `## Open questions`, its `## Critique` lines marked `owner`, open proposals, the `needs` line, the round-cap step.
- Last lines: the counts; the auto merge switch line; `no answer by HH:MM: the recommended answers are taken`.

## Use cases
- Owner types the night phrase and wants to unblock stories first → Spec value 1
- A story lacks its spec or the owner's yes → Spec value 2
- Owner leaves right after typing → Spec value 3
- Owner says "away until 12" → Spec value 4
- Owner types the phrase during work, or again → Spec value 5
- Nothing is ready → Spec value 6
- A project wants a shorter or no wait → Spec value 7
- Owner wants the phrase to wait with the switch itself → Not included

## User journeys
First and daily:
- 1. Phrase typed 2. table and questions 3. ready stories start 4. answers 5. the rest starts → test: unattended-prep
Failure and recovery:
- 1. Phrase typed 2. owner leaves 3. first wake-up after the time 4. defaults taken, owner-only stories left out and named → test: unattended-prep
Another person or machine: none: same as First and daily above
Leaving and off:
- "night run off" or "back" during the wait drops the round → test: unattended-prep

## Spec values
1. The list and the question message come first, always; then `ready` stories start at once.
2. Only a story with an open question waits, for the answer or "skip"; stories that read `trickster writes its spec first` start their spec and critic at once.
3. The session starts a background timer of `prepWaitMinutes`, and any later wake-up counts too: after the stated time, recommended answers are taken and owner-only points leave their story out.
4. Away uses the same list, questions and wait.
5. Running work is never stopped; a second phrase in the same run asks nothing again.
6. With nothing ready the run still starts and says so.
7. The wait is `prepWaitMinutes` of the work profile, default 10.
8. The `nightRun` switch and the owner's proof are unchanged.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | `story orchestrate --ready` | 2 |
| B | the preparation: hook line with its marker, `work --away` line, rule texts, the knob | 4 |

A ships alone (a command). B needs A and story #1299.

## Touches
**Files and callers**

| Part | File | Change | Callers |
|---|---|---|---|
| A | `scripts/story/ready-list.js` (new) | rows and counts | `orchestrate.js` |
| A | `scripts/story/orchestrate.js` `main` | `--ready` flag | `scripts/story/cli-cards.js` |
| B | `scripts/story/ready-list.js` | run marker: new run or the same one (same while the stored end is ahead) | hook, `work/cli.js` |
| B | `scripts/hooks/guided-collab.js` | on a night phrase from the owner (no `agent_id`) with the run on: once per run, one line "run `--ready`, then modes.md"; "night run off" and "back" drop the marker | `hooks/hooks.json` (after the phrase hook) |
| B | `scripts/work/cli.js` `main` | the same line after `--away` starts | `bin/trickster.js` |
| B | `skills/orchestrate/modes.md` | one entry "Before a night or Away"; replaces "Phrase with no round"; the session starts a background timer of `prepWaitMinutes`, any later wake-up counts too | skill `orchestrate` |
| B | `skills/orchestrate/SKILL.md` "Leaving" | the list before the spec questions | skill `orchestrate` |
| B | `scripts/lib/config-work.js` `PLAN_DEFAULTS`, `knobs` | `prepWaitMinutes` | `profileOf` readers |
| B | `scripts/settings/ready-table.js` | its settings row | `trickster settings` |

**Safety gate code**: the night phrase hook, `scripts/lib/switches.js` and `ask-gate.js` are not changed.

**Gone or changed**: changed `"Phrase with no round"` (B)

**Old tests**

| Test file | Do | What | Part |
|---|---|---|---|
| `test/lib/night-over-questions.test.js` | keep | same hook, other prompt | B |
| `test/unit/work-profiles.test.js` | keep | added output line only | B |
| `test/unit/switch-chat-words.test.js` | keep | the phrase is unchanged | B |

**Lanes**: those the files select
**Build items**: 6
**In flight**: story #1299 (decision log while agents work) lands before B; check open PRs again before build.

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
Cost: one command and one message per start; stories with an open question wait up to 10 minutes.
Changeability: reasons stay in their commands, rows in `ready-list.js`, the wait in one knob, the conduct in one rule entry.
Loop: the phrase or `work --away` opens it; answer, "skip" or a wake-up after the time closes it; the recap lists what was left out.

## Rollout
- No migration: the knob is optional and a missing marker means a new run.
- An older pinned copy has no `--ready` and no hook line: it behaves as today.
- A config that sets `prepWaitMinutes` needs the version with Part B.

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
  7. Phrase typed again with a new time → no second preparation line; after "night run off" → one again
  6. No story above the line → one line
Rules (unit tests, `test/story/ready-list.test.js`): row order of causes; an `assess` line that matches no other row never reads `ready`; kind Other reads `ready, no spec needed`; held, waiting and left out counted apart; a round-cap row prints its command.
Not tested by code (rule text): the one message, the timer and the wake-up, the defaults taken.
Test files: `test/lib/unattended-prep.test.js`, `test/story/ready-list.test.js`

## Open questions, decided
The owner answers none tonight; each takes the recommended option.

| Question | Taken | Other option |
|---|---|---|
| Does the switch wait for the answers? | no: the switch is as today | hold the switch (safety gate code) |
| Do ready stories wait for the answers? | no, they start at once (decided at night; the owner can turn it back) | all work waits |
| How long without an answer? | 10 minutes, the rule's value today, as a profile knob | a fixed value |
| Only the owner's yes missing, unanswered? | build it on recommended answers (today's unattended rule) | leave it out |
| How many questions? | all in one message, numbered | at most 4, the rest skipped |
| Which stories? | open ones above the line | the whole list |

## Critique
Critic: spec-reviewer 26-12 at 0411fe76, 8 findings
- 1: → Spec value 1, 2, 3
- 2: → Spec value 3; two rows under "A story with an open point"
- 3: → Spec value 3; the round-cap row, story #1299 before Part B, merges not held
- 4: → Spec value 1; "The list", unit test for kind Other
- 5: → Spec value 1; rows in plain words, all causes
- 6: → Spec value 1; Reuse, no rules in the list file
- 7: → Spec value 1; question sources under "The list"
- 8: → Spec value 5, 7; run marker tested, knob in Part B

Critic: spec-reviewer 26-12 at 898c2218, 3 findings
- 9: → Spec value 2, 3; the `modes.md` row in Touches
- 10: → Spec value 1; the "finishes its spec first" row and its unit test
- 11: → Spec value 1; reasons from `startsOf` and `heldBig`, `awayPlan` dropped
Owner: recommended answers, unattended 26-12, values 4b2cefd6, main 9fc70490c

## Status
Drafted 26-12, the findings of both critic reads taken. Not tried: nothing was built or run.
