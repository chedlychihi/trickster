<!-- template: spec v4 -->
# Workflow gaps run 23-12 (#1189)

Feature: ten gaps of the workflow closed in one run, one branch, one pull request.
Goal: the user can trust that what counts as done is built, and that a big story is read before it is built.
Who: every user of trickster and the agents that run it. Notifications: value 7. Settings: value 8.
Screens: none.

**Build items:** 1 folded wishes stay visible · 2 state folder stays small · 3 a track goes first · 4 guards read commands only · 5 ready by script · 6 one current spec · 7 a queued merge reports · 8 what a fix costs · 9 every place of a hole · 10 one home for corrections

## Problem
| Gap | Seen |
|---|---|
| A story folded into another counts as done, its wish is not built | 22-12: pictures on cards (#959), #682, #238, #1104 part B, #874; the user: "I thought it was implemented" |
| Copies of the story list and cause records pile up | 22-12: 66 list copies of about 6 MB each (360 MB), 12,236 cause files in 30 days |
| Reordering the tracks asks for every active track by name, no skill names it | #1131 |
| A guard takes text inside a here-document for a command | night 21-12, about ten harmless writes refused |
| A big story is built from a spec nobody read as its builder; it waited for days | #965, #1181, the user: "you forget it for big stories" |
| The ready check passes on an old or a side spec of the story | #965 with `dashboard-complete.md` |
| A merge that waits in the queue can be refused without a word to the session that asked | night 21-12 |
| A finding does not say what its fix costs | #1026, the user 18-12 and 22-12 |
| A security hole is closed where it was found, its twin costs a second round | #973, round 2 |
| Corrections go to retro entries nobody reads | #1128, the user 21-12 |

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

## User journeys
First and daily:
- 1. Story A is moved into B 2. B shows "from A: <wish>" as an open line 3. B is merged, the line is open: B stays open and names it. → test: gaps-23-12-folded
- 1. The user says "put the dashboard first" 2. the plan's next story comes from that track. → test: gaps-23-12-tracks
- 1. A risky story with a spec agreed days ago is started 2. the start is refused with the command of the missing read 3. after the read it starts. → test: gaps-23-12-ready
Failure and recovery:
- 1. A queued merge is refused 2. the next turn of the session that asked starts with one line: which PR and why. → test: gaps-23-12-queue
Another person or machine:
- 1. A clone without these stories updates 2. old closed stories stay closed. → test: gaps-23-12-folded
Leaving and off:
- 1. The user drops the folded wish with a reason 2. B can be done. → test: gaps-23-12-folded

## Spec values
1. **A folded wish stays a line** (requirements traceability). `story resolve <id> moved|duplicate --to <b>`, `story merge` and the sweep's `duplicate` and `step` exits add to `<b>` one step `from #<id>: <title>`, at most 10 folded steps beside the 10 open ones.
   - `<b>` is done only when each such step is done or dropped by the user. A merge with one open leaves the story open and prints it: `#<b> stays open: <n> folded wishes are not built`.
   - No step: `<id>` was itself done with a merged PR, the target is done, or the words are the same as an open step's.
   - Stories closed before this version stay as they are.
2. **The state folder stays small** (artifact lifecycle), by the daily upkeep:
   - copies of the story list: of the 50 newest each one of the last 24 hours, then the last one of each of 14 days; the manifest keeps the lines of the copies that exist;
   - cause records: 14 days, at most 2,000, oldest first; what `story lessons` counts is written to one summary line a day before a record goes.
   - Never with `cleanup` off, before the clone's first cleanup, or through a link.
3. **A track goes first**: `trickster story track first <track>` puts it before the others, whose order stays. The plan follows as it does today. The skill `orchestrate` names it for "put X first" and "next plan should be X".
4. **Guards read commands only**: a here-document body counts as text for every hook that judges a shell command, unless it is fed to a shell (`bash <<EOF`, `sh`, `powershell`, `node`, `python`); then it is read as today. One function, used by all; a body whose end is not found is read as a command.
5. **Ready by script** (Definition of Ready). Before a `builder`, `codex` or `test-writer` start on a story with more than 3 build items or on the risky route, each missing point is one line with its command:

   | Point | Missing when |
   |---|---|
   | read as the builder | no `Pass: builder` read of this spec after its last change of values |
   | changed values | 3 or more values added or changed since that read |
   | open steps | an open step of the story fits no value: do, move or drop it |

   - Knob `refinement`: `always` refuses, `ask` refuses attended and unattended runs the read itself, `never` prints a warning. The reader records it: `fact: critiqued … pass=builder`.
   - A stale spec is refused in Light too: `staleSpecs` is `block` there, other Light knobs stay.
6. **One current spec** a story: the one in the job card, else the last one agreed by the user. The ready check, the `Owner:` line and the steps read only that one. A spec that says `Belongs to <spec>` is a side spec and never passes alone.
7. **A queued merge reports**: refused or failed, it writes one line for the session that asked, shown once at its next turn: `PR <n> is not merged: <first line of the reason>`. A merged one is shown as today.
8. **What a fix costs** (cost-benefit): each finding of a reviewer or a critic ends with `Cost: <size>, <what it adds: a round, a file, a rule>. <Now | List>: <reason>`. A real security hole is always `Now`. A finding that would change an answer of the user is a question, never a fix.
9. **Every place of a hole** (root cause): the fix brief of a security finding names the question behind it ("was this read before?"); the builder lists every place that asks it, in the hand-off, before the first change, and closes them through one function.
10. **One home for corrections**: a correction of the user is one line in the playbook the same turn, as rule `playbook-loop` says. `story retro log --signal correction` answers with that home and writes nothing; retro reads the lines of the playbook younger than its last run instead.

## Reuse
`changeStep` of `steps.js`; `prune` and the manifest of `copies.js`; the daily run of `daily.js`; `VERBS` of `tracks.js`; the here-document reader of `git-flags-nest.js`; `assess` of `spec-ready.js`; `merge-queue.js`, which knows who asked.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Stories: folded wishes, tracks | 2 |
| B | State folder and guards | 2 |
| C | Ready by script, one current spec (after #1181) | 2 |
| D | Merge queue line | 1 |
| E | Review and correction texts (after #1181) | 3 |

## Touches
| What | Files |
|---|---|
| A | `scripts/story/resolve.js`, `scripts/story/steps.js`, `scripts/story/triage-state.js`, `scripts/story/sync.js`, `scripts/story/tracks.js`, `scripts/story/cli-status.js`, `skills/orchestrate/plan.md` |
| B | `scripts/story/copies.js`, `scripts/story/daily.js`, `scripts/lib/causes.js`, `scripts/story/lessons.js`, `scripts/hooks/agent-verbs.js`, `scripts/hooks/shell-gates.js`, new `scripts/lib/heredoc.js` |
| C | `scripts/story/spec-ready.js`, `scripts/story/ready-check.js`, `scripts/story/specs.js`, `scripts/lib/config-work.js`, `scripts/story/fact-lines.js`, `skills/feature-build/SKILL.md` |
| D | `scripts/ship/merge-queue.js`, `scripts/hooks/story-state.js` |
| E | `agents/card-reviewer.md`, `agents/security-reviewer.md`, `agents/spec-reviewer.md`, `agents/builder.md`, `rules/agent-reports.md`, `rules/playbook-loop.md`, `skills/retro/SKILL.md`, `skills/orchestrate/SKILL.md`, `scripts/story/retro-log.js`, `scripts/story/retro.js` |
| Docs | new `docs/changes/1189-gaps-run-23-12.md` |
| New tests | `test/story/gaps-23-12-folded.test.js`, `test/story/gaps-23-12-tracks.test.js`, `test/story/gaps-23-12-ready.test.js`, `test/merge/gaps-23-12-queue.test.js`, `test/unit/gaps-23-12.test.js`, `test/docs/gaps-23-12-texts.test.js` |

## Alternatives and non-goals
| Rejected | Why |
|---|---|
| Reopen every old folded story | 590 of them; the lost ones were found by hand on 22-12 |
| A second list of folded wishes | steps are what the user already sees |
| Refuse `moved` without a step | the sweep closes dozens at once |
- Out: a clean-up of the agents' temporary folders (Claude's own); what #1151 does with old stories.

## Design probe
Uncovered: a wish that was written only in a chat.
General form: work leaves the list only by being built or dropped.
Wins: "done" can be believed.
Cost: a story that took in others closes later.
Changeability: a new readiness point is one row and one function.

## Rollout
- Parts A, B and D first. C and E after #1181 is merged: same files.
- B and #1184 both change `agent-verbs.js`: #1184 merges first.
- No config step: only the shipped value of `staleSpecs` for Light changes.

## Contract
| New | Shape |
|---|---|
| step of a folded wish | today's step plus `from: <story id>` |
| fact `critiqued` | today's fields plus `pass: "builder"` |
| command | `trickster story track first <track>` |

## Test plan
Journey gaps-23-12-folded (`test/story/gaps-23-12-folded.test.js`):
- the step is made for moved, duplicate and merge; not for a built story; the target stays open after its merge until the step is done or dropped; an old list is unchanged
Journey gaps-23-12-tracks (`test/story/gaps-23-12-tracks.test.js`):
- one name is enough, the others keep their order, an unknown name is refused, the plan's next story follows
Journey gaps-23-12-ready (`test/story/gaps-23-12-ready.test.js`):
- each missing point alone, small story free, the three knob values, a side spec never passes, an older agreed spec does not stand in
Journey gaps-23-12-queue (`test/merge/gaps-23-12-queue.test.js`):
- a refused queued merge gives one line, once, to the session that asked, not to another
Unit (`test/unit/gaps-23-12.test.js`):
- list copies and causes at their limits, links and `cleanup` off; a here-document as text, fed to a shell, without its end
Texts (`test/docs/gaps-23-12-texts.test.js`):
- the cost line and the places line stand in the files that need them; `retro log --signal correction` writes nothing

## Critique

## Status
- 22-12: drafted after the user's yes to the night plan. Next: a critic, then the tests of A, B and D.
