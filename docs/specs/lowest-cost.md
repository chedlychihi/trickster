<!-- template: spec v4 -->
# The good parts at the lowest cost, for every kind of story (#1190)

Feature: trickster shows what each step costs, makes four savings that touch no check, tests any further saving on finished stories first, and says when a project's files and texts grow.
Targets: none (no screen change).
Threat model: a sloppy agent, never a hostile one. Bug classes: a saving that drops a finding nobody misses, a number that leaves something out, a clean-up that removes what is used.
Goal: the user, 22-12: how can we keep the good parts with minimum spend?
Who: every user of trickster; the conversation that starts agents. Notifications: value 8. Settings: value 9.
Grouped in: #967 (its rest: tokens per story and step).
Not included: a limit that stops work at a price (#84); fewer reviewers, a weaker gate; which model each kind of agent gets (#1101); the hand-overs after a build (#1157).

## Where the cost sits
This project, 20-12 to 23-12: one conversation and 612 agent runs, 477 million units. A **unit** is one token read for the first time: a token read again counts 0.1, written to the cache 1.25 (2 in the main conversation), an answer token 5. The price of the model is not in it.

| By who | Share | | By what | Share |
|---|---|---|---|---|
| Main conversation | 30% | | reading its own history again | 53% |
| Builder | 21% | | taking in something new | 32% |
| Agents without a role (specs, drawings, studies) | 13% | | answering, writing code and texts | 15% |
| Security-reviewer 7%, card-reviewer 7% | 14% | | | |
| Screens (`ux-reviewer`) | 7% | | | |
| Test-writer | 7% | | | |
| Spec critic 4%, shipper 4%, others | 8% | | | |

**The long runs cost most, not the many.** 31 of 612 runs (5%), each reading over 10 million tokens of history again, hold 24% of all cost: at 200,000 tokens of history each further call costs 20,000 units before it does anything.

Per kind of story, from this story's log (tokens at the end of each run, another measure than units):

| Story | Making it | Checking it | What the check found |
|---|---|---|---|
| Screen: board parts, 9 parts and 3 windows | 306,000 + 196,000 | 191,000 | 12 findings, 11 taken |
| Same, round 3 | 113,000 | 149,000 | 11 findings; 3 places had become worse |
| Spec: story model | 596,000 | 144,000 | a second draft, then two specs |
| Build: story pictures | 242,000 + 62,000 ship | 252,000 | nothing, approved at once |
| Texts and gates: screen design care | 629,000 + 60,000 ship | 472,000 | two real ways past a gate, by the dearer reviewer only |

Checks cost 19% to 57% of a story and changed the result in four of five. So nothing is saved on checks here; it is saved on history and on starts.

## The savings

| # | Saving | Today | Saves about | Quality it could lose | How that would be seen |
|---|---|---|---|---|---|
| 1 | A long agent hands over at 150,000 tokens | 31 runs, 24% | 5% | the new one misses why something was done | more fix rounds in stories with a hand-over than without |
| 2 | An agent that rested over 5 min is not woken with a large history; a new one starts from its hand-off | 195 wake-ups, 8.5%: each writes 167,000 tokens again, a new start is 34,000 | 4% | the memory of what it had looked at | a finding that comes back; a file changed back |
| 3 | The main conversation is shortened earlier (question 1) | 30%, 250,000 tokens a call | 8% at 250,000 | a detail said in the chat only | "I told you that": the corrections in the retro log |
| 4 | Agents without a role get one with the tools they need | 67 runs, start 66,000 instead of 34,000 tokens | 1.5% | a tool is missing | the agent says BLOCKED and names it |
| | Together, overlaps taken off | | 15% to 18% | | |

- Basis: 1 and 3 were played through on the recorded runs, with 60,000 and 50,000 tokens for the new start; 2 assumes that a new agent reads half as much again; 4 is counted. All four are estimates until value 6 has measured them.
- The one command after a build (#1157) saves up to 4% more: it replaces most shipper runs.

Weighed and left:

| Idea | Why not |
|---|---|
| Cut long command output | 711 outputs over 20,000 characters, about 2%; a refusal costs a call, which eats the gain |
| Shorter rule texts | about 1%; #1174 rewrites them |
| A cheaper security-reviewer | the cheap one saw the two holes and called them small |
| No critic for a spec | 4%; it found wrong columns, a slow page and an unsafe order before a build |
| Judges with scores instead of a critic | tried 23-12: 233,000 tokens, wrong on the user's taste |

## Use cases
- Wants to know what a story cost and which step → Spec value 1
- Wants the week's three dearest steps → Spec value 2
- Runs long builds without paying for their history → Spec value 3
- Wakes an agent after lunch → Spec value 4
- Wants to leave a step out and know it is safe → Spec value 5
- A saving made the work worse → Spec value 6
- Wants a project to stay small after a year → Spec value 7
- Has another kind of project, no screens, no Codex, and sees only its own rows → Spec value 2

## User journeys
First and daily:
- 1. `trickster runs --cost` 2. a table by step and by story of the last 7 days, the main conversation too. → test: cost-table
- 1. A builder reaches 150,000 tokens 2. it finishes the open test, commits, writes its hand-off, ends 3. a new builder goes on. → test: hand-over
Failure and recovery:
- 1. A saving is on, fix rounds rise 2. the weekly retro says so and it goes back. → test: saving-back
- 1. A session's record cannot be read 2. the table says "3 runs not counted", never a too small sum without a word. → test: cost-table
Another person or machine:
- 1. A teammate's clone 2. its own numbers and settings. → test: cost-table
Leaving and off:
- 1. A setting is 0 2. that saving is off, everything as today. → test: hand-over

## Spec values
1. **What is recorded** (`agent-runs.js`, one row a run in `runs.jsonl`, as today) gains `model`, `calls`, `start` (tokens of the first call), `peak` (largest history) and `handover` (true, from a hand-off). New rows `kind: "main"`: the main conversation's own tokens, once a day and session, by the hook that already ends its turn. Numbers only, never a text.
2. **`trickster runs --cost [--since <7d>] [--story <id>]`**: units by step (spec, tests, build, reviews, screens, ship, conversation) and by story, with the share of each. One line under it: what is not counted. The weekly retro prints the three dearest steps.
3. **Hand-over**: at `handOverAt` tokens a builder, test-writer or drawer gets one line after its next call: finish the open test or part, commit, write the hand-off, end DONE_WITH_CONCERNS "handed over". Once a run, never a stop in the middle.
   - It replaces "about 150 turns or 40 minutes" in the texts, which nothing counted.
   - A reviewer and a critic are never handed over: they end with their whole answer.
   - If the hook cannot see an agent's own tokens, its number of calls stands in for them (60). The build finds that out first.
4. **Wake-up**: a message to an agent that ended over 5 minutes ago with more than `wakeUpTo` tokens is refused once, with the line for a new start and its hand-off file. `Keep: <why>` at the start of the message passes. A running agent is never touched.
5. **A role for the rest**: new agent `spec-writer` (reads, writes specs, no other tools). Drawings go to the `ux-reviewer`, wide searches to `explore-cheap`; the skill names no agent without a role any more.
6. **Trial before a step is left out or made cheaper** (**ablation test**: leave one thing out and see what breaks):
   1. Take ten finished stories of that kind whose findings are known, at the commit before the check.
   2. Run the cheaper form there. It does not know the old findings.
   3. Compare by name: which of the findings that led to a change does it miss?
   4. It may replace the step only if it misses no blocking one and at most one in ten of the others.
   5. The result is a row in `docs/rules/cost-trials.md`: date, form, cost before and after, missed, decision. No scores.

   After a saving is on, the retro compares two weeks before and after: fix rounds a story, faults found after the merge, stories reopened, corrections by the user. One of them a quarter worse, on at least ten stories: question 2 says what happens.
7. **Small projects stay small** (**housekeeping**), in every project. Already there: the size limit for a changed text, the line limit for code, copied functions, the clean-up after a merge, the archive of old stories, the fold of finished specs. New is only the sight of the whole:
   - `trickster doctor --size`: a row a top folder: files, size, growth in 30 days; then the ten largest files, texts nobody names and code nobody uses (`trickster map uses`), folders over `folderFiles` files.
   - The daily run keeps the numbers. More than 10% growth in 30 days, or a folder over the limit: one idea with the three worst, not again for 30 days.
   - It never removes anything (question 3). Here: 270 specs in one folder, 76 over the limit, 14 MB of pictures.
   - A builder's report names each new file with its reason; the card-reviewer asks for one that could have been a few lines in an old file.
8. **Told to the user**: once a week, in the retro, one line: "This week 15% less than before the savings; fix rounds the same."
9. **Settings**, a clone's own, in `work.profiles.<name>`; 0 is off:

   | Key | Default | Light |
   |---|---|---|
   | `handOverAt` (thousand tokens) | 150 | 150 |
   | `wakeUpTo` (thousand tokens) | 80 | 80 |
   | `folderFiles` | 150 | 150 |

## Per kind of story
| Kind | What changes | What stays |
|---|---|---|
| Screen | the drawer hands over between parts; a confirm run is a new start with the critique file when 5 minutes are over | the fresh reader, both reads |
| Spec | `spec-writer`; long rewrites start new from the draft and the critique | the critic, the user's round |
| Build, fix | hand-over; a fix round after a pause is a new builder with the list | tests first |
| Review | none | two reviewers on risky work, their models |
| Docs, texts | none | one reader |

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Numbers: the richer rows, the table | 2 |
| B | Hand-over, wake-up, the new role | 3 |
| C | Trial and the look back in the retro | 1 |
| D | `doctor --size` and its daily line | 2 |

One PR. The parts are its checklist; A is built first, so B can be measured.

## Touches
**Files and callers**: `scripts/lib/agent-runs.js` (caller `scripts/hooks/agents-status.js`); `bin/trickster.js` (`runs`); new `scripts/lib/cost.js`, `scripts/hooks/agent-size.js`, `scripts/checks/size.js`; `hooks/hooks.json` (SendMessage); `scripts/checks/doctor.js`; `scripts/story/daily.js`; `scripts/story/retro.js`; `scripts/lib/config-work.js`
**Texts**: new `agents/spec-writer.md`; `agents/builder.md`, `agents/test-writer.md`, `agents/card-reviewer.md`, `skills/orchestrate/notice.md`, `skills/orchestrate/ux-round.md`, `skills/orchestrate/ux-read.md`, `skills/retro/SKILL.md`; new `docs/changes/1190-lowest-cost.md`
**Old tests**: those of the run log, the retro, the daily run, the profile settings, and the lists of agents and hooks; by file at the critic's read
**Lanes**: lib, story, unit, docs, install (a new hook entry)
**Build items**: 8
**Route**: risky (hooks)
**In flight**: agent settings (#1101) lists the kinds: `spec-writer` joins it; speedometer (#1178) shows time, not cost, and reads the same rows; the structured texts (#1174)

**Reuse**: `tokensOf`, `sumUsage`, `readHandoff`, the retro's log, `docSize`, `near-copies.js`, `trickster map uses`. New: none exists that turns tokens into one comparable number.

## Alternatives and non-goals
| Rejected | Why |
|---|---|
| Count in money | prices change and a subscription has none; units compare steps |
| A smaller limit for the hand-over, 100,000 | three times the hand-overs for no gain: each new start eats it |

## Design probe
Uncovered: Codex runs use another account and are not in the numbers → named in the table's last line.
General form: one unit for every step; one way to test leaving a step out.
Wins: about a sixth less for the same checks.
Cost: one hook call after an agent's tool call, one row a run; a trial costs ten cheap runs.
Changeability: weights and steps are one table in `cost.js`.

## Rollout
- Rows gain fields; old rows count without them. No config or state format change.
- Order: numbers first, one week, then the savings on; so before and after exist.

## Contract
| Item | Change |
|---|---|
| `runs.jsonl` | new fields, new kind `main` |
| `trickster runs --cost`, `trickster doctor --size` | new |
| three settings, agent `spec-writer`, hook on SendMessage | new |

## Test plan
Journey cost-table (`test/lib/cost-table.test.js`):
  1. Runs of three roles, one resumed twice, a conversation → each token counted once, shares sum to 100, the story's own table
  2. An unreadable record, an old row without the new fields → counted as "not counted", no crash; no text of a session in the output
Journey hand-over (`test/story/hand-over.test.js`):
  1. A builder passes the limit → one line, once; a reviewer → none; setting 0 → none
  2. The hook cannot see tokens → the number of calls decides
  3. A message to an ended agent: after 5 minutes and large → refused once with its hand-off; small, running, or `Keep:` → passes; race: two messages at once → one refusal each, nothing lost
Journey saving-back (`test/story/saving-back.test.js`):
  1. Ten stories before and after, fix rounds a quarter higher → the retro names the saving and does what question 2 says; nine stories → only "too few to say"
Journey size-line (`test/unit/size-line.test.js`):
  1. A folder grows 12% → one idea with three names; the next day none; no history yet → no idea
  2. A project without `docs`, a folder with spaces and accents, a link → no crash, links not followed
Rules (`test/unit/cost.test.js`): the weights; a run without usage; the steps of unknown roles
Test files: `test/lib/cost-table.test.js`, `test/story/hand-over.test.js`, `test/story/saving-back.test.js`, `test/unit/size-line.test.js`, `test/unit/cost.test.js`

## Status
- 23-12: draft, not read by a critic, not agreed. Next: critic, then the questions. Built after the story model.

## Questions for the user
1. **When is the main conversation shortened?** It is Claude Code's own setting; trickster only shows what it costs.
   - At 250,000 tokens (Recommended): about 8% less. Example: a wish from the morning is found in the story's log, not in the chat.
   - At 200,000: about 10% less, shortened more often.
   - As now, 400,000: nothing is lost from the chat, nothing saved.
2. **A saving made the work worse. What happens?**
   - It is switched off by itself and you are told in one line (Recommended). Example: "Hand-over is off again: 2.6 fix rounds a story instead of 1.9."
   - The user is asked first; the worse work goes on until the answer.
3. **May trickster tidy by itself?**
   - No, it names the worst and you say yes (Recommended). Example: "76 specs are too long; fold the 40 finished ones?"
   - Yes for finished specs that are folded into a page; git keeps the originals. Less to answer; a fold can lose a detail nobody checks.
