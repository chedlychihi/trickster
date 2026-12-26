<!-- template: spec v4 -->
# Time a story took, on screen (#1312)

Feature: the story window says how long a story took, and shows its steps on a click.
Targets: not confirmed yet; the picture is `docs/specs/pictures/time-it-took.png`, drawn by the brief under Design probe. Way: short
States: finished, being built, partly measured, not measured, tokens on; narrow none: the dashboard is desktop only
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
Created / changed: nothing is written; the window reads `runs.jsonl` and `facts.jsonl`.
Ends / cleanup: none; rows go after `state.retentionDays` (30) as today.
Settings: none new; `runTokens` (default `off`, #1247) now also rules the window.
Notifications: none new.
Reuse: `readCosts`, `tokensOn`, `short`, `startOf` (`scripts/lib/cost.js`); `runsOf` (`scripts/dashboard/story-data.js`); `Opener.jsx`, `span` (`shared/words.js`). New: no code maps a run to a step.
Not included:
- Time per part.
- The day line in Done.
- The "Long" mark in Done, and any "usual": waiting and a sleeping PC count into run time (#1172: 1,491 min of runs in 959 min).
- Main-conversation time per story: 86% of its answers cannot be tied to one story.
- A row for the CI run that `ship` starts (`lowest-cost.md`, open question 4).
Open questions: see the last section.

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

## Spec values
1. **One line, "Time it took"** ("Time so far" until the story is finished), at the end of "Where it stands".

| Story | Words after the label |
|---|---|
| Merged | `2 h 34 min from start to merge. Agents ran 1 h 28 min.` |
| Run sum longer than start to merge | `… Agents ran 5 h 9 min, some side by side.` |
| Being built | `1 h 24 min since the start. Agents ran 41 min.` |
| Closed, not merged | `Agents ran 41 min.` |
| Some runs without a time | adds `2 runs were not measured.` |
| No agent or Codex run | `Not measured.` |
| Older than the kept rows (the rule of the merge message) | `Not measured. Numbers go back 30 days.` |

2. **Words.** "agents ran", never "worked". No "long", no "usual". Full hours without minutes: `5 h`, never `5 h 0 min`.
3. **Opened:** one line a step, in this order; a step without time is left out. "Not measured" lines do not open.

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

- "The build" starts at the first builder or Codex run, or the `built` fact, whichever is first.
- Agent steps add up to "agents ran"; each is rounded to minutes, so the shown sum may differ by one.

4. **Under the steps**, one quiet line, always the same: `Without the main conversation, which works on many stories at once.`
5. **Tokens** only when the token setting is on, and then only what was written (`written` in `runs`).
   - The line ends with a sentence of its own, `371k tokens written.`; each agent step adds `· 178k`.
   - Never a sum with what was stored for re-use or read again.
   - Codex has one total only, so it is left out: `371k tokens written, without Codex.`
   - A run without tokens: `371k tokens written, without 2 runs.`; none measured: `Tokens not measured.`
   - The setting is `tokensOn` (`cost.js`): the value all work profiles share, else that of the profile the clone runs now (`trickster.work`, else an old `trickster.mode`, else `work.default`), read in the main checkout.
6. **One window, one total.** The History tab reads the same `readCosts` rows.
   - A resumed agent is one row: its time and written tokens are the sum of its stretches.
   - At work again: a second row for what runs now; it is in no total until it stops.
   - A finished Codex job comes from its cost row, never a second time from the job file.
   - Row words: `12 min`, with the setting on `12 min · wrote 12k tokens`. No "read", no "tokens not recorded" with the setting off.
7. **Start to merge** begins at the first agent or Codex run, not the first row (#1247: 246 against 2,036 min).
   - The merge message and the window use this one start, and the `merged` fact's time as the end: the same minutes (`154 min` in chat, `2 h 34 min` in the window).
   - No agent or Codex run: no merged line.
8. **From the review of #1247** (story log, 26-12 06:32):
   - `without N runs` counts day rows for the main conversation: it says `without N answers`.
   - `built` in the main conversation after a failed count: `not measured`, never the time since the first check.
   - `lowest-cost.md` lists journey step 7 under `took-line`; it is in `test/lib/record-all.test.js`.

## Compare list
- "Where it stands", last line: today none, target "Time it took" → value 1 (waiting for the owner)
- a story without parts: today one sentence, target the sentence and the time line → value 1
- History run row: today "read 212k, wrote 19k tokens" or "tokens not recorded", target value 6
- part lines, Done, board, footers: no difference

## Touches
**Files and callers**

| File | Change | Callers |
|---|---|---|
| `scripts/lib/cost.js` | start, "answers", `built`, export `tokensOn` | `runs`, `store.js`, `worktree-do.js`, `codex/jobs.js` |
| new `scripts/dashboard/story-time.js` | sentence, steps, quiet line | `story-data.js` |
| `scripts/dashboard/story-data.js` | `time`; `runs` from `readCosts` | `server.js` |
| new `dashboard-src/story/TimeTook.jsx`, `Checklist.jsx`, `History.jsx`, `story.css` | the line, its steps, the row words | `Story.jsx` |
| `scripts/dashboard/assets/` | built from `dashboard-src` | the dashboard page |
| `docs/specs/lowest-cost.md`, new `docs/changes/1312-cost-on-screen.md` | value 4's start, step 7, one note | readers |

**Gone or changed**: changed `runs[].read` of the story data (gone), changed `runs[].written` (only with the setting on), changed merged line's start.

**Old tests**

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/dashboard/new-story-data.test.js` | update | runs summed per agent, no `read` | A |
| `test/dashboard/new-story-window-codex.test.js` | update | row words by the setting | A |
| `test/story/took-line.test.js` | update | start at the first run (not read through; which cases change: not tried) | A |

**Lanes**: dashboard, lib, story, unit, docs
**Build items**: 4: the start of the merge line; the window line with steps; History from `readCosts`; the three notes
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
Cost: two files read when a story opens; no new process, nothing per turn.
Changeability: the role-to-step table in `story-time.js`.
Loop: a run ends → a row; the window reads it; a missing one shows as "not measured".

### Redraw brief for picture 1
Only the story window, "Where it stands". Real numbers from `readCosts`, 26-12.

| Change | From | To |
|---|---|---|
| Time beside a part | 4 min, 23 min | gone |
| "of it", "about as usual", "Long" (cases 1 to 4) | shown | gone |
| Step names | with "Checks" for reviews | value 3 |
| Main conversation | a step, "2 min, on top" | gone; value 4's quiet line |

| Case (#1356 unless named) | Exact words |
|---|---|
| Closed | `Time it took` `2 h 34 min from start to merge. Agents ran 1 h 28 min.` |
| Opened | Spec 29 min, Tests 8 min, Building 27 min, Review 8 min, Look 9 min, Merge 8 min; no Checks line (no check row); then value 4's line |
| Tokens on | top ends with `371k tokens written.`; steps add `· 178k`, 51k, 62k, 35k, 20k, 25k |
| #1316 | `5 h from start to merge. Agents ran 5 h 9 min, some side by side.`; Spec 57 min, Building 2 h 49 min, Review 4 min, Checks `47 min on GitHub`, Look 1 h 19 min |
| Nothing known | `Not measured. Numbers go back 30 days.`; no chevron |

## Rollout
- No state or config format change; an older pinned copy shows the window as before.
- Old rows count as they are; a story with no run shows `Not measured.`
- Undo: revert; nothing was written.

## Contract

| Item | Change |
|---|---|
| Story data: `time`; `runs[]` | new; summed per agent, `read` gone |
| `merged, <t> after the start` | kept words, new start |
| `built in <t>` | `not measured` after a failed count |
| `without N answers` in `runs` and the token words | new for main rows |
| `runTokens` | kept; also rules the window |

## Test plan
Journey window (`test/dashboard/story-time.test.js`):
  1. A merged story with resumed, side-by-side, Codex and GitHub check rows → the sentence, the steps, History rows summed, one total
  2. An early main row and a check before the first run → start at the run; the merge line says the same minutes
  3. A run without time, no rows, an old story → the words of value 1, never 0; full hours say `5 h`
  4. `runTokens` off → no token words in the window; on → `371k tokens written.` at the end, written only
  5. A running agent, also resumed → not in "agents ran"
Rules (`test/unit/cost-time.test.js`): every role to its step; `ux-reviewer` before and after the build; unknown role to Other; "answers"; `built` after a failed count
Test files: `test/dashboard/story-time.test.js`, `test/unit/cost-time.test.js`

## Status
- 26-12: rewritten to the first version after the critic (the earlier drawing at 6237e054 showed more). Not agreed, nothing built.
- 26-12: the picture is redrawn as `time-it-took.png`, its words taken over here. Open: the owner's look at it, and the owner's answers.
- `cost-on-screen-2` and `-3` pictures belong to the earlier drawing.

## Open questions

| # | Question | Recommended | The other way |
|---|---|---|---|
| 1 | Is this first version right: one line and its steps, without parts, the day line and "Long"? | yes | wait until waiting can be told from running, then draw more |
| 2 | The History tab shows tokens to everybody today. Should it follow the setting? | yes: off by default, so they are gone there until turned on | History keeps them; the window then speaks of tokens in one place only |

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
Draft read: ux-reviewer 26-12 at 709ef535 (of the drawing before this rewrite)
