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
Created / changed: rows in `<state>/runs.jsonl` (numbers, ids, role, story; no text of a session); `<state>/main-read.json` (read position per session).
Ends / cleanup: rows go after `state.retentionDays` (30) like today; a read position goes with its session record.
Settings: `runTokens` `off` | `on`, default `off`, in `/trickster:settings`.
Notifications: none.
Reuse: `appendAgentRun` and `sumUsage` (`scripts/lib/agent-runs.js`), `lines()` (`scripts/lib/transcript.js`), `appendRun` (`scripts/lib/runs.js`), `recordMerge` (`scripts/ship/ci-merge.js`), the fact-line queue (`scripts/hooks/agents-status-lib.js`), the Stop hook `scripts/hooks/watch-ask.js`, `runs` (`scripts/lib/runs.js:main`), the settings table (`scripts/settings/ready-table.js`). New: no code splits a record by story or shows a cost table (`scripts/lib/cost.js`).
Not included:
- The code map delivered with each job (later part).
- Hand-over by size (later part).
- Shorter texts and smaller starts for agents (later part, with #1174).
- A step's cost on the board (#1312).
Open questions: see the last section.

## Measured today
This project's `runs.jsonl`, 26-12: 15,554 rows, 3.4 MB; agent rows since 01-12. The script `cost.cjs` was the hand-made use case.

| Finding | Number | Cause | Fixed by |
|---|---|---|---|
| A resumed agent counts its whole record again | 1,201 agents, 2,702 of 2,702 pairs only grow; plain sum 26.1 billion tokens, right sum 9.7 | `tokensOf` reads the whole record at each stop | value 2 |
| Rows of Claude Code's own helper | 4,279 of 10,106 agent rows, no tokens, time or story | written at every stop, skipped on read | value 1 |
| Real agent run without tokens | 14 of 5,827; 5 of 6 records found are 52 to 152 MB | `trusted` refuses over 50 MB | value 1 |
| Real agent run without story | 276 of 5,827 (159 without a role) | the brief names none | shown as shared |
| Real agent run without time | 25 | no recorded start | shown as not measured |
| Main conversation | 0 rows; its record is up to 490 MB | nothing records it | value 1 |
| Local checks without story | 576 of 1,004 | only an end check keeps it | value 1 |
| Test runs with a story | 0 of 2,715 | the command takes none | stays shared |
| Same GitHub check, same result, written again | 9 of 205 rows | the command was run again | value 2 |
| Codex jobs | no rows | only its job file has times | value 1 |
| Agent record without a row | 6 of 1,721 (7 days) | not looked at; some may still run | not fixed |

## The earlier spec, point by point
The draft of 23-12 (`lowest-cost.md`, removed in commit 32e07b93), against today's `origin/main`.

| Point | Today | Where |
|---|---|---|
| 1 No skill list for reviewers and shipper | still true: their `tools:` lines keep `Skill` (`agents/*.md`) | later: shorter texts |
| 2 A role for specs | solved: `agents/spec-writer.md` | done |
| 3 Hand-over by size | still true: the texts say "150 turns or 40 minutes" (`agents/builder.md`, `skills/orchestrate/notice.md`) | later |
| 4 A rested agent is not woken | still true: no such line found in `skills/`, `rules/`, `agents/` | later |
| 5 What only the user can switch off | still true: in no change note | later |
| 6 Setting `handOverAt` | still true: not in `scripts/` | later |
| 7 `runs --cost` | changed: rows exist now and are read, not the session records | this spec |
| 8 Cost a story in the retro | still true: none in `scripts/story/retro*.js` | later |
| 9 Size line in the audit | still true: none in `scripts/audit/run.js` | later |
| E, F of `role-quality.md`: every role has a caller, the spec writer | solved: `scripts/story/roles-due.js`, `agents/spec-writer.md` | done |
| G: what slipped past, in the retro | still true: no `slipBuilder` in `scripts/` | later |

## Use cases
- Wants to know what a story cost and in which run → Spec value 3
- Wants to prove a saving, before against after → Spec value 3
- Hears how long it took without asking → Spec value 4
- Wants tokens beside the time → Spec value 5
- Builds in the main conversation (Light) → Spec value 1
- Wants to trust a sum → Spec value 2

## User journeys
First and daily:
- 1. Work on a story 2. rows appear by themselves 3. `trickster runs --story <id>`. → test: record-all
- 1. A story is merged 2. the user hears the time. → test: took-line
Failure and recovery:
- 1. A record is gone, broken or a turn is interrupted 2. the next turn or `runs` reads from the saved position; what cannot be read says `not measured`. → test: record-all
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
1. **Everything is recorded, silently, for every user.**
   - Main conversation: at each turn end the Stop hook reads only what its record gained, and adds one row per story plus one shared row (`kind: "main"`). No size limit; the first read of an old record starts at its last 4 MB.
   - Its time is the model's: from the entry before each answer to the answer. Waiting for the user or a command is not in it.
   - A step (one model answer) counts for a story when its `trickster` command names it (`--story <id>`, `story … <id>`, `worktree add <id>`). Two stories or none: shared. `merge <n>` and `ship` numbers are pull requests, never a story.
   - Agents: as today, without the 50 MB limit, read line by line. A helper with no role, tokens or time writes no row.
   - Codex: one row when its job ends, with time; tokens `not measured`.
   - Checks: a local check keeps the story its command names, in a new field `for` (`story` on a check row means "end check" to `built-gate.js`).
   - GitHub's check: `merge` adds one row with the required check's own start and end, if the PR has no `check --github` row for that commit.
2. **A number is counted once, and only if measured.**
   - A resumed agent's run is its row minus the same agent's row before it. Old rows are corrected the same way; nothing is rewritten.
   - Two GitHub rows with one commit and result show once, the longer one.
   - A missing number prints `not measured`, never 0, and its total says `without <n> runs`.
   - Agent, main and check time overlap (an agent's time holds its checks), so they are never added together.
3. **One command:** `trickster runs --story <id> [<id> …]` and `trickster runs [--since 7d]` (every story of the time, and shared).
   - Per story: each agent with its runs, the main conversation, each check: time; tokens new, written, re-read.
   - Last lines: what was not measured, and since when rows exist.
   - `runs` and `runs --last <n>` stay as they are.
4. **At built, green and merged** the main conversation says how long it took, for all users:

| Moment | Time said | Heard through |
|---|---|---|
| built | the builder's or Codex's runs on the story; built in the main conversation: since the story's first row | the line queued with the built fact |
| green | that check | the check command's output |
| merged | from the story's first row to the merge | `merge`'s output; an unattended merge queues it for the story's session |

5. **Tokens are a setting** in `/trickster:settings`, topic "Messages and clean-up": "Should these lines also show tokens?" Default no. On: new, written and re-read of the same runs.
6. **Recording costs close to nothing.** No new process and nothing added per tool call. Measured on this PC:

| Step | Time |
|---|---|
| Read and sum 256 KB (a usual turn: 264 MB over 1,008 turn ends) | 1.2 ms |
| Read and sum 2 MB | 5.6 ms |
| Read and sum 16 MB (a very long turn) | 45 ms |
| Add a row at the end of the file | 0.1 ms |
| Rewrite the 3.4 MB file, as agent rows do today | 29 ms |

A main row is added at the end, never by a rewrite. Loading the module inside the hook: not tried.

## Touches
**Files and callers** (`trickster map touches`):

| File | Change | Callers |
|---|---|---|
| `scripts/lib/agent-runs.js` | no size limit for counting, no helper rows | `agents-status.js`, `agents-status-recover.js`, `agents-entry.js`, `doctor.js`, `dashboard/data.js`, `numbers.js`, `learn.js`, `night-status.js`, `roles-due.js` |
| new `scripts/lib/cost.js` | main rows, the split, the table, the took line | the Stop hook, `runs`, `merge`, `check` |
| `scripts/hooks/watch-ask.js` | calls the main count first | hook only |
| `scripts/lib/runs.js` | `--story`, `--since` | every `appendRun` caller |
| `scripts/lanes/check.js`, `check-github.js`, `end-check.js` | `for`, took line | `ship.js` |
| `scripts/codex/jobs.js` | row at job end | `codex/cli.js` |
| `scripts/ship/ci-merge.js` (`recordMerge`) | GitHub row, took line | `merge.js` (259 lines: add none there) |
| `scripts/hooks/agents-status.js` | queues the built line | hook only |
| `scripts/settings/ready-table.js`, `scripts/lib/config-work.js` | `runTokens` | `ready.js`, `ready-list.js`, `asks.js` |
| `rules/chat-messages.md`, `docs/checks.md`, new `docs/changes/1247-count-all.md` | one line each | agents |

**Gone or changed**: changed `runs.jsonl` rows (B, A: `kind: "main"`, `for`, helper rows gone); other readers filter by `kind` (grep of each not tried).
**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/lib/switch-part-d-log.test.js` | update | helper rows are no longer written; large records count | A |

**Lanes**: lib, story, unit, docs
**Build items**: 4
**Route**: risky (a hook)
**In flight**: #1351 declares `merge.js`; PRs #687 and #688 change none of these files.

## Alternatives and non-goals
| Rejected | Why |
|---|---|
| Read all session records when asked (the 23-12 draft) | records of 490 MB, gone when Claude Code removes them |
| Record at every tool call | a cost on every call for the same sum |
| Split shared cost over stories by share | that is guessing |
| Give old rows new numbers | reading them right is enough |
| A usage tool such as `ccusage` | counts by session and day, not by story (from memory, not checked) |

## Design probe
Uncovered: tokens of Codex and of GitHub's machines → Not included, printed as not measured.
General form: one row per measured stretch, `kind`, story, seconds, tokens; #1312 reads the same rows.
Wins: the code-map trial gets its before and after.
Cost: milliseconds per turn end; 0 per tool call.
Changeability: how a step names a story is one function.
Loop: a turn or run ends → its row; noticed: `runs` prints what is not measured and the last row's time.

## Rollout
- No state or config format change: one optional key, new row fields. An older pinned copy with the new key: not tried.
- Old rows stay; the dashboard reads as today (its per-agent time shows the last stretch only: #1312).
- Undo: remove the call in the Stop hook; extra rows expire.

## Contract
| Item | Change |
|---|---|
| `trickster runs --story`, `--since`; key `runTokens`; the `took …` line | new |
| `runs.jsonl` | rows `kind: "main"`; field `for`; no helper rows |
| `runs`, `runs --last` | kept |

## Test plan
Journey record-all (`test/lib/record-all.test.js`):
  1. A turn naming #1, one naming none, one naming #1 and #2 → #1's row, the rest shared; a second turn end adds nothing twice
  2. A resumed agent → each run counted once; a record over 50 MB → counted
  3. No record, a torn line, a path outside Claude's folder → no error, the hook passes; `not measured`, never 0
  4. A check with `--story`, a Codex job, a merge with no GitHub row → each has its row; the built gate is unchanged
Journey took-line (`test/story/took-line.test.js`):
  1. Built, green, merged → the line with the time; `runTokens` on → tokens too
  2. An unattended merge → queued once for the story's session
Rules (`test/unit/cost.test.js`): which command names a story; a PR number is none; the time between entries; overlap never summed
Test files: `test/lib/record-all.test.js`, `test/story/took-line.test.js`, `test/unit/cost.test.js`

## Status
- 26-12: refreshed against `origin/main` 10c49693 and measured. Not critiqued, not agreed. Next: the critic, then the questions.
- Not tried: the Stop hook on a real turn; `startedAt` and `completedAt` of the required check in `gh pr view`; time from record timestamps.

## Open questions
| # | Question | Recommended | The other way |
|---|---|---|---|
| 1 | What does "how long it took" mean? | that step: the build's runs, that check, start to merge (value 4) | always start of the story until now: nights and waiting count in |
| 2 | Which main-conversation steps count for a story? | only its `trickster` commands, as agreed; a rough match gave about 20% of tokens, at most | also the agent starts whose brief says "on story #n": more is counted |
| 3 | How long are the rows kept? | 30 days as today; `runs` says when older ones are gone | cost rows 180 days, for longer before-and-after |
