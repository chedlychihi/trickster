<!-- template: spec v4 -->
# Stories stay true by themselves (#689)

Feature: an open point that is built, listed twice or outdated leaves its story without anyone remembering to look.
Targets: none (no screen change).
Threat model: a sloppy agent, never a hostile one. Bug classes: a point ticked that is not built, a lost wish, an agent that ends a point, a start refused forever, a flood of questions.
Goal: what a story shows as open is open, at the latest when its work starts.
Who: the main conversation, a cheap reader; the user only for unclear points. Notifications: none new. Settings: one, `pointsDays`.
Reuse: `openLines`, `next-start.js` (`unattendedOf`), `explore-cheap`, `retro-log.js`, `daily.js`, `statusModel`, the needs lines.
Not included: matching every merge against other stories' points (tried on 120 merges: 25 hits, 13 of them one point, the rest mostly chance); points of ideas; a page of its own on the board (board stories); agents of an ended app that still count as running (a small fix story).

Words: a **point** is an open checklist line of an open story, except the `Part …:` lines (letter or number) of its own agreed spec. A story without any open line counts as one point: the story itself.

Missing today:

| Today | Gap |
|---|---|
| A merge ends its own story and what was folded into it | what it settled in other stories stays open |
| `story tick` takes only a commit of the story's own branch | a point another story built cannot be ticked while the story is open |
| 7 of 13 old open stories have no line at all | nothing would be checked in them |
| Every open retro entry keeps its story out of the archive | 111 finished stories are held; counting lessons only: 28 |

## Use cases
- Starts an old story and wants to know what is left → Spec value 2
- Built something and notices it settled a point elsewhere → Spec value 3
- Has a point nobody can judge from the code → Spec value 4
- Files a problem that is already built, or that failed again → Spec value 5
- Wants to see that the upkeep runs, or switch it off → Spec value 6
- Writes the playbook line for a lesson, wants finished stories archived → Spec value 7

## User journeys
First and daily:
- 1. A 27 days old story is started 2. refused, the points and the command are printed 3. one cheap read, the answers confirmed 4. it starts. → test: points-net
- 1. A session starts 2. it names the two stories longest unchecked, with the command 3. they are checked. → test: points-alarm
- 1. A lesson gets its playbook line 2. its entry is closed 3. the story can be archived. → test: lessons-close
Failure and recovery:
- 1. The reader quotes code that is not on the base 2. the answer is refused, the point stays open. → test: points-net
- 1. The reader fails twice at night 2. all points stay open, marked "not read", the work starts. → test: points-net
Another person or machine:
- 1. An agent tries to apply answers 2. refused. → test: points-net
Leaving and off:
- 1. `pointsDays` is 0 2. no start is refused, no line, no daily job. → test: points-alarm

## Spec values
1. **One place that knows the points.** New `scripts/story/points.js`: the points, their age (`checkedAt`, else `addedAt`; neither: due), what is due.
   - `trickster story points [<id>] [--json]` prints the due ones; it writes nothing.
   - The script marks what needs no reader: `twice` (same words as another point of the same story), `old plan` (only the bare line `Spec: <path>`, `Tests first: <commit or files>` or `Build, review, ship`), `ended` (nothing but `Depends on #n`, and #n is done). The same words in another story are only a hint: the reader answers.
2. **Checked before work starts.** A point is due when nobody checked it for `pointsDays` days.
   - The first start of a story's work (spec-reviewer, test-writer, builder, Codex) and `card save` are refused while it has due points: `Blocked: 11 points of #84 were not checked for 27 days: trickster story points 84`.
   - Never refused: a fix round of a story in work, and the recovery of a start that was lost (else a finished builder's facts are not recorded).
   - One `explore-cheap` run in a folder at the base's head, one answer a point. No due point: no agent.

   | Answer | What happens |
   |---|---|
   | `built <file>: "<the code>"` | the quoted code must stand in that file on the fetched base, never `docs/specs/` or a test file, else refused; ticked after the yes of value 3 |
   | `twice <id>.<n>` | dropped, naming the one that stays; the last copy is never dropped; unattended, naming another story's point: a proposal |
   | `old <reason>` | dropped with the reason; unattended: a proposal, never a drop |
   | `open` | stays |
   | `unclear <question>` | stays and goes to the story's Needs you (value 4); the start goes on |

3. **The main conversation confirms.** `trickster story points <id> --apply <file>` prints each `built` point beside the quoted code and writes nothing; the same call with `--yes <n,…>` ticks the named ones, each with the base commit git names for that code. Not named: stays open.
   - A point settled by another branch, noticed at its merge, goes the same way without a reader.
   - An answer missing: nothing is written. Every answer counts as checked today. Refused for agents.
   - A folded wish (`from #x`) takes only `built`, `open` and `unclear`. The story itself is never ended by `built`: that is proposed to the main conversation.
   - The read failed twice: `--unread` marks all as looked at and still open, logged as "not read".
   - Unattended means a night run or Away (`unattendedOf`).
4. **Questions stay few.** An unclear point is a line in the story's Needs you, so the question round finds it and it cannot vanish for 14 days.
5. **Built but it failed anyway is not built.** Before a problem or lesson is filed it is compared with what is built: not there, a new point; there but it failed, a new point with the case that shows it, never "already built". A rule text, no new code.
6. **A daily job, and an alarm that names it.**
   - The daily upkeep picks the 2 stories with the oldest due points. The next `story orchestrate` prints them as a job with its command.
   - Skipped for 3 days, the status says so: `Points: 23 not checked for 14 days, oldest #84; last check 09-12: trickster story points 84`. Else no line.
   - `pointsDays` per work profile: 14, 0 is off, else 7 to 90. The start refusal names it.
7. **A lesson closes with its home; a record needs no closing.**
   - Only `correction` entries hold a story out of the archive; all other signals are automatic, the retro counts them.
   - A lesson has a number, printed when it is recorded. `trickster story retro close <id>.r<n> --home "<file or #story>"` closes it. A shipping branch that changes a playbook, a rule or the traps prints its story's open lessons with that command.
   - The 162 old ones are settled once, as a job of this story: each with its home or a reason.
8. **Finished points are history.** `story show <id>` prints open points in the story, ticked and dropped ones under `History` with commit or reason.

## Touches
**Files and callers**: `scripts/story/{steps,checklist,archive,daily,retro,retro-log,status,status-print,next-start,orchestrate,cli,cli-more,cli-cards}.js`, `scripts/hooks/{agents-status,agent-verbs}.js`, `scripts/codex/jobs.js`, `scripts/ship/ship.js`, `scripts/lib/config-work.js`. New: `story/points`, `story/points-apply`; `agents-status.js` (255 lines) and `ship.js` (245) get one call each.
**Texts**: rules `playbook-loop`, `story-writing`; agent `explore-cheap`; skills `orchestrate` (list, notice, batch), `retro`, `session-end`; `docs/rules/team-playbook.md`.
**Gone or changed**: changed `is refined before it is specced` (B); changed `nothing closes on its own` (C); changed `Retro entry recorded` (C); changed `retro gather` (C)
**Old tests** (search by hand):

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/story/story-whole-text.test.js` | update | `story show` order | A |
| `test/unit/story-management-mains.test.js`, `test/story/story-agent-guard.test.js` | update | new main-only verb | A |
| `test/merge/merge-waits.test.js` | keep | own tick needs its own branch | A |
| `test/story/next-start.test.js`, `test/story/status-view.test.js` | update | the daily job, one more line | B |
| `test/unit/work-profiles.test.js` | update | one more setting | B |
| `test/docs/three-things-texts.test.js` | update | texts of value 2 | B |
| `test/story/light-archive.test.js` | update | line 71: the open entry becomes a `correction` | C |
| `test/story/retro-intake-close.test.js`, `test/story/retro-intake-writer.test.js` | update | only lessons are open; the number | C |

**Lanes**: story, unit, merge, docs. **Build items**: 9. **Route**: risky for B (hooks); else normal.
**In flight**: #1192 merges first, then #1208 (value 2 becomes a row in its list of start reasons).

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Points: the list, script marks, apply with yes, history | 4 |
| B | Checked before work: start refusal, setting, daily job with alarm | 3 |
| C | Lessons: which hold a story, closing with a home | 2 |

Order: A, B, C.

## Alternatives and non-goals

| Taken | Tune what exists | Another way | Drop it |
|---|---|---|---|
| Refused start, cheap read | the playbook line: skipped for weeks | match each merge with all points: measured, noise | things built twice |
| Quoted code and a yes | `file:line` only: proves nothing | a stronger reader: cost on every point | ticks without proof |
| 2 stories a day | 5 when the line is reached: rare by day | a nightly read of all: pays for ones never built | the alarm has no closer |
| One command closes a lesson | a flag on three commands: 4 such entries ever | close all by hand: most say nothing | archive stays blocked |
| Failed again is a text rule | a case field with a watcher: a second feature | the bug-fix rule already asks for a failing test | closed as built, fails again |

## Design probe
Relies on it: Yes: first starts, cards, the status, the archive. The start check fails closed; `--unread` and `pointsDays: 0` are the ways out.
Uncovered: A wrong yes of the main conversation. Cover: point and code stand side by side; History shows the place.
General form: "Checked before use": what was written long ago is compared with the code when it is used.
Wins: Of 32 real points today 24 are due, in 6 stories; 83 finished stories become free for the archive.
Loop: a new point or lesson opens it; the start check, the daily job or its home closes it; the status names what was skipped.
Cost: One cheap read per old story (estimate: 20,000 to 40,000 tokens), at most 2 a day beside the starts.
Changeability: Marks and answers are short lists in `points*.js`.

## Rollout
- New fields are optional: no format step. `pointsDays` has a default; an older pinned copy must still read the config: tested.
- Day one: 6 stories are due, each only when it starts or is picked by the daily job.
- Undo: revert a part's PR, or `pointsDays: 0`.

## Contract
- New: `story points [<id>] [--json]` (read only), `story points <id> --apply <file> [--yes <n,…>]` and `--unread` (main conversation only), `story retro close`, profile key `pointsDays`.
- Changed: `story show`, the reasons a start or `card save` refuses, the status, what the retro calls open, what holds a story out of the archive.
- Unchanged: tests-first, review and merge gates; a story's own open lines stop its merge.

## Test plan
Journey points-net (`test/story/points-net.test.js`):
  1. A copy of #84's points → the script marks 9/12, 1, 2, 3; `points` writes nothing. A story without lines → one point, the story itself.
  2. Due points → spec-reviewer, test-writer, builder, Codex and `card save` refused; answers applied → they start. A fix round and a recovered start → not refused, facts recorded.
  3. `built` with code that is not on the base, a missing answer, both copies `twice` → refused, nothing changed. Without `--yes` → nothing ticked.
  4. An agent applies → refused. Night run and Away → `old` is a proposal (one per point), `twice` inside one story is written, naming another story's point a proposal.
  5. A `from #x` line answered `old` → refused. `unclear` → in Needs you, the start goes on. `--unread` → open, logged, the start goes on.
Journey points-alarm (`test/story/points-alarm.test.js`):
  1. The daily upkeep names the 2 oldest; done → no line; skipped 3 days → the line with number, oldest, last check and command.
  2. `pointsDays: 0` → no line, no job, no refusal. 13 days → not due, 14 → due.
Journey lessons-close (`test/story/lessons-close.test.js`):
  1. A story with 50 automatic entries → archived; with one open lesson → stays; closed with its home → archived.
  2. An unknown number or no home → refused. A ship that changes a playbook prints the open lessons.
Journey points-marks (`test/story/points-marks.test.js`):
  1. Same words in another story → each needs its answer. More than the bare form → no mark. A failed fetch, or a spec or test file as proof → `built` refused.
Rules (unit tests): the marks; `Part A:` and `Part 1:` are no points; the setting's limits.
Test files: `test/story/points-net.test.js`, `test/story/points-alarm.test.js`, `test/story/lessons-close.test.js`, `test/story/points-marks.test.js`, `test/unit/points-rules.test.js`

## Critique
Critic: spec-reviewer 23-12 at fb61badb, 8 findings, all taken
- 1: the part that matched each merge is dropped after the measurement
- 2: a story without lines counts as one point
- 3: the code is quoted, looked up on the base and confirmed with a yes
- 4: a night run counts as unattended; `old` is then a proposal
- 5: no check at recovery and fix rounds; `--unread` as the way out; Codex named
- 6: two stories a day as a job; the alarm names the command; unclear points in Needs you
- 7: one closing command, printed at the ship; the old lessons settled in this story
- 8: the case and test machinery dropped, the filing rule stays as text
Critic on the changed spec, 24-12, 4 findings, all taken
- 1: unattended, a `twice` naming another story's point is a proposal: taken
- 2: the kept copy of a `twice` and a folded wish need an answer, `--json` gives them no mark: taken
- 3: a point asking only for a test or spec that is there is answered `old`: taken
- 4: `points-marks.test.js` is in the Test plan: taken
Owner: agreed 24-12, values 879075e8, main 7d4a58a4c

## Status
- 23-12: critic done. Next: the question round. Built after #1192 and #1208 are merged.
- 23-12: tests first: the branch first test commit (points-net, points-alarm, lessons-close, points-rules).
- 24-12: part A built (card rows 1 to 3). Open: History in `story show`, parts B and C.
- 24-12: early read: the script marks narrowed (value 1); the owner is asked for this change.
- 24-12: History in `story show`, parts B and C built (card rows 1 to 7). Open: the end check, the 162 old lessons (a job, value 7).
- 24-12: early read of B and C, seven finds taken. 172 open lessons on 99 stories today.
