<!-- template: spec v4 -->
# Count everything first, so the savings can be measured (#1247)

Feature: time and tokens of every agent, check and main conversation are recorded, and one command shows them.
Targets: none (no screen change).
Threat model: a sloppy agent, never a hostile one. Bug classes: a run counted twice, a sum that leaves something out without saying so, a guessed story, a slower hook.
Goal: see what each story costs, so a saving can be proven.
Concepts: problem cost attribution; design none known; implementation incremental log reading (a saved read position); code the run log `runs.jsonl`, command `runs`
What it is: trickster writes down how long every piece of work took and how much AI usage it cost, and one command shows it.
Why: today part of it is not written down and part is counted several times, so no saving can be proven.
How it works for you: it records by itself; when something is built, green or merged you hear how long it took, and you can turn on tokens too.
What changes: the numbers become right and complete, a new command shows them per story, and no check or workflow step changes.
Who: every user of trickster, without setting anything up.
Flow:
  1. The user types `trickster runs --story 1247` → one table of agent runs, main conversation and checks, with what was not measured.
  2. A story is built, goes green or is merged → the main conversation says `took 12 min` (tokens too, if turned on).
Who can do what: everyone with the project may read and record; nobody may switch recording off (agreed).
Created / changed: rows in `<state>/runs.jsonl` (numbers, ids, role, story; no text of a session); `<state>/main-read.json` (read position per session record).
Ends / cleanup: rows go after `state.retentionDays` (30) like today; a read position goes with its session record.
Settings: `runTokens` `off` | `on`, default `off`, in `/trickster:settings`.
Notifications: none.
Reuse: `appendAgentRun`, `sumUsage` (`agent-runs.js`), `lines()` (`transcript.js`), `appendRun`, `runs` (`runs.js`), `push` (`agents-status-lib.js`), `afterMerge` (`worktree-do.js`), the settings table. New: no code splits a record by story (`cost.js`).
Not included:
- The code map delivered with each job (later part).
- Hand-over by size (later part).
- Shorter texts and smaller starts for agents (later part, with #1174).
- A step's cost on the board (#1312).
- A row for the CI run that `ship` starts and `merge` waits for: one build item more than the limit of 4.
Open questions: see the last section.

## Measured today
This project's `runs.jsonl`, 26-12: 15,554 rows; agent rows since 01-12.

| Finding | Number | Cause | Fixed by |
|---|---|---|---|
| A resumed agent counts its whole record again | 1,201 agents, 2,702 of 2,702 pairs only grow; plain sum 26.1 billion tokens, right sum 9.7 | `tokensOf` reads the whole record at each stop | value 2 |
| Rows of Claude Code's own helper | 4,279 of 10,106 agent rows, no tokens, time or story | written at every stop, skipped on read | value 1 |
| Real agent run without tokens | 14 of 5,827; 5 of 6 records found are 52 to 152 MB | `trusted` refuses over 50 MB | value 1 |
| Real agent run without story | 276 of 5,827 (159 without a role) | the brief names none | shown as shared |
| Real agent run without time | 25 | no recorded start | shown as not measured |
| Main conversation | 0 rows; its records reach 490 MB | nothing records it | value 1 |
| Local checks without story | 576 of 1,004 | only an end check keeps it | value 1 |
| Test runs with a story | 0 of 2,715 | the command takes none | stays shared |
| Same GitHub check, same result, written again | 9 of 205 rows | the command was run again | value 2 |
| CI run started by `ship` | no row | only `check --github` writes one | not included |
| Codex jobs | no rows; 72 of 88 job logs hold `tokens used` | nothing records it | value 1 |
| Agent record without a row | 6 of 1,721 (7 days) | not looked at; some may still run | not fixed |

## The earlier spec
The draft of 23-12 (removed in commit 32e07b93): its points left for later are under Not included.

## Use cases
- Wants to know what a story cost and in which run → Spec value 3
- Wants to prove a saving, before against after → Spec value 3
- Hears how long it took without asking → Spec value 4
- Wants tokens beside the time → Spec value 5
- Builds in the main conversation (Light) → Spec value 1
- Wants to trust a sum → Spec value 2

## User journeys
First and daily:
- 1. Work on a story 2. `trickster runs --story <id>`. → test: record-all
- 1. A story is merged 2. the user hears the time. → test: took-line
Failure and recovery:
- 1. A record is gone, broken or a turn is interrupted 2. the next `runs` or merge reads from the saved position; what cannot be read says `not measured`. → test: record-all
Another person or machine:
- 1. A teammate's clone 2. its own rows and setting; no tokens in lines unless turned on there. → test: took-line
Leaving and off:
- 1. `runTokens` off 2. time only; recording goes on. → test: took-line

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Record everything once | 1 |
| B | `runs --story` / `--since` | 1 |
| C | The "took" line | 1 |
| D | The tokens setting | 1 |

## Spec values
1. **Everything listed here is recorded, silently, for every user.**
   - Agents: as today, without the 50 MB limit, read line by line. A helper with no role, tokens or time writes no row.
   - Main conversation: no hook. `runs` and each merge read what the session records gained (this project's Claude folders, checkout and worktrees): one row per session, story and day, plus shared (`kind: "main"`).
   - One count at a time; the run log is locked only to merge rows in.
   - A failed count stops nothing: `not measured`.
   - A row carries session and end position. It is written under the same `withLock` as the other writers; the read position moves only after the row is written.
   - A record read for the first time counts only answers dated after the file was created: a continued session copies old answers in, and `sessionId` does not filter them.
   - Lost: the main time of a record deleted before a `runs` or a merge read it. Records last about as long as rows (not tried).
   - Its time, per answer: from the last `user` entry to the answer's last line, never below 0. It can hold waiting.
   - Codex: one row (`kind: "codex"`, not read as an agent) when its job ends: time, and the log's last `tokens used` as one total; `not measured` only without that line.
   - Local checks: the row keeps the story its command names, in a new field `for` (`story` on a check row means "end check" to `built-gate.js`).
2. **A number is counted once, and only if measured.**
   - A resumed agent: subtract only the four token fields, from the same agent's last row that has tokens. `seconds` is already per run.
   - The subtraction comes before any filter by date or story. An earlier row expired (the facts show an earlier stop, no row has it): tokens `not measured`.
   - Two GitHub rows with one commit and result show once, the longer one.
   - A missing number prints `not measured`, never 0, and its total says `without <n> runs`.
   - Agent, main and check time overlap (an agent's time holds its checks): never added together.
3. **One command:** `trickster runs --story <id> [<id> …]` and `trickster runs [--since 7d]` (every story of the time, and shared).
   - Per story: each agent with its runs, Codex, the main conversation, each check: time; tokens new, written, re-read.
   - It says how much of the main conversation is shared (about 85% today), what was not measured, and since when rows exist.
   - A step (one answer) of the main conversation counts for a story only when its command names one story. These name it:
     - `--story <id>` on any `trickster` command
     - `trickster story show|set|log|done|spec-ready|can-start|put|fact|step add <id>`
     - `trickster story card save|show|brief <id>`, `trickster story handoff write|show <id>`
     - `trickster worktree add|remove <id>`, `trickster codex run|collect <id>`, `trickster next <id>`
   - A number after `merge` is a pull request, never a story.
   - `runs` and `runs --last <n>` stay as they are.
   - Shared means not tied to one story. With `--story` it is one summary line, without its runs.
   - `--since` without `--story`: one row per story and one shared row, no single runs: time of agents, main conversation, Codex and checks; tokens written and re-read (agents and main conversation).
   - With `--since`, the main conversation is counted by whole UTC days, and the output says so.
   - Tokens from 10,000 up print short (114k, 3.3M); the run log keeps the exact numbers.
4. **At built, green and merged** the main conversation says how long it took, for all users. A queued built or merged line alone ends no watch and wakes no session: it is told with the next news or at the next turn.

| Moment | Line | Heard through |
|---|---|---|
| built | `built in <t>`: the builder's or Codex's runs; built in the main conversation: since the story's first row, `not measured` when its count failed | queued where the fact is recorded |
| green | `green after <t>`: that check | the check command's output |
| merged | `merged, <t> after the start`: from the story's first agent or Codex run to its `merged` fact (#1312); no line when that row may have expired (the story is older than the kept rows) | `merge` and merge train output; an unattended merge queues it |

5. **Tokens are a setting** in `/trickster:settings`, topic "Messages and clean-up": "Should these lines also show tokens?" Default no. On: the tokens of the runs the line names.
6. **Recording costs close to nothing.** No new hook, no new process, nothing per tool call. Measured on this PC:

| Step | Time |
|---|---|
| Read and sum 256 KB / 2 MB / 16 MB of a record | 1.2 / 5.6 / 45 ms |
| Rewrite the 3.4 MB run file, as each agent row does today | 29 ms |

Real records: first count 9 s (run log locked 40 ms), then 60 ms.

## Touches
**Files and callers** (`trickster map touches`):

| File | Change | Callers |
|---|---|---|
| `scripts/lib/agent-runs.js` | no size limit for counting, no helper rows | `agents-status.js`, `agents-status-recover.js`, `agents-entry.js`, `doctor.js`, `dashboard/data.js`, `numbers.js`, `learn.js`, `night-status.js`, `roles-due.js` |
| new `scripts/lib/cost.js` | main rows, the split, the table, the lines | `runs`, `afterMerge`, `store.js` |
| `scripts/lib/runs.js` | `--story`, `--since`, `for`, the green line | every `appendRun` caller; `check.js` (259 lines) untouched |
| `scripts/codex/jobs.js` | row at job end | `codex/cli.js` |
| `scripts/story/worktree-do.js` (`afterMerge`) | main count and merged line, before the clean-up setting | `merge.js` (259 lines, untouched), `train.js`, `train-github.js` |
| `scripts/story/store.js` (252 lines) | queues the built line | every fact writer |
| `scripts/settings/ready-table.js`, `scripts/lib/config-work.js` | `runTokens` | `ready.js`, `ready-list.js`, `asks.js` |
| `rules/chat-messages.md`, `docs/checks.md`, new `docs/changes/1247-count-all.md` | one line each | agents |

**Gone or changed**: changed `appendAgentRun` (A), changed `tokensOf` (A).

New in the run log: `kind: "main"` and `"codex"` rows and the field `for`; helper rows go. Every reader must still filter by `kind`: the builder greps each one first.

**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/lib/switch-part-d-log.test.js` | update | helper rows are no longer written; large records count | A |

**Lanes**: lib, story, unit, docs
**Build items**: 4
**In flight**: #1351 declares `merge.js`, which this no longer edits; PRs #687 and #688 change none of these files.

## Alternatives and non-goals
| Rejected | Why |
|---|---|
| Read all session records when asked (the 23-12 draft) | records of 490 MB, gone when Claude Code removes them |
| A Stop hook that counts each turn | a hook change for numbers the records still hold when asked |
| Split shared cost over stories by share | that is guessing |

## Design probe
Uncovered: tokens of GitHub's machines → Not included.
General form: one row per measured stretch, `kind`, story, seconds, tokens; #1312 reads the same rows.
Wins: the code-map trial gets its before and after.
Cost: nothing per turn or tool call; milliseconds at `runs` and a merge.
Changeability: how a step names a story is one function.
Loop: a run ends, `runs` or a merge → rows; noticed: `runs` prints what is not measured and since when rows exist.

## Rollout
- No state or config format change: one optional key, new row fields. An older pinned copy with the new key: not tried.
- Old rows stay; the dashboard reads as today (its per-agent time shows the last stretch only: #1312).
- Undo: remove the calls; extra rows expire.

## Contract
| Item | Change |
|---|---|
| `trickster runs --story`, `--since`; key `runTokens`; the three lines of value 4 | new |
| `runs.jsonl` | rows `kind: "main"`, `"codex"`; field `for`; no helper rows |
| `runs`, `runs --last` | kept |

## Test plan
Journey record-all (`test/lib/record-all.test.js`):
  1. Answers naming #1, none, #1 and #2 → #1's row, the rest shared; `runs` twice adds nothing
  2. A continued session with copied older answers → only those after the file was created
  3. A resumed agent, with a run without tokens between and `--since` cutting off its first run → each token once, `seconds` as written; a record over 50 MB → counted
  4. No record, a torn line, a path outside Claude's folder → no error; `not measured`, never 0
  5. A check with `--story`, a Codex job with and without `tokens used` → rows; the built gate and the due roles unchanged
  6. Race: `runs` and a merge read at once → each answer in one row
  7. `runs --since` without `--story` → one row per story and one shared, no single run; a sum says how many runs it lacks, and for the main conversation how many answers (`without 2 runs and 3 answers`)
Journey took-line (`test/story/took-line.test.js`):
  1. Built, green, merged (also by train) → the line; `runTokens` on → tokens too; a story older than the kept rows → no merged line
  2. An unattended merge → queued once for the story's session
Rules (`test/unit/cost.test.js`): which command names a story; a PR number is none; the time of an answer, never below 0; overlap never summed
Test files: `test/lib/record-all.test.js`, `test/story/took-line.test.js`, `test/unit/cost.test.js`

## Status
- 26-12: card review round 1: value 3's `--since` view is one row per story (decided), and its test row.
- 26-12: values 1 and 3 fixed after a run on the real records.
- 26-12: implemented values 1–6.
- 26-12: tests first: the commit "Tests first: count everything first (#1247) (failing)".
- 26-12: refreshed against `origin/main` 10c49693, measured, critiqued. Not agreed. Next: the questions.

## Open questions
| # | Question | Recommended | The other way |
|---|---|---|---|
| 1 | What does "how long it took" mean? | that step: the build's runs, that check, start to merge (value 4) | always start of the story until now: nights and waiting count in |
| 2 | Which main-conversation steps count for a story? | only the commands of value 3, as agreed; about 85% stays shared | also the agent starts whose brief says "on story #n": more is counted |
| 3 | How long are the rows kept? | 30 days as today; `runs` says when older ones are gone | cost rows 180 days, for longer before-and-after |
| 4 | The CI run `ship` starts has no row, though every check should be recorded. When? | next, as its own small part with its own `kind`, for both merge routes | in this part, as a fifth build item |

## Critique
Critic: spec-reviewer 26-12 at 16896ff6, 8 findings
- 1: → Spec value 2
- 2: → Spec value 1
- 3: → Spec value 1
- 4: → Spec value 1
- 5: → Spec value 1
- 6: declined: more than one build item; listed under Not included, open question 4
- 7: → Spec value 1
- 8: → Spec value 4
Owner: recommended answers, unattended 26-12, values b59fb766, main d7f06e53a
