<!-- template: spec v4 -->
# Stories stay true by themselves (#689)

Feature: an open point that is built, listed twice or outdated leaves its story without anyone remembering to look.
Targets: none (no screen change).
Threat model: a sloppy agent, never a hostile one. Bug classes: a point ticked that is not built, a lost wish, an agent that ends a point, a start refused forever, a flood of questions.
Goal: what a story shows as open is open, at the latest when its work starts.
Who: the main conversation, the card-reviewer, a cheap reader; the user only for unclear points. Notifications: none new. Settings: one, `pointsDays`.
Reuse: `openLines`, `verdict-lens.js`, `reopenFolded`, `ready-check.js`, `explore-cheap`, `retro-log.js`, `daily.js`, `statusModel`.
Not included: the page's own History part (board stories); points of ideas (the Inbox sweep asks those); agents of an ended app.

Words: a **point** is an open checklist line of an open story, except the `Part <letter>:` lines made from its own agreed spec.

Missing today:

| Today | Gap |
|---|---|
| A merge ends its own story and what was folded into it | other stories' points are not looked at |
| `story tick` takes only a commit of the story's own branch | a point another story built cannot be ticked while the story is open |
| An open retro entry keeps its story out of the archive | about 1180 of 1341 are automatic records |
| "An old story is refined first" is a playbook line | nobody notices when it is skipped |

## Use cases
- Builds something another story also asked for → Spec value 2
- Starts an old story and wants to know what is left → Spec value 3
- Files a problem that is already built, or that failed again → Spec value 4
- Has a point nobody can judge from the code → Spec value 5
- Wants to see that the upkeep runs, or switch it off → Spec value 6
- Writes the playbook line for a lesson, wants finished stories archived → Spec value 7

## User journeys
First and daily:
- 1. A branch builds what a point of #9 asks 2. the reviewer answers `settled` 3. the merge ticks it with its commit. → test: points-source
- 1. A 27 days old story is started 2. refused, the points to check are printed 3. one cheap read, answers applied 4. it starts. → test: points-net
- 1. A lesson gets its playbook line 2. its entry is closed 3. the story can be archived. → test: lessons-close
Failure and recovery:
- 1. A settled point's PR is reverted 2. the point is open again. → test: points-source
- 1. The reader names a line that does not exist 2. the answer is refused, the point stays open. → test: points-net
- 1. Nobody checked for 14 days 2. the status says so with number and oldest story. → test: points-alarm
Another person or machine:
- 1. An agent tries to apply answers 2. refused; in Away a drop becomes a proposal. → test: points-net
Leaving and off:
- 1. `pointsDays` is 0 2. no start is refused, no status line. → test: points-alarm

## Spec values
1. **One place that knows the points.** New `scripts/story/points.js`: the points, their age (`checkedAt`, else `addedAt`; neither: due), what is due.
   - `trickster story points [<id>] [--json]` prints the due ones; it writes nothing.
   - The script marks what needs no reader: `twice` (same words as another point), `old plan` (`Spec:`, `Tests first:`, `Build, review, ship`), `ended` (`Depends on #n`, and #n is done). A mark is a proposal; value 3 applies it.
2. **At the source: the merge ticks what its branch settled elsewhere.**
   - A script compares the branch with the points of other stories: a changed file, command or setting the point names, or 3 rare words shared with the change note. At most 10, best match first; the rest is left to value 3.
   - The ship prints the list; the start hook gives it to the card-reviewer, who answers with the verdict: `--point "9.2: settled"` or `--point "9.2: not"`. An APPROVED with an answer missing is refused before anything is written, naming it. Unsure is `not`.
   - The merge ticks the settled ones with the merge commit; log: `settled by #12, PR 300`. A revert opens them again.
   - A folded wish (`from #x`) is never ticked this way: the main conversation decides.
   - A route without a card-reviewer lists nothing: value 3 covers it.
3. **The net: checked before work starts.** A point is due when nobody checked it for `pointsDays` days.
   - A start of spec-reviewer, test-writer, builder or Codex, and `card save`, is refused while the story has due points: `Blocked: 11 points of #84 were not checked for 27 days: trickster story points 84`.
   - One `explore-cheap` run reads the code, one answer a point. No due point: no agent.

   | Answer | What happens |
   |---|---|
   | `built <file>:<line>` | ticked with the commit git names for that line on the base; no such line: refused, stays open |
   | `twice <id>.<n>` | dropped, naming the one that stays |
   | `old <reason>` | dropped with the reason |
   | `fails <case>` | stays open, the case is added (value 4) |
   | `open` | stays |
   | `unclear <question>` | stays, goes to the user's round (value 5); the start goes on |

   - `trickster story points <id> --apply <file>`: the main conversation only, after reading the answers. One answer missing: nothing is written. Every answer counts as checked today. In Away a drop is a proposal; a tick is written.
   - A folded wish takes only `built`, `open` and `unclear`. The last copy of a point is never `twice`.
   - At "Line reached": the 5 stories with the oldest due points, in one run.
4. **Built but it failed anyway is not built.**
   - Before a problem or lesson is filed it is compared with what is built: not there, a new point; there but it failed, a point on the story of that part, with the case that shows it. Never closed as "already built".
   - `story step <id> "<text>" --case "<how to see it>"` keeps the case. Such a point is ticked only with `--test <file>`, a test in that commit.
   - The point opens again when that test file is gone from the base, or a red check on the base names it.
5. **Questions stay few.** Unclear points of a story join its own question round. At "Line reached": one round, at most 4. Unattended: none, they wait there.
6. **The alarm.** The status gets one line, high enough that a shortened status keeps it:
   - `Points: 23 not checked for 14 days (oldest #84, 27 days), 6 lessons open; last check 09-12`. Nothing due: no line.
   - `pointsDays` per work profile: 14, 0 is off, else 7 to 90. The start refusal names it, so a broken check never locks a story.
7. **A lesson closes with its home; a record needs no closing.**
   - Only `correction` entries are lessons. All other signals are automatic: the retro counts them, they hold no story out of the archive.
   - A lesson has a number (`84.r3`), printed when it is recorded. `--lesson 84.r3` on `story log --kind decision "Playbook: …"`, on `story idea --gap` or on `traps add` closes it with that home.
   - A `Playbook:` line without it is saved and prints the story's open lessons.
   - A session's own problem story ends in the daily upkeep once it has no open lesson.
8. **Finished points are history.** `story show <id>` prints open points in the story, ticked and dropped ones under `History` with commit or reason.

Tried on #84, 11 open points:

| Found by | Points |
|---|---|
| Script alone | 9 and 12 are the same; 1, 2, 3 are old plan lines; 4 as soon as #26 is done |
| The cheap read | 6 (at most 2 fix rounds) is built; 5, 7, 8, 10 need the code |
| Value 2 | none for sure: no point names a code file |

## Touches
**Files and callers**: `scripts/story/{steps,checklist,sync,git-done,verdict,verdict-record,cards,archive,daily,retro,retro-log,status,status-print,next-start,cli,cli-more,cli-inbox,cli-cards}.js`, `scripts/hooks/{agents-status,agents-status-recover,agent-verbs}.js`, `scripts/ship/ship.js`, `scripts/lib/{config-work,traps}.js`. New: `story/points`, `story/points-match`, `story/points-apply`.
**Texts**: rules `playbook-loop`, `story-writing`, `agent-reports`; agents `card-reviewer`, `explore-cheap`; skills `orchestrate` (list, notice, batch), `retro`, `session-end`; `docs/rules/team-playbook.md`.
**Gone or changed**: the playbook line "An old story … is refined before it is specced" (E, replaced by value 3), "nothing closes on its own" in `session-end` (E), `story show` prints ticked lines under `History` (A), `verdict` takes `--point` (B), `story tick` takes `--test` (C), `retro log` prints a number (D), open entries in `retro gather` are lessons only (D)
**Old tests** (search by hand):

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/story/story-whole-text.test.js` | update | `story show` order | A |
| `test/unit/story-management-mains.test.js` | update | new main-only verb | A |
| `test/story/story-agent-guard.test.js` | update | same, for agents | A |
| `test/story/verdict-command.test.js` | update | one more flag | B |
| `test/merge/merge-waits.test.js` | keep | own tick needs its own branch | B, C |
| `test/story/next-start.test.js` | update | Line reached names due points | C |
| `test/story/status-view.test.js` | update | one more line | C |
| `test/unit/work-profiles.test.js` | update | one more setting | C |
| `test/story/light-archive.test.js` | update | line 71: the open entry becomes a `correction` | D |
| `test/story/retro-intake-close.test.js` | update | only lessons count as open | D |
| `test/story/retro-intake-writer.test.js` | update | the number in the answer | D |
| `test/docs/three-things-texts.test.js` | update | texts of value 3 | E |

**Lanes**: story, unit, merge, docs. **Build items**: 18. **Route**: risky for B and C; else normal.
**In flight**: #1192 merges first, then #1208 (value 3 becomes a row in its list of start reasons).

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Points: the list, script marks, apply, history | 4 |
| B | At the source: match, reviewer's answer, tick, revert | 4 |
| C | Net and alarm: start refusal, Line reached, cases, status line with setting | 4 |
| D | Lessons and records: which need closing, number with home, archive, session stories | 4 |
| E | Texts and the filing rule | 2 |

Order: A, C, D, B, E.

## Alternatives and non-goals

| Taken | Tune what exists | Another way | Drop it |
|---|---|---|---|
| 2: script match, reviewer answers | compare from memory: skipped for weeks | a model reads all points at every merge: cost each time | the net alone: weeks late |
| 3: refused start, cheap read | the playbook line: skipped | a nightly read of all: pays for ones never built | things built twice |
| 3: commit from git | `story tick` with any commit: easy to invent | the reader names it: it has no git | ticks without proof |
| 4: case and test | words in the point: lost at the next read | rerun every case daily: slow | closed as built, fails again |
| 6: one status line | in the retro: too late | a notification: noise | today's gap |
| 7: only lessons need closing | close all 1341 by hand: 1180 say nothing | delete the records: the retro counts them | archive stays blocked |

- Agents of an ended app that still count as running: a small fix story of its own. Other state (the agent list), other moment (session start), and a hook on every agent start. The shared rule, "every loop has a closer", is #1208 value 8.

## Design probe
Relies on it: Yes: every start, card, review, merge and the status. The start check fails closed like the other start gates; `pointsDays: 0` is the way out.
Uncovered: A wrong `built` from the reader. Cover: the line must exist, the main conversation reads the answers, History shows the place.
General form: "Checked before use": anything written long ago is compared with the code when it is used, not on a calendar.
Wins: On #84 the script alone settles 4 to 5 of 11 points, the read settles the rest.
Loop: a new point or lesson opens it; a merge, a start or its home closes it; the status names what nobody checked.
Cost: Per merge no agent, a text search under 2 s, up to 10 short answers. Per story one cheap read, only with due points (estimate: 20,000 to 40,000 tokens).
Changeability: Marks, answers and matching rules are short lists in `points*.js`.

## Rollout
- New fields are optional: no format step; older versions keep unknown fields.
- `pointsDays` has a default. An older pinned copy must still read the config: tested.
- On day one all old points are due. No mass read: only the moments of value 3.
- The open lessons (at most 161) are settled once in the next retro, each with its home or a reason.
- Undo: revert a part's PR, or `pointsDays: 0`.

## Contract
- New: `story points [<id>] [--json]` (read only), `story points <id> --apply <file>` (main conversation only), `verdict --point`, `story step --case`, `story tick --test`, `--lesson` on three commands, profile key `pointsDays`.
- Changed: `story show`, the reasons a start or `card save` refuses, the status, what the retro calls open.
- Unchanged: tests-first, review and merge gates; a story's own open lines stop its merge.

## Test plan
Journey points-source (`test/story/points-source.test.js`):
  1. The branch changes a file #9.2 names → listed for the reviewer; `settled` → after the merge ticked with the merge commit; `not` → open.
  2. APPROVED with one answer missing → refused, no fact written. CHANGES needs no answers.
  3. The PR is reverted → 9.2 is open again. The merge fact read twice → one tick.
  4. 14 matches → 10 listed. A `from #x` line → never ticked. An answer for a point not listed → refused.
Journey points-net (`test/story/points-net.test.js`):
  1. A copy of #84's points → the script marks 9/12, 1, 2, 3; `points` writes nothing.
  2. Due points → spec-reviewer, test-writer, builder, Codex and `card save` refused; answers applied → they start.
  3. `built` with a missing line, an unanswered point, both copies `twice` → refused, nothing changed.
  4. An agent applies → refused. Away → drops are proposals, ticks are written.
  5. `fails` keeps the case; a tick without `--test` is refused; the test file gone or red on the base → open again.
  6. Only fresh points or own `Part` lines → no refusal; `unclear` answers → the start goes on.
Journey points-alarm (`test/story/points-alarm.test.js`):
  1. 13 days → no line; 14 days → the line with number, oldest and last check; a shortened status keeps it.
  2. `pointsDays: 0` → no line, no refusal. Never checked → "last check: never".
  3. Line reached with 7 due stories → the 5 oldest named; unclear points in one round of 4; unattended none.
Journey lessons-close (`test/story/lessons-close.test.js`):
  1. A story with 50 automatic entries → archived; with one open lesson → stays.
  2. `--lesson` on each of the three commands → closed with its home; an unknown number → refused, nothing saved.
  3. A session story without open lessons → ends in the daily upkeep; with one → stays.
Rules (unit tests): matching words and names; the marks; the setting's limits.
Test files: `test/story/points-source.test.js`, `test/story/points-net.test.js`, `test/story/points-alarm.test.js`, `test/story/lessons-close.test.js`, `test/unit/points-rules.test.js`

## Critique

## Status
- 23-12: draft. Next: critic, then the question round. Built after #1192 is merged.
- To check by the critic: the number of matches per merge on the real list. Tried on 13 points against 223 change notes: 3 shared rare words gave 0.13 matches a note; that they are the right ones is not proven.
