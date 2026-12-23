<!-- template: spec v4 -->
# The good parts at the lowest cost, for every kind of story (#1190)

Feature: every agent starts with less, a long agent hands over in time, and one command shows what each step costs. No check is touched.
Targets: none (no screen change).
Threat model: a sloppy agent, never a hostile one. Bug classes: an agent without a tool it needs, a hand-over that loses why something was done, a number that leaves something out without saying so.
Goal: the user, 22-12: the good parts with minimum spend.
Who: every user of trickster; the conversation that starts agents. Notifications: none new. Settings: value 6.
Grouped in: #967 (its rest: tokens per story and step).
Not included: a limit that stops work at a price (#84); fewer reviewers, a weaker gate; which model each kind of agent gets (#1101); the steps after a build (#1157).

## Where the cost sits
**One heavy project** (this one, 20-12 to 23-12): 483 million units, each message counted once. Another project has other shares; `runs --cost` shows its own.
A **unit** is one token read for the first time. Read again: 0.1. Written to the cache: 1.25 (2 in the main conversation). Answer: 5. The price of the model is not in it.

| By who | Share | | By what | Share |
|---|---|---|---|---|
| Main conversation | 29% | | reading its own history again | 53% |
| Builder | 22% | | taking in something new | 32% |
| Agents without a role | 13% | | answering, writing | 15% |
| Security-reviewer, card-reviewer | 7% each | | | |
| Screens, test-writer | 7% each | | | |
| Spec critic 5%, shipper 4% | 9% | | | |

- **The long runs**: about 5% of the runs hold about 24% of the cost.
- **The fixed start**: what stands in front of every single call before any work: 18% (main conversation 8%, agents 10%).
- **Checks** changed the result in four of five stories looked at: nothing is saved there.

## The fixed start, measured
Sizes in tokens. The totals are read from the records; the parts share the total by their length, so each part is an estimate. Only the skill list of an agent was measured directly.

| Part | Main conversation | Agent with a role | Agent without a role | Who can cut it |
|---|---|---|---|---|
| Claude Code's own tools | 20,700 | 9,400 | 12,000 | nobody; the role file names them |
| Tools of the desktop app (sessions, PRs, browser pane) | 20,000 | 0 | 10,000 | the user |
| Tools and texts of other connectors | 13,500 | 0 | 11,000 | the user |
| Names of tools not loaded yet | 3,600 | 0 | 4,500 | the user (fewer connectors) |
| **Skill list** (13% of it is trickster's) | 9,100 | **11,400** | 11,400 | trickster for agents; the user for plugins |
| Role and system text | 10,300 | 3,500 | 1,200 | nobody |
| `CLAUDE.md` | 1,800 | 2,300 | 2,300 | the project |
| Memory list | 2,900 | 3,600 | 3,600 | the user |
| Texts of the user's style plugins | 4,400 | 2,900 | 2,900 | the user |
| Skills used before the shortening, list of agents | 10,300 | 0 | 0 | nobody |
| Brief and the rest | 0 | 2,900 | 5,000 | nobody |
| **Total** | **96,000** (54 shortenings, 77,000 to 104,000) | **33,000 to 36,000** | **64,000** | |

- Proof for the skill list: the `screens-checker` (4 runs) has no `Skill` tool, gets no list and starts at 21,600 tokens; every role with the tool starts at 33,000 or more.
- The main conversation used the browser pane 28 times and the drawing connector 9 times; never artifacts, documents, Context7, terminal, computer use, Chrome, mail, Canva.

## The savings

| # | Saving | Saves about | What could get worse | How it is seen |
|---|---|---|---|---|
| 1 | Reviewers, critic, ux-reviewer, shipper and ci-fixer start without the skill list (value 1) | 2.5% | one does not find a skill | it says BLOCKED and names it |
| 2 | Specs and studies get a role instead of an agent with every tool (value 2) | 1.5% | a tool is missing | the same |
| 3 | A long agent hands over (value 3) | 5% | the new one misses why something was done | `slipBuilder` in the retro |
| 4 | A rested agent is not woken (value 4) | 1.5% to 4% | the memory of what it looked at | the same finding comes back |
| | **Together, what holds** | **about 10%** | | lowest numbers, overlaps taken off |
| 5 | The user switches off what they never use (value 5) | 1.5% more | a connector is missing one day | they switch it on again |
| 6 | The main conversation is shortened earlier (question 1) | 0 to 6%, not counted above | a detail said only in chat | the user has to repeat something |

- 3 was played through on the recorded runs, 1 and 2 are counted from calls and start sizes, 4 assumes that a new agent reads up to half of the old history again.
- 6 depends on where a shortened conversation starts again. Today that is about 160,000 tokens after a shortening at 367,000, and 104,000 to 112,000 after one at 270,000 to 315,000. At 250,000 it saves 5.6% when it starts at 100,000, 2.5% at 130,000, and loses at 165,000.

## Use cases
- Wants to know what a story cost and which step → Spec value 7
- Runs long builds without paying for their history → Spec value 3
- Wants a reviewer to start small and miss nothing, for every kind of story → Spec value 1
- Wants to know what to switch off → Spec value 5
- Comes back to an agent after lunch → Spec value 4
- Sees whether a saving made the work worse → Spec value 8
- Wants files and folders to stay small after a year → Spec value 9

## User journeys
First and daily:
- 1. `trickster runs --cost` 2. a table by step and by story of the last 7 days, the conversation too. → test: cost-table
- 1. A builder reaches 150,000 tokens 2. it finishes the open test, commits, writes its hand-off, ends 3. a new builder goes on. → test: hand-over
Failure and recovery:
- 1. A record is gone or broken 2. the table says "3 runs not counted", never a too small sum without a word. → test: cost-table
Another person or machine:
- 1. A teammate's clone 2. its own numbers and its own setting. → test: cost-table
Leaving and off:
- 1. `handOverAt` is 0 2. nobody hands over by size. → test: hand-over

## Spec values
1. **No skill list for roles that do not need it.** `Skill` leaves the `tools:` line of card-reviewer, security-reviewer, spec-reviewer, ux-reviewer, pr-shipper and ci-fixer.
   - Where a role text says "skill X" it says `trickster rule skill:X`, which prints the same text today.
   - Builder and test-writer keep it: a project's own skills may be needed there.
2. **A role for specs and studies**: new `agents/spec-writer.md`, tools Read, Grep, Glob, Bash, PowerShell, Edit, Write, WebFetch. Drawings go to the `ux-reviewer`, wide searches to `explore-cheap`. The texts start no agent without a role any more.
3. **Hand-over**: at `handOverAt` tokens the agent gets one line after its next tool call: finish the open test or part, commit, write the hand-off, end DONE_WITH_CONCERNS "handed over". Once a run, never a stop in the middle.
   - Who: builder; test-writer; the ux-reviewer's drawing runs (brief starts with `Problems:`, `Parts:`, `Screen:` or `Improve:`); spec-writer; agents without a role.
   - Never: a reviewer, a critic, a draft read, a picture check. They end with their whole answer.
   - It lives in the existing `agents-status` hook, which already runs after each tool call of an agent, and reads the size with `contextEntry`.
   - It replaces "about 150 turns or 40 minutes" in the texts, which nothing counted.
4. **A rested agent**: one line in `notice.md`: "An agent that stopped more than 5 minutes ago is not woken: start a new one from its hand-off. Reviewers and critics are exempt." No hook, no setting. Lines there that send a fix to "the same builder" say the same.
5. **What only the user can switch off** is said once, in the change note, with the table above: connectors never used, plugins never used, the length of the memory list. trickster changes none of it.
6. **Setting**: `work.profiles.<name>.handOverAt`, in thousand tokens, default 150, 0 is off. The only one.
7. **`trickster runs --cost [--since <7d>] [--story <id>]`**: units by step (spec, tests, build, reviews, screens, ship, conversation) and by story, with shares.
   - It reads the session records when asked, line by line (`lines()` of `transcript.js`: the main record here is 274 MB), and counts each message id once over all files.
   - Role and story come from today's rows in `runs.jsonl` by the agent's id. No new field, no row for the conversation, no hook.
   - The conversation's share is one step; it is not split over stories.
   - Last line: what is not counted (records gone or unreadable, Codex, which uses another account). Numbers only, never a text of a session.
8. **The retro** shows cost a story, this period and the one before. Whether the work got worse is `slipBuilder` in `docs/specs/role-quality.md`. It draws no conclusion and switches nothing.
9. **Files and folders stay small** (**housekeeping**): one line at the end of `trickster doctor --audit`, for example: `size: 2,151 files, 27 MB; most files docs/specs (272); largest docs/specs/pictures (13 MB)`. Tracked files only. It is information: never a problem, never a red audit. The weekly retro reads the audit already.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Hand-over by size | 1 |
| B | Smaller starts: role files, `spec-writer`, texts | 2 |
| C | `runs --cost`, the retro's line | 2 |
| D | The size line in the audit | 1 |
| E | Every role has a caller (`role-quality.md`, built first) | 4 |
| F | The spec writer's caller and trial (same file) | 1 |
| G | What slipped past, in the retro (same file) | 1 |

One PR. **A starts with a proof**: in a live run the hook must reach the agent's own record. Known so far: the record is at `<session>/subagents/agent-<id>.jsonl` while the agent runs, `agents-entry.js` already builds that path, and `contextEntry` returns nothing for it today because it skips every line marked as an agent's. It gets an option for that. If the record is not reachable in a live run, A ends there and the user is told; no substitute by counting calls.

## Touches
**Files and callers**: `scripts/hooks/agents-status.js`; `scripts/hooks/context-size.js` (caller `guided-collab`); `scripts/hooks/agents-entry.js` (its path, shared); `scripts/lib/runs.js`; new `scripts/lib/cost.js`; `scripts/story/retro.js`; `scripts/audit/run.js` and `bin/trickster.js` (`audit`); `scripts/lib/config-work.js`
**Files of E to G**: new `scripts/story/roles-due.js`; `scripts/story/cli-status.js`, `retro-lenses.js`, `retro-log.js`, `learn.js`, `learn-apply.js`, `facts.js`, `workflow-map-others.js`, `workflow-map-steps.js` (all `scripts/story/`); `scripts/checks/doctor.js`; `scripts/hooks/agent-slots.js`; `hooks/band/rows.mjs`; the rest in `role-quality.md`
**Texts**: new `agents/spec-writer.md`; the six role files of value 1; `agents/builder.md`; `skills/orchestrate/notice.md`; `skills/feature-build/SKILL.md`; new `docs/changes/1190-lowest-cost.md`
**Old tests**: `test/docs/phase4b-docs.test.js`, `test/docs/phase4b-docs-targets.test.js`, `test/docs/fewer-tokens.test.js` (role files); `test/story/phase4-audits.test.js`; `test/story/session-checkpoint-warn.test.js`; `test/unit/work-profiles.test.js`; `test/unit/budgets.test.js` (hook time)
**Lanes**: lib, story, unit, docs
**Build items**: 6
**Route**: risky (a hook)
**In flight**: agent settings (#1101) lists the kinds: `spec-writer` joins it; #1157 and the structured texts (#1174) edit `notice.md` too

**Reuse**: `contextEntry`, `delivered()`'s path, `lines()`, `readAgentRuns`, `trusted`, `trickster rule skill:`. New: none exists that turns tokens into one comparable number (`cost.js`).

## Alternatives and non-goals
| Rejected | Why |
|---|---|
| Shorten the conversation at 200,000 | at today's restart sizes it loses |
| A trial with old stories before a step is left out, `cost-trials.md` | no step is left out here, and it would accept one missed finding in ten |
| Switch a saving off by itself when fix rounds rise | with ten stories that is mostly chance |
| `doctor --size`, a daily idea, a folder limit | one line in a report people read already does it |
| Remove PowerShell from the roles (3,800) | on Windows without Git Bash the agent would have no shell |

## Design probe
Uncovered: a project whose own skills a reviewer should know → its brief names the file.
General form: a role starts with only what its job needs.
Wins: about a tenth less with the same checks.
Cost: one file read after each agent tool call; `--cost` takes some seconds on a large record.
Changeability: weights and steps are one table.

## Rollout
- No state or config format change; the setting is optional.
- **One comparison by hand, once** (the user agreed): one screen story is drawn twice, with the whole way and with one step left out. The user sees both results without knowing which is which. The result is a decision on the story. No product code, no file of its own.
- Undo: `handOverAt` 0; the role files are texts.

## Contract
| Item | Change |
|---|---|
| `trickster runs --cost`, agent `spec-writer`, `handOverAt` | new |
| `trickster doctor --audit` | one more line; exit code as today |
| `runs`, `runs --last`, `runs.jsonl` | unchanged |

## Test plan
Journey cost-table (`test/lib/cost-table.test.js`):
  1. Three roles, one resumed, a conversation continued in a second file → each message once, shares sum to 100, the story's own table
  2. A missing record, a torn line, a record over 50 MB → counted or named "not counted"; no session text in the output; an empty project → "nothing recorded"
Journey hand-over (`test/story/hand-over.test.js`):
  1. A builder passes the limit → one line, once, also with two tool calls at the same moment; 0 → none
  2. card-reviewer, critic, a ux-reviewer with a draft read → none; with `Parts:` → one
  3. No record, a path outside Claude's folder → no line, no error, the tool call goes on
Rules (`test/unit/cost.test.js`): the weights; a run without usage; an unknown role
Texts (`test/docs/small-starts.test.js`): the six roles have no `Skill` and name no skill without its command; each command prints a text
Size line (`test/unit/size-line.test.js`): names with spaces and accents; a link is not followed; a clean audit stays exit 0
Test files: `test/lib/cost-table.test.js`, `test/story/hand-over.test.js`, `test/unit/cost.test.js`, `test/docs/small-starts.test.js`, `test/unit/size-line.test.js`

## Status
- 23-12: second draft after the critic, not agreed. Next: the question. Built after the story model.

## Critique
Critic: spec-reviewer at 92ad14f7d187591f2898762fc76888e119289393, 7 findings
- 1 taken: shortening saves 0 to 6%, a week's trial at 250,000, the total is lower → The savings, question 1.
- 2 taken: the fixed start is listed and cut first → The fixed start, values 1, 2, 5.
- 3 taken: `--cost` reads the records when asked, no new rows → value 7.
- 4 taken: no automatic trial; the comparison by hand stays as a job → value 8, Rollout.
- 5 taken: one line in `notice.md`, reviewers exempt → value 4.
- 6 taken: roles named, the existing hook, proof first → value 3, Parts.
- 7 taken in its smallest form: the user wants it here, so one line in the audit → value 9.
Owner: recommended answers, unattended 23-12, values 9da84620, main 571073bcd

## Questions for the user
1. **May the main conversation be shortened at 250,000 tokens for one week, as a trial?** It is Claude Code's own setting; trickster only measures it.
   - Yes, one week (Recommended). It saves between nothing and 6%; after the week `runs --cost` shows which. Example: a wish you said in the morning is then found in the story's log, not in the chat.
   - No, it stays at 400,000. Nothing said in the chat is shortened away earlier, and nothing is saved here.
