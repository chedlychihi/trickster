<!-- template: spec v4 -->
# Speedometer: was the work good, was the effort smart, does it get better (#1178)

Feature: each story shows how good its work was and where its time went, while it runs. The retro names the biggest avoidable wait.
Targets: none (no screen changes).
Done when: `trickster next <id>` says first time right or the fix rounds, then work, rework and each wait by cause.
Not included: a screen (later in the story's report window, #989), causes that come back and rules against them (#982), linking a repair story to the story it repairs, tokens, comparing people or sessions, splitting CI from the merge, hook speed (#825 has its own proof), work of the main conversation, a record of a start refused for another story's file.
Follow-up: one `waiting` fact for that refused start, once the figures show that it matters.
Threat model: a sloppy agent, never a hostile one. Bug classes: a number that rewards skipping a check, a guess shown as a fact, a wait blamed on a person, a figure that leaves the machine, a failing count that stops a command.

## Goal

Applies the principle "Speed is the result" of `docs/specs/trickster.md` (value 10). The numbers answer three questions, in this order:

| Question | Answered by |
|---|---|
| Was the work good? | Right at the first review, or the fix rounds; reopened after the merge |
| Was the effort smart? | Work, rework, waits that could be avoided |
| Does it get better? | The shares of two periods beside each other |

## What exists

| Piece | Records | Missing |
|---|---|---|
| `scripts/story/history.js:14` `historyOf` | Stages with their times, from the facts | Inside a stage, work and waiting are one |
| `scripts/story/retro-lenses.js:31` `gatherLifecycle`, `:63` `gatherParallelism` | Minutes per stage; how long a freed story waited | The cause; only stories with `after` |
| `scripts/story/retro.js:45` `trend`, `retro-log.js` | Numbers against the last retro | Marks a shorter time and more throughput as better |
| `scripts/story/facts.js:15` `capped`, `hold` | Start refused by the cap; hold with its stories | A start refused for a file is only printed |
| `scripts/lib/agent-runs.js:81` | Seconds, tokens and outcome per agent end | Seconds count waiting too |
| `scripts/story/next.js:48` | Fix round from `fixes` facts (11 ever) | The verdicts have the rounds |

## Measured, 22-12

The last 20 merged stories, from the first start or refused start to the merge, counted by values 2 and 3: 2,680 minutes.

| Where the time went | Minutes | Share |
|---|---|---|
| Nothing was running after a step ended | 1,002 | 37% |
| Work | 578 | 22% |
| Rework | 334 | 12% |
| Session off | 307 | 11% |
| Checks and merge | 151 | 6% |
| A free place (the cap) | 94 | 4% |
| Your answer | 82 | 3% |
| Another story | 65 | 2% |
| Unknown: a start without a stop | 35 | 1% |
| Fix or review not started | 32 | 1% |

- Good work: 12 of 20 right the first time. The other 8 took 16 fix rounds; rework is 37% of all agent time.
- Right the first time, per 7 days since 01-12: 29% (24 of 82), 41% (59 of 144), 41% (39 of 94).
- One class in two or more fix rounds of a story: "screen target difference" in 4 (#1160), another in 2 (#1065).
- Four stories (#1127, #1135, #830, #1150) hold 98% of the time in which nothing was running.

**Limits of the data**
- 277 of 2,149 `agent-resumed` facts follow their own stop within 10 seconds, so a finished agent looks busy. #1172 value 21 fixes it.
- CI and the merge after it are one stretch. When a question was asked is not recorded, only the critic before it and the agreement after it.
- What the main conversation does itself is not recorded: it counts as nothing running.

## Use cases
- A user asks why a story takes so long → Spec value 1
- The AI that runs trickster sees a story standing still → Spec value 4
- An agent was cut off and never reported its end → Spec value 2
- The next session continues a story that waited → Spec value 5
- A user asks whether the last change of the workflow helped → Spec value 7
- Somebody wants to compare people or sessions → Not included
- A user wants no hints → Spec value 4

## User journeys
First and daily:
- 1. A story is refused twice for the cap 2. `trickster next <id>` names the wait and the way out 3. it starts, gets a fix round, merges 4. `story show` leads with the fix round → test: speedometer
Failure and recovery:
- 1. Facts are missing or damaged 2. the command prints its usual lines without the figure → test: speedometer-broken
Another person or machine:
- 1. A second clone asks 2. it sees only its own stories and figures → test: speedometer-clone
Leaving and off:
- 1. `waitHintMinutes` is 0 2. no hint anywhere, `story show` still answers → test: speedometer-off

## Spec values

The line
1. Quality first, then the time, largest part first, in words that need no knowledge of trickster:
   `Right the first time. 2 h 36 min: 1 h 28 min nothing was running after a step ended, 57 min work, 5 min for your answer, 6 min other` (#1150)
   - An open story says `so far`, a reopened one adds `reopened after the merge`.
   - Parts are rounded to minutes and the total is the sum of the rounded parts. Parts under 5 minutes are `other`, but never `nothing was running`.
   - Under 15 minutes in all: only the quality words. The same for an open story without a builder, test-writer or Codex span, unless it waits for a place or another story: the main conversation builds it itself.
2. The clock runs from the first start or refused start to the merge; after a reopening it starts again.
   - A span goes from `agent-started`, `agent-resumed` or `codex-started` to its `agent-stopped`, `codex-done` or `codex-red`. Overlapping spans of a story are merged: a minute counts once.
   - A span without a stop ends at the last activity recorded for it (the newest fact with its agent id, or its last sign on the running list), else at the story's next fact. It is `unknown`, never work. An agent still on the running list goes on until now.
   - A minute with a span is work or rework (value 3). Any other minute has the first cause that fits:

| Cause | Start | End | Avoidable |
|---|---|---|---|
| Unknown | A start without a stop | Its last activity | no |
| Checks and merge | `shipped`; a pr-shipper's span after it counts here | `merged` | no |
| Session off | The last fact in the clone, 30 minutes or more before the next | The next fact | no |
| Another story | `hold` with `after` | `unhold`, or the next start | yes |
| A free place | `capped` | The next start | yes |
| Your answer | `critiqued`, `look-asked` | `spec-agreed`, `look-ok` | no |
| Fix not started | `verdict` CHANGES | The next start | yes |
| Review not started | `built`, `codex-done` | The next start | yes |
| Nothing was running after a step ended | Every other minute | The next start | counted, not called avoidable |

3. Good work is read from the verdicts of the code, security and lens reviewers over the whole story: valid and not forced. A refused or malformed verdict line is no round.
   - `Right the first time`: at least one APPROVED and no CHANGES. `Needed <n> fix rounds`: the shas with a CHANGES. `Fix round <n>` while it is open. No such verdict: `Not reviewed`.
   - A class that two CHANGES rounds share is named after the rounds.
   - Rework is every span minute after the first CHANGES, or of the ci-fixer. `next` counts its fix round the same way.

Where it appears
4. A hint: one line under the story in `trickster next` and `trickster story status`, when the current wait is at least `waitHintMinutes` long (work-profile knob, 0 to 1,440, default 30, 0 is off).

| Wait | Way out |
|---|---|
| A free place | The oldest story in flight on which nothing runs |
| Another story | That story and its state |
| Fix or review not started | The story's `next:` step |
| Nothing was running | The `next:` step, only when one was due: the last fact is `tests-written` or `spec-agreed` |

   - A held story is not in flight: its hint (another story) stands only in `trickster next <id>`.
   - Every other wait is only counted. A hint never suggests leaving out a check, a review or a question, a bigger cap or a smaller route.
5. The full line stands in `trickster next <id>` and `story show <id>`, in `next <id>` with the hint under it. The status shows the hint only: a new session and its hand-off get it unasked.
6. Never in an agent's brief or report, the chat after each step, `story list`, a PR, an issue or CI: a builder who sees a clock hurries. Nothing leaves the machine.

Over many stories
7. `trickster story retro gather` adds `speed`: right the first time, rework share, avoidable share, the minutes per cause, the biggest avoidable cause with its three longest stories. Under 5 merged stories: `too few stories`. `--since <date> --until <date>` gives one period, so two runs compare before and after a change.
8. The trend marks quality and shares, never speed. This changes what the retro prints today (`scripts/story/retro.js:27-28`, `:45-52`):
   - Right the first time: more is better. Rework share and avoidable share: fewer is better.
   - No mark: `mergesPerDay`, `releasesPerWeek`, `throughput`, `leadMedian`, `medianTotal`, `restoreMinutes`, `readyWaitMax` and the minutes per cause. `retro report` refuses a finding with one of them as its `metric`; an older pick on one is shown without helped or not.
9. The retro and the draft of the next plan name the biggest avoidable wait beside right the first time, and the share of nothing running. No name of a person, session or model, no list of the slowest.

The principle
10. "Speed is the result" stands as a table under the opening paragraph of `docs/specs/trickster.md`, for any project, no person named. Its rows:

| Part | Meaning |
|---|---|
| Good work | Right the first time comes before fast |
| Smart effort | The path that fits the size, no avoidable wait |
| Training | A cause that came back becomes a rule and stays away |
| Speed | Their result; never a target, score or ranking: that rewards skipped checks |
| Any rider | The result does not depend on which user or AI runs it |

## Parts

| Part | One concern | Build items |
|---|---|---|
| A | One count over the facts | 1 |
| B | The line and the hint | 2 |
| C | Over many stories, and the principle | 2 |

One branch, one PR, in this order:
- A1 the pure count `speedOf` (2, 3)
- B1 the line in `next` and `show`, the fix round from verdicts (1, 3, 5, 6) · B2 the hint, the knob, the status (4, 5)
- C1 the retro, its marks, the texts and the change note (7, 8, 9) · C2 the principle (10)

## Touches

**Files and callers**:
- A: `scripts/story/speed.js` (new)
- B: `scripts/story/next.js`, `scripts/story/workflow-lines.js`, `scripts/story/cli.js`, `scripts/story/cli-status.js`, `scripts/story/status-print.js`, `scripts/lib/config-work.js`
- C: `scripts/story/retro.js`, `scripts/story/retro-lenses.js`, `skills/retro/SKILL.md`, `skills/orchestrate/batch.md`, `docs/specs/trickster.md`, `docs/changes/1178-speedometer.md` (new)

**Old tests**: `test/story/workflow-map.test.js`, `test/story/phase3-stories.test.js`, `test/story/status-view.test.js`, `test/unit/work-profiles.test.js`
**Lanes**: story, unit, docs
**Build items**: 5
**Precondition**: #1172 value 21 is merged; here only a guard test.
**Size**: `docs/specs/trickster.md` is over its limit: C2 may add 400 bytes, so it shortens the opening.
**In flight**, all land first: #1172 (`next.js`, `workflow-lines.js`, `batch.md`), #973 (`next.js`, `config-work.js`), #1151 (`config-work.js`, `batch.md`), #934 (`next.js`). #895 shares no file.

## Alternatives and non-goals

| Option | Why not |
|---|---|
| A timer that agents or the user start and stop | A second clock, forgotten at once |
| Sum the seconds in `runs.jsonl` | Counts waiting as work |
| A mark for the main conversation's work | A hook and a record for an unmeasured share |

## Design probe
Uncovered: a story worked on in two clones shows each clone's half → Not included
General form: `speedOf(facts, story)` is pure; `next`, `show`, `status`, the retro and later the dashboard print it
Wins: the baseline above proves or refutes the short route
Cost: no new record, no token, no CI minute, no extra read of the facts
Changeability: causes, words and ways out are one table in `scripts/story/speed.js`

## Rollout
No migration, no new fact kind: older stories are counted too. In older facts a resume within 10 seconds of that agent's stop is skipped. Undo: revert.

## Contract
- New: knob `work.profiles.<name>.waitHintMinutes`, gathered key `speed`, `retro gather --until`, `speed` in `next --json`.
- Changed: `story show <id>` gains one line, `next <id>` one and the hint, the all-stories `next` and the status at most one per story in flight; the retro's marks and allowed metrics (value 8).
- Kept: the 6 other lines of `next`, every number of the retro.

## Test plan
Journey speedometer (`test/story/speedometer.test.js`):
  1. The facts of #1173, merged → `Needed 1 fix round`, 94 min for a free place, 65 min for another story; the total is the sum of the parts
  2. A wait of 29, then 30 minutes → no hint, then one with its way out
  3. Nothing running after `tests-written` → a hint; after a stop with no step due → none
  4. 14 minutes in all, or an open story without a builder → only the quality words
Journey speedometer-broken (`test/story/speedometer.test.js`): a cut-off line, a time in the future, control characters in a reason → the command works
Journey speedometer-clone (`test/story/speedometer.test.js`): another clone's facts → not counted
Journey speedometer-off (`test/story/speedometer.test.js`): knob 0 → no hint, `show` answers
Retro (`test/story/speedometer-retro.test.js`): two periods; 4 stories → `too few stories`; each mark of value 8; a `medianTotal` metric → refused
Spans (`test/unit/speed.test.js`): each start with its stop; two overlapping; no stop → `unknown`; still running; a hand-back's late event leaves nobody running (guard, #1172)
Rules (`test/unit/speed.test.js`): each row of value 2's table and their order; forced, malformed, ux and spec verdicts are no round; no APPROVED → `Not reviewed`; a shared class; ci-fixer; reopened; no hint names skipping, a cap or a route; no brief, PR body or list contains the line
Test files: `test/story/speedometer.test.js`, `test/story/speedometer-retro.test.js`, `test/unit/speed.test.js`

## Decisions

Orchestrator, 22-12:

| Question | Answer |
|---|---|
| From how many minutes does a wait get a hint? | 30: it speaks on 3 of the 20 stories |
| Does the waiting for the owner's answer show? | Yes, counted in the line, never as a hint |
| Which figure does the plan name each week? | The biggest avoidable wait, beside first time right |

## Critique
- What a span is, and one without a stop, was not defined → Spec value 2
- The `worked` mark adds a hook and a record for a guess → Alternatives and non-goals
- Right the first time without any approval → Spec value 3
- The trend would call speed better → Spec value 8
- "Came back" doubles #982 → Not included; the shared class stays, Spec value 3
- Causes had no start and end; "nothing running" was called avoidable → Spec value 2
- The `waiting` fact is not needed for the first version → Not included, follow-up
- Words, short stories, totals, own builds → Spec value 1
Owner: recommended answers, unattended 22-12, values a97468d0, main 2e4a88fd3
Checked: 22-12 at main 9bab971d8, The merged stories add knobs and text lines and #1172 value 21, which this spec expects; no value of the speedometer changes

## Status
Revised 22-12 after the critic, not agreed, not built. Order: after #1172. Next: the Q&A.