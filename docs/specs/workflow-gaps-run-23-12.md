<!-- template: spec v4 -->
# Workflow gaps run 23-12 (#1189)

Feature: fifteen gaps of the workflow closed in one run, one branch, one pull request.
Goal: the user can trust that what counts as done is built, and that a big story is read before it is built.
Who: every user of trickster and the agents that run it. Notifications: value 7. Settings: value 8.
Screens: none.

**Build items:** 1 folded wishes stay visible · 2 state folder stays small · 3 a track goes first · 4 text that names a command · 5 ready by script · 6 one current spec · 7 a queued merge reports · 8 what a fix costs · 9 every place of a hole · 10 one home for corrections · 11 a reopened story takes its own work · 12 a damaged list is restored · 13 the config follows its format · 14 the shipper reads the end · 15 the start text counts the same twice

## Problem
| Gap | Seen |
|---|---|
| A story folded into another counts as done, its wish is not built | 22-12: pictures on cards (#959), #682, #238, #1104 part B, #874; the user: "I thought it was implemented" |
| Cause records pile up | 22-12: 12,236 files in 30 days |
| Reordering the tracks asks for every active track by name, no skill names it | #1131 |
| A guard takes text inside a here-document for a command | night 21-12, about ten harmless writes refused; reading past such text was refused twice for safety (01-12, 12-12) |
| A big story is built from a spec nobody read as its builder; it waited for days | #965, #1181, the user: "you forget it for big stories" |
| The ready check passes on an old or a side spec of the story | #965 with `dashboard-complete.md` |
| A merge that waits in the queue can be refused without a word to the session that asked | night 21-12 |
| A finding does not say what its fix costs | #1026, the user 18-12 and 22-12 |
| A security hole is closed where it was found, its twin costs a second round | #973, round 2 |
| Corrections go to retro entries nobody reads | #1128, the user 21-12 |
| A reopened story takes no agent, its old merged PR counts | 23-12: #965, three refusals |
| After a crash the story list was all zeros; both restore commands read it first and refuse | 22-12 |
| The pull request that raises the config format cannot also raise this repository's config | #1181 |
| A red run on GitHub was reported as "still running", nobody read its end | PR 610 |
| A budget test counts another number in each run | #1086 |

## Use cases
- Finds a wish still open after its story was folded → Spec value 1
- Keeps a small state folder without cleaning → Spec value 2
- Says "put the dashboard first" → Spec value 3
- Writes a file whose text names a command → Spec value 4
- Starts a big story that waited → Spec value 5
- Rewrites a spec that has an older one → Spec value 6
- Queues a merge and learns that it failed → Spec value 7
- Sees whether a review round is worth it → Spec value 8
- Gets a hole closed everywhere at once → Spec value 9
- Finds every correction in one file → Spec value 10
- Gives work to a story that was reopened → Spec value 11
- Gets the list back after a crash → Spec value 12
- Updates trickster in its own repository → Spec value 13
- Learns that a pull request is red → Spec value 14

## User journeys
First and daily:
- 1. Story A is moved into B 2. B shows "from A: <wish>" as an open line 3. B is merged, the line is open: A is open again and says why. → test: gaps-23-12-folded
- 1. The user says "put the dashboard first" 2. the plan's next story comes from that track. → test: gaps-23-12-tracks
- 1. A risky story with a spec agreed days ago is started 2. the start is refused with the command of the missing read 3. after the read it starts. → test: gaps-23-12-ready
Failure and recovery:
- 1. A queued merge is refused 2. the next turn of the session that asked starts with one line: which PR and why. → test: gaps-23-12-queue
Another person or machine:
- 1. A clone without these stories updates 2. old closed stories stay closed. → test: gaps-23-12-folded
Leaving and off:
- 1. The user drops the folded wish with a reason 2. B is merged, A stays closed. → test: gaps-23-12-folded

## Spec values
1. **A folded wish stays a line** (requirements traceability). `story resolve <id> moved|duplicate --to <b>`, `story merge` and an Inbox duplicate add to `<b>` one step `from #<id>: <title>`. The sweep's `step` exit marks its own step instead of adding one.
   - `<b>` closes at its merge as today. Each such step still open then reopens story `<id>` with the note `not built in PR <n>`. After `story merge`, where `<id>` is gone, today's question about open steps asks.
   - These steps count in no limit of open steps and need no Done-when line. Only the main conversation ticks or drops one, a drop with a reason.
   - No step: `<id>` was itself done with a merged PR, the target is done, or the duplicate was found by its words (`related.js`, 80% the same).
   - Stories closed before this version stay as they are.
2. **Cause records have a limit** (artifact lifecycle): the daily clean-up also keeps at most the newest 2,000, by the time in the file name. The copies of the story list stay as today: #1175 makes each one smaller.
3. **A track goes first**: `trickster story track first <track>` puts it before the others, whose order stays. The plan follows as it does today. The skill `orchestrate` names it for "put X first" and "next plan should be X".
4. **Text that names a command** goes through the Write tool: one line in `rules/agent-traps.md`. No guard changes.
5. **Ready by script** (Definition of Ready). Before a `builder`, `codex` or `test-writer` start on a story with more than 3 build items or on the risky route, the spec was read as its builder. Missing: no `critiqued` fact with `pass=builder` for this spec, or 3 or more values added or changed since the commit it names.
   - Work with a `tests-written` or `built` fact goes on. The critic check ignores facts with `pass=builder`; `pass` is optional in the fact line, and the reader's own text tells it to write it.
   - Knob `refinement`: `always` and `ask` refuse with the command that starts the reader, so an unattended run starts it and goes on; `never` warns.
   - A stale spec is refused in Light too: `staleSpecs` is `block` there, other Light knobs stay.
6. **Every spec of a story must pass**, except one with a line `Belongs to <spec>` or `Replaced by <spec>`. The refusal names the first that does not. Only such specs: not ready.
7. **A queued merge reports**: the queue entry keeps the session that asked (`CLAUDE_CODE_SESSION_ID`). Refused or failed, the run adds one line to that session's queue, shown after its next tool call: `PR <n> is not merged: <first line of the reason>`. No session id: printed as today.
8. **What a fix costs** (cost-benefit): in `rules/review-buckets.md`, each finding of a hand-off ends with `Cost: <size>, <what it adds>`. One that changes an answer of the user is a question, never a fix.
9. **Every place of a hole** (root cause): in `agents/builder.md`, before a security fix the builder lists every place that asks the same question, then closes them through one function.
10. **One home for corrections**: the correction hint, `skills/orchestrate/SKILL.md` and `skills/session-end/SKILL.md` ask for the playbook line and its note `Playbook: <file> now says …`, no longer for a retro entry. The command and its `understanding` hint stay.
11. **A reopened story takes its own work**: `ownCard` accepts a merged PR that equals the story's `reopenedPr`, as `stages.js` does. The refusal of a main story counts and names only sub-stories that are neither done nor in the Inbox. A parent that builds its own part A while parts are open stays allowed.
12. **A damaged list is restored** (crash safety). `story restore <copy>` starts when the list is no valid JSON. Under the list's lock: read again, stop if it is good now; check the copy; COPY the damaged bytes to `stories.damaged-<time>.json`; rename the restored list over it. There is never a moment without a list.
   - Stories the facts log knows as added after the copy come back, by the loop `restore.js` has. The answer says that the last change of steps or order may be missing.
   - Bare `story restore` lists the copies as today, also with a damaged list. `doctor --restore` rebuilds from facts and GitHub only when no copy reads. A subagent is refused in every form that writes.
   - The message about a damaged list names the command with the newest copy that reads. Only the story list is flushed to disk before its rename.
13. **The config follows its format one step later**, in this repository only: it may be one format behind the package, as the tests allow since #1181; the next pull request brings it up, after `/trickster:update` ran. This one brings it to 21 (the user's yes, 23-12). No gate changes.
14. **The shipper reads the end**: one line in `agents/pr-shipper.md`: report after the required run ended, with its result.
15. **The start text counts the same twice**: `budget-runs.js` sets `TRICKSTER_LOAD_FACTOR` to 3 for the session-start run, so its time limit does not drop a text. No size limit changes. The leftover list writer in `scripts/audit/budget-counter.js` goes.

## Reuse
`resolve.js` and `reopen.js`; `pruneCauses`; `VERBS` of `tracks.js`; `assess` of `spec-ready.js`; `merge-queue.js`, which already knows which agent asked; `queueOf`, which already shows a line to one session; `Playbook:` lines, which retro already reads.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Stories: folded wishes, tracks | 2 |
| B | Cause limit and the text rule | 2 |
| C | Ready by script, every spec passes | 2 |
| D | Merge queue line | 1 |
| E | Review and correction texts | 3 |
| F | Reopened story, restore of the list | 2 |
| G | Own config, ship report, stable count | 3 |

## Touches
| What | Files |
|---|---|
| A | `scripts/story/resolve.js`, `scripts/story/steps.js`, `scripts/story/triage-state.js`, `scripts/story/inbox.js`, `scripts/story/extras.js`, `scripts/story/stories.js`, `scripts/story/sync.js`, `scripts/story/tracks.js`, `scripts/story/cli-status.js`, `skills/orchestrate/plan.md` |
| B | `scripts/lib/causes.js`, `rules/agent-traps.md` |
| D to G | the files of "Second half" in Rollout, plus `scripts/lib/artifacts.js`, `bin/trickster.js`; C follows after #1101 |
| C | `scripts/story/spec-ready.js`, `scripts/story/cards.js`, `scripts/story/cli-cards.js`, `scripts/story/fact-lines.js`, `scripts/lib/config-work.js`, `agents/spec-reviewer.md`, `skills/feature-build/SKILL.md`, `docs/specs/work-profiles.md`, `docs/specs/stale-specs.md`, `skills/orchestrate/notice.md` |
| Old tests | `test/unit/work-profiles.test.js`, `test/unit/stale-specs.test.js`, `test/unit/retro-intake-hooks.test.js`, `test/helpers/look-ok-chat.js` |
| Docs | new `docs/changes/1189-gaps-run-23-12.md` |
| New tests | `test/story/gaps-23-12-folded.test.js`, `test/story/gaps-23-12-tracks.test.js`, `test/story/gaps-23-12-ready.test.js`, `test/merge/gaps-23-12-queue.test.js`, `test/unit/gaps-23-12.test.js`, `test/docs/gaps-23-12-texts.test.js` |

## Alternatives and non-goals
| Rejected | Why |
|---|---|
| Reopen every old folded story | 590 of them; the lost ones were found by hand on 22-12 |
| A second list of folded wishes | steps are what the user already sees |
| Keep the story that took the wish in open after its merge | a merged pull request means done, and a second one for the same story is refused |
| Skip text inside a here-document in the guards | such text can still run (`$(…)`, a pipe to a shell); every reader that skipped it was fooled |
| A ready row for open steps | whether a step fits a value needs judgement, no script has it |
- Out: a clean-up of the agents' temporary folders (Claude's own); what #1151 does with old stories.

## Design probe
Uncovered: a wish that was written only in a chat.
General form: work leaves the list only by being built or dropped.
Wins: "done" can be believed.
Cost: a wish that was not built comes back as an open story.
Changeability: a new readiness point is one row and one function.

## Rollout
- One branch, one pull request. A and B are built now, C, D and E after #1181 and #1086 are merged (same files), then it ships.
- The second half's files go into Touches when its build starts, after #1101 (`config-work.js`).

| Second half | Files |
|---|---|
| C | `scripts/story/spec-ready.js`, `scripts/story/specs.js`, `scripts/lib/config-work.js`, `scripts/story/fact-lines.js`, `agents/spec-reviewer.md`, `skills/feature-build/SKILL.md` |
| D | `scripts/ship/merge-queue.js`, `scripts/ship/merge.js` |
| E | `rules/review-buckets.md`, `agents/builder.md`, `scripts/hooks/guided-collab.js`, `skills/orchestrate/SKILL.md`, `skills/session-end/SKILL.md` |
| F | `scripts/story/cards.js`, `scripts/story/spec-parts.js`, `scripts/story/cli-moves.js`, `scripts/story/restore.js`, `scripts/story/store.js`, `scripts/lib/artifacts.js`, `bin/trickster.js`, `scripts/audit/budget-runs.js`, `trickster.config.json`, `CLAUDE.md`, `agents/pr-shipper.md`, `scripts/audit/budget-counter.js`, `test/unit/budgets.test.js` |
| Docs and old tests | `docs/specs/work-profiles.md`, `test/unit/stale-specs.test.js`, `test/unit/work-profiles.test.js` (Light refuses a stale spec), `test/unit/retro-intake-hooks.test.js` (the hint's text) |
- No config step: only the shipped value of `staleSpecs` for Light changes.

## Contract
| New | Shape |
|---|---|
| step of a folded wish | today's step plus `from: <story id>` |
| queue entry | today's `{ args, by }` plus `session` |
| fact `critiqued` | today's fields plus `pass: "builder"` |
| command | `trickster story track first <track>` |

## Test plan
Journey gaps-23-12-folded (`test/story/gaps-23-12-folded.test.js`):
- the step is made for moved, duplicate, merge and an Inbox duplicate, once for the sweep's step; not for a built story; an open one reopens its story at the merge, a ticked or dropped one does not; a subagent cannot tick it; an old list is unchanged
Journey gaps-23-12-tracks (`test/story/gaps-23-12-tracks.test.js`):
- one name is enough, the others keep their order, an unknown name is refused, the plan's next story follows
Journey gaps-23-12-ready (`test/story/gaps-23-12-ready.test.js`):
- no builder's read, one that is too old, started work goes on, small story free, the three knob values; a builder's read never stands in for the critic; an unread second spec stops, a side spec does not
Journey gaps-23-12-queue (`test/merge/gaps-23-12-queue.test.js`):
- a refused queued merge gives one line, once, to the session that asked, not to another
Journey gaps-23-12-restore (`test/story/gaps-23-12-restore.test.js`):
- a list of zeros: the copy comes back with stories added after it, the damaged bytes are kept; two processes at once leave one good list; a subagent is refused; a reopened story with an old merged PR takes its card, a plain main story does not
Unit (`test/unit/gaps-23-12.test.js`):
- causes at their limit, the newest kept
Texts (`test/docs/gaps-23-12-texts.test.js`):
- the cost line, the places line and the Write tool line stand in the files that need them; the correction hint names the playbook

## Critique
Critic: spec-reviewer at 4f836915, 10 findings
- 1 taken: skipping such text opens a hole → value 4 is one rule line.
- 2 taken: a merged story cannot stay open → value 1 reopens the wish's own story.
- 3 taken: the last agreed spec would hide an unread one → value 6.
- 4 taken: two of three rows guard nothing → value 5.
- 5 taken: list copies are already limited → value 2.
- 6 taken in part → Rollout: the order; one pull request stays, the user's rule.
- 7 taken: the command is needed by other parts → value 10.
- 8 taken: the queue does not know the session yet → value 7.
- 9 taken → values 8 and 9 are one line each.
- 10 taken → Touches, old tests.
Owner: recommended answers, unattended 23-12, values 402c0771, main ef23761e0

Critic: spec-reviewer at a6ee69604a5d8bc2423076d57e095a6b7375c49a, 5 findings
- 1 taken: the old merged PR was the cause → value 11.
- 2 taken: copy, never move, under the lock → value 12.
- 3 taken: added stories come back, the commands stay apart → value 12.
- 4 taken: the agent and view files already cope → left out.
- 5 taken: a time limit drops the text → value 15.

## Status
- 22-12: drafted after the user's yes to the night plan. Next: a critic, then the tests of A, B and D.
- 22-12: Parts A and B implemented: folded wishes, track first, the 2,000-cause limit and the Write tool line. Parts C, D and E remain for their follow-up cards on this branch.
- 23-12: tests first for values 11, 12 and 14, after a83b5bde. Parts C to G remain to build.
- 23-12: values 5 to 15 built, the config at format 21.
- 23-12: the line in CLAUDE.md waits for the user.
