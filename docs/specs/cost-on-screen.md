<!-- template: spec v4 -->
# Time a story took, on screen (#1312)

Feature: the story window says how long a story took, and shows its steps on a click.
Targets: `docs/specs/pictures/time-it-took.png@48b6ef8` (owner confirmed)
Built: docs/specs/pictures/cost-on-screen-built-1.png@d5185b2 (#1312, replaces 48b6ef8-time-it-took.png, 5db5e1e-time-it-took.html)
States: full docs/specs/pictures/time-it-took.png; empty none: a story not started has no line (value 1); narrow none: the dashboard is desktop only
Components: new story-time (nearest: the folding line of `Opener.jsx`); same story-line, History row
Goal: the user sees what a finished piece of work cost in time.
Concepts: problem cost attribution; design progressive disclosure; implementation none known; code `readCosts`, the run log `runs.jsonl`
What it is: You open a story and one line says how long it took.
Why: Today the board says that a story is finished, never how long it took.
How it works for you: Open a story and read "Time it took"; click it to see the time of each step.
What changes: The window, the History tab and the merge message give numbers that agree.
Who: every user of the dashboard, per opened story.
Flow:
  1. The user opens a story → under "Where it stands": "Time it took: 2 h 34 min from start to merge. Agents ran 1 h 28 min."
  2. The user clicks the line → one line a step, and one quiet line about the main conversation.
Who can do what: whoever may open the dashboard reads; nobody changes a number.
Created / changed: nothing is written; the window reads `runs.jsonl`, `facts.jsonl` and the Codex job file.
Ends / cleanup: none; rows go after `state.retentionDays` (30) as today.
Settings: none new; `runTokens` (default `off`, #1247) now also rules the window.
Notifications: none new.
Reuse: `readCosts`, `tokensOn`, `short`, `startOf` (`scripts/lib/cost.js`); `runsOf` (`story-data.js`); the kept read of `allAgentRuns` (`numbers.js:67-76`); `Opener.jsx`. New: a run's step; one time function.
Not included: time per part; the day line in Done; a "Long" mark or any "usual" (waiting and a sleeping PC count into run time, #1172: 1,491 min of runs in 959 min); main-conversation time per story (86% of its answers cannot be tied to one story); a row for the CI run that `ship` starts (`lowest-cost.md`, open question 4).
Open questions: none.

## Use cases
- A user wants to know how long a story took when it is finished → Spec value 1
- A user wants to see which step took the time when the total surprises → Spec value 3
- A user wants one story of numbers when the chat, the window and History all speak → Spec value 6
- A user wants tokens beside the time when the setting is on → Spec value 5
- A user wants to see which story in Done took far too long → Not included

## User journeys
First and daily:
- 1. Open a finished story 2. read the line 3. click it → test: window
Failure and recovery:
- 1. A run has no time, or the story has no rows 2. the line says what was not measured → test: window
Another person or machine: none: each clone shows only its own rows
Leaving and off:
- 1. Turn `runTokens` off 2. open the story again, no token words anywhere in it → test: window

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The numbers: `readCosts` fast and kept, start and end of the merge line, the notes of value 8 | 3 |
| B | The screens: the window line with its steps, History | 2 |

## Spec values
1. **One line**, at the end of "Where it stands": "Time it took" for a finished story, else "Time so far".

| Story | Words after the label |
|---|---|
| Not started, no run | no line |
| First agent or Codex job at work, none finished | `12 min since the start.` (it counts as the start) |
| Merged: finished, with a `merged` fact (the newest ends the time) | `2 h 34 min from start to merge. Agents ran 1 h 28 min.` |
| Closed, not merged: finished, no such fact | `Agents ran 41 min.` |
| Being built: every other story with a run, also on hold | `1 h 24 min since the start. Agents ran 41 min.` |
| Run sum longer than the time before it | `… Agents ran 5 h 9 min, some side by side.` |
| Some runs without a time | `1 run was not measured.`, `2 runs were not measured.` |
| All runs without a time | no `Agents ran` sentence; the line does not open |
| Started or finished, no agent or Codex run | `Not measured.` |
| Added (`addedAt`) before the kept rows, as in the merge message | `Not measured. Numbers go back 30 days.` (30 = `state.retentionDays`) |

Order of sentences: start to merge, agents ran, not measured, tokens.
While the first agent works and none has finished, the line has no chevron and no token sentence.
It stands after both part lists and the moved lines, never inside a folded list; its label is the regular, muted one of the picture, also for "Time so far".

2. **Words.** "agents ran", never "worked"; no "long", no "usual".
   - Every time in the line, the steps and the History run rows (the day's line too): rounded to the nearest minute, then split.
   - `2 h 34 min`, `5 h`, `33 h 56 min`; never days; under a minute `40 s`. No-break spaces inside each time and count (`2 runs`, `371k tokens`).
   - One new function; `span` stays for its other callers. Tokens use `short` (`cost.js`); `tokens()` in `History.jsx` goes.
3. **Opened:** one line a step, in this order; a step without time is left out.

| Step | Rows |
|---|---|
| Spec | `spec-writer`, `spec-reviewer`; `ux-reviewer` before the build |
| Tests | `test-writer` |
| Building | `builder`, `cavecrew-builder`, every Codex run |
| Review | `card-reviewer`, `security-reviewer`, `isolation-reviewer`, `module-reviewer`, `cavecrew-reviewer` |
| Checks | GitHub's check rows (`on: github`): `14 min on GitHub`; not agents, so not in "agents ran" |
| Look | `ux-reviewer` from the build on, `screens-checker` |
| Merge | `pr-shipper`, `ci-fixer` |
| Other | every other role, also a project's own |

- Steps come from the single stretches, before History sums them.
- A `ux-reviewer` stretch is Look when it starts at or after the first builder or Codex run or the first `built` fact; else Spec.
- Agent steps add up to "agents ran"; each is rounded to minutes, so the shown sum may differ by a few minutes; no step is changed to make it fit. A test compares the seconds, never the shown minutes.

4. **Under the steps**, one quiet line, always the same: `Without the main conversation, which works on many stories at once.`
5. **Tokens** only when the token setting is on, and then only what was written (`written` in `runs`).
   - The line ends with a sentence of its own, `371k tokens written.`; each agent step adds `· 178k`.
   - Never a sum with what was stored for re-use or read again.
   - Codex has one total only, so it is left out: `371k tokens written, without Codex.`
   - Runs without tokens: `371k tokens written, without 2 runs.`; both: `…, without Codex and 2 runs.`
   - None measured, or only Codex: `Tokens not measured.`; a step with only Codex shows no tokens.
   - The setting is `tokensOn` (`cost.js`): the value all work profiles share, else that of the profile the clone runs now (`trickster.work`, else an old `trickster.mode`, else `work.default`), read in the main checkout.
6. **One window, one total.** The History tab reads the same `readCosts` rows.

| Case | Rule |
|---|---|
| Resumed agent | one row: time and written tokens are the sum of its stretches |
| Its day and words | time of day, words and outcome of the newest stretch; it stands on that day |
| A stretch without time or tokens | the row shows the sum of the others |
| At work again | a second row for what runs now, in no total until it stops |
| Day's line | adds finished runs only (today `History.jsx:58` adds all) |
| Codex, finished | from its cost row. The job file gives the row only when no cost row has `job` equal to its `startedAt`; it counts as any run, tokens not measured |
| Codex, running | always from the job file |
| Row words | `12 min`, with the setting on `12 min · wrote 12k tokens`; no "read", no "tokens not recorded" with it off |
| Same numbers | window, History and merge message give the same minutes. Tokens in chat also count the main conversation; the window's do not |

- Cost of a read: `measured` (`cost.js`) searches all facts for each agent's first row (about 2 s here, on the dashboard's thread; spec-reviewer's figure, not tried).
- It first builds one map `agentId` → earliest `agent-stopped` time; same results.
- The dashboard keeps the `readCosts` rows while size and time of `runs.jsonl` and `facts.jsonl` are unchanged, as `allAgentRuns` does, and applies `retentionDays` on each read.

7. **Start to merge** begins at the first agent or Codex run, not the first row (#1247: 246 against 2,036 min).
   - `afterMerge` passes only agent and Codex rows to `startOf`; `startOf` and the `built` line keep their start.
   - The merge message and the window end at the `merged` fact's time: the same minutes (`154 min` in chat, `2 h 34 min` in the window).
   - No agent or Codex run: no merged line.
8. **From the review of #1247** (story log, 26-12 06:32):
   - Agent and Codex rows count as runs, main rows count their missing answers: `without 2 runs and 3 answers`, `without 1 run and 1 answer`; in `tokensText`, `cell` and the subtotal line.
   - `built` in the main conversation after a failed count: `not measured`, never the time since the first check.
   - `lowest-cost.md` lists journey step 7 under `took-line`; it is in `test/lib/record-all.test.js`.

## Compare list
- "Where it stands", last line: today none, target "Time it took" → value 1
- a story without parts: today one sentence, target the sentence and the time line → value 1
- History run row: today "read 212k, wrote 19k tokens" or "tokens not recorded", target value 6
- part lines, Done, board, footers: no difference

## Touches
**Files and callers**

| File | Change | Callers |
|---|---|---|
| `scripts/lib/cost.js` | the map in `measured`; merge start and end; "answers"; `built`; export `tokensOn` | `runs`, `store.js`, `worktree-do.js`, `codex/jobs.js` |
| `scripts/dashboard/numbers.js` | the kept `readCosts` rows | `story-data.js` |
| new `scripts/dashboard/story-time.js` | state, seconds, steps, counts | `story-data.js` |
| `scripts/dashboard/story-data.js` | `time`; `runs` from the kept rows | `server.js` |
| `dashboard-src/shared/words.js` | the one time function | `TimeTook.jsx`, `History.jsx` |
| new `dashboard-src/story/TimeTook.jsx`, `Checklist.jsx`, `History.jsx`, `story.css` | the line's words, its steps, the row words | `Story.jsx` |
| `scripts/dashboard/assets/` | built from `dashboard-src` | the dashboard page |
| `docs/specs/lowest-cost.md`, new `docs/changes/1312-cost-on-screen.md` | value 4's start, step 7, one note | readers |

**Gone or changed**: gone `runs[].read` (B), changed `runs[].written` (B), gone `tokens()` (B).

**Old tests**

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/dashboard/new-story-data.test.js` | update | runs summed per agent, no `read` | B |
| `test/dashboard/new-story-window-codex.test.js` | update | row words by the setting | B |
| `test/dashboard/new-story-window-review.test.js:69-70` | update | no "tokens not recorded", no "read 0"; by the setting | B |
| `test/helpers/new-story-window.js:17` | update | the hook list: `data-run-read` goes | B |
| `test/story/took-line.test.js` | add | a main row or check before the first run; from reading, its cases stay (not run) | A |

**Lanes**: dashboard, lib, story, unit, docs
**Build items**: 5: `readCosts` fast and kept; start and end of the merge line; the window line with steps and token words; History; the notes of value 8
**In flight**: PR 698 (audit) changes other files. Other stories in Doing: not checked.

## Alternatives and non-goals

| Rejected | Why |
|---|---|
| Time per part, a day line, a "Long" mark now | parts have no field on a run; the other two would compare waiting and sleep |
| Spread the main conversation over stories by share | that is guessing |
| Keep History on its own reader | one window would show two totals |
| Tokens as one sum of all four numbers | re-read dwarfs the rest and says nothing about the work |

## Design probe
Uncovered: a story built in the main conversation: its first run is often the reviewer, so start to merge reads short → accepted for this version.
General form: `readCosts` rows plus one role-to-step table; the day line and time per part reuse it.
Wins: now one honest number a story; later a real "usual" once waiting can be told from running.
Cost: two files, read again only after a change; no new process, nothing per turn.
Changeability: the role-to-step table in `story-time.js`.
Loop: a run ends → a row; the window reads it; a missing one shows as "not measured".

## Rollout
- No state or config format change; an older pinned copy shows the window as before.
- Old rows count as they are; a story with no run shows `Not measured.`
- Undo: revert; nothing was written.

## Contract

| Item | Change |
|---|---|
| Story data: `time`; `runs[]` | new, numbers only; summed per agent, `read` gone |
| `merged, <t> after the start` | kept words, new start and end |
| `built in <t>` | `not measured` after a failed count |
| `without N runs and M answers` in `runs` and the token words | answers new, for main rows |
| `runTokens` | kept; also rules the window |

## Test plan
Journey window (`test/dashboard/story-time.test.js`):
  1. A merged story with resumed, side-by-side, Codex and GitHub check rows → the sentence, the steps, History rows summed, one total, a Codex job once
  2. An early main row and a check before the first run → start at the run; the merge line says the same minutes
  3. Each row of value 1's table → its words, never 0; `5 h`, `33 h 56 min`, `40 s`; all runs untimed → no chevron
  4. `runTokens` off → no token words in the window; on → `371k tokens written.` at the end, written only; only Codex → `Tokens not measured.`
  5. A running agent, also resumed → not in "agents ran"
Rules (`test/unit/cost-time.test.js`): every role to its step; `ux-reviewer` before and after the build, also one resumed across it; unknown role to Other; "runs and answers"; `built` after a failed count; `measured` gives the same rows with the map
Test files: `test/dashboard/story-time.test.js`, `test/unit/cost-time.test.js`

## Status
- 26-12: rewritten to the first version after the critic (the earlier drawing at 6237e054 showed more). Not agreed, nothing built.
- 26-12: redrawn as `time-it-took.png`. The owner confirmed it on 26-12.
- 26-12: six points of a second spec-reviewer read taken (values 1, 2, 3, 5, 6, 7, 8).
- `cost-on-screen-2` and `-3` pictures belong to the earlier drawing.
- 26-12: "A watch and a cost count that read once" (#1390) is merged: `measured` already has its map of stops; part A keeps only the rest of that item.
- 26-12: tests first: the commit "Tests first: time a story took, on screen (failing)".
- 26-12: built, both parts.

## Open questions

None. Answered by the owner on 26-12: this first version is right (no main conversation time per story, no "Long", no day line); tokens follow the setting everywhere, also in the History tab.

## Critique
Critic: spec-reviewer 26-12 at 6237e054, 8 findings
- 1: → Spec value 4
- 2: → Spec value 2
- 3: → Spec value 7
- 4: → Spec value 1
- 5: → Spec value 5
- 6: → Spec value 3
- 7: → Spec value 6
- 8: → Spec value 8
Taken by the coordinator: the recommended answer to all eight, night run 26-12; not the owner's yes.
Critic: spec-reviewer 26-12 at 03979f2c, 6 findings, read as the builder
- 1: → Spec value 6, cost of a read
- 2: → Spec value 2
- 3: → Spec value 6, Codex rows
- 4: → Spec value 1
- 5: → Spec value 3, value 6
- 6: → Spec values 5, 6, 7, 8; Old tests
Taken by the coordinator: all six; not the owner's yes.
Draft read: ux-reviewer 26-12 at 06afcdf8b, 4 findings, all taken: values 1, 2 and 3
Owner: agreed 26-12, values 6101dac4, main 5b7e4b159
