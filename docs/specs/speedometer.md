<!-- template: spec v4 -->
# Speedometer: was the work good, was the effort smart, does it get better (#1178)

Feature: each story shows how good its work was and where its time went, while it runs. The retro names the biggest avoidable wait and the causes that came back.
Targets: none (no screen changes).
Done when: `trickster next <id>` shows first time right or fix rounds, then work, rework and each wait with its cause.
Not included: a screen (later in the story's report window, #989), proposing rules (#982), linking a repair story to the story it repairs, tokens, comparing people or sessions, splitting CI from the merge, hook speed (#825 has its own proof).
Threat model: a sloppy agent, never a hostile one. Bug classes: a number that rewards skipping a check, a guess shown as a fact, a wait blamed on a person, a figure that leaves the machine, a story text that breaks the terminal, a failing count that stops a command.

## Goal

Applies the principle "Speed is the result" of `docs/specs/trickster.md` (value 12). The numbers answer three questions, in this order:

| Question | Answered by |
|---|---|
| Was the work good? | Right at the first review, or the fix rounds; reopened after the merge |
| Was the effort smart? | Work, rework, waits that could be avoided |
| Does it get better? | Does a cause come back after it was dealt with |

## What exists

| Piece | Records | Missing |
|---|---|---|
| `scripts/story/history.js:14` `historyOf` | Stages with their times, from the facts | Inside a stage, work and waiting are one |
| `scripts/story/estimates.js:12` | Minutes per phase, first run | Fix rounds, waits |
| `scripts/story/retro-lenses.js:31` `gatherLifecycle`, `:63` `gatherParallelism` | Minutes per stage; how long a freed story waited | The cause; only stories with `after` |
| `scripts/story/retro.js:45` `trend`, `retro-log.js` | Numbers against the last retro; problems by signal, subject and count | Returned after it was closed |
| `scripts/story/facts.js:15` `capped`, `hold` | Start refused by the cap; hold with its stories | A start refused for a file: `overlap.js:75` only prints it |
| `scripts/lib/agent-runs.js:81` | Seconds, tokens and outcome per agent end | Seconds count waiting too |
| `verdict` facts | Verdict, sha, classes | Classes are free text |
| `scripts/story/next.js:48` | Fix round from `fixes` facts (11 ever) | The verdicts have the rounds |

## Measured, 22-12

The last 20 merged stories, from the first start or refused start to the merge: 2,682 minutes.

| Where the time went | Minutes | Share | Avoidable |
|---|---|---|---|
| Work: an agent ran, before any CHANGES | 581 | 22% | |
| Rework: an agent ran after a CHANGES verdict, or the ci-fixer | 334 | 12% | |
| No agent ran, after a finished step | 1,002 | 37% | yes |
| Session off: no fact in the whole clone for 30 minutes | 307 | 11% | |
| Checks and merge | 183 | 7% | |
| A free place (the cap) | 94 | 4% | yes |
| The owner's answer | 94 | 3% | |
| Another story | 65 | 2% | yes |
| Fix or reviewer not started | 20 | 1% | yes |

- Good work: 12 of 20 right at the first review. The other 8 took 16 fix rounds; rework is 37% of all agent time.
- First time right per 7 days since 01-12: 35% (30 of 86), 45% (65 of 146), 46% (44 of 96).
- Came back inside one story: "screen target difference" in 4 rounds (#1160), "gate list narrowed past the screen files" in 2 (#1065).
- Across stories: malformed verdict lines (7) and built lines (5).
- 5 of the 20 had an avoidable wait of 30 minutes or more; four of them hold 98% of the time in which no agent ran.

**How good is the data**

| Wait | Told apart? |
|---|---|
| Cap, hold, reviewer or fix not started | Yes |
| A stopped agent | Not yet: 277 of 2,149 `agent-resumed` facts follow their own stop within 10 seconds. #1172 value 21 fixes it |
| Another story's file | Only after a hand-written hold |
| CI, or the merge after it | No: one stretch |
| The owner's answer | Partly: not when it was asked |
| No agent ran | Yes: it follows a finished agent, written tests or an agreed spec. Not known: whether the main conversation worked. The long stretches hold no commit after their first minute |

## Use cases
- A user asks why a story takes so long → Spec value 1
- The AI that runs trickster sees a story standing still → Spec value 6
- A story is refused because another story holds the file → Spec value 4
- The next session continues a story that waited → Spec value 7
- A user asks whether the last change of the workflow helped → Spec value 9
- A cause was dealt with and comes back → Spec value 10
- Somebody wants to compare people or sessions → Not included
- A user wants no hints → Spec value 6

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
   `Right the first time. 2 h 36 min: 1 h 28 min no agent ran after a finished step, 57 min work, 5 min for your answer, 5 min checks and merge, 1 min other` (#1150)
   - Before the first review it starts with `Not reviewed yet`, while a fix is open with `Fix round <n>`; `Right the first time` and `Needed <n> fix rounds` need every reviewer's approval.
   - A reopened story adds `reopened after the merge`. An open story says `so far`.
   - Parts under 5 minutes are summed as `other`, but never `no agent ran`. The parts add up to the total.
2. The clock starts at the first start or refused start, and ends at the merge. After a reopening it starts again. One minute has one cause: a running agent wins over every wait; then work in the main conversation (value 5), checks and merge, session off, hold, cap or file, answer, fix or reviewer not started; what is left is `no agent ran`, with the step that had finished.
3. Rework is its own kind of time: every minute an agent runs after the first CHANGES verdict on the work, or as ci-fixer. A critic on a spec is work. Fix rounds are the shas with a CHANGES verdict; `next` counts its `fix round` the same way.

The records
4. One new fact, `waiting` `{ for: "file", on: "#<id>", file }`, written where `card save` or `card brief` refuses a start for another story's file. The same refusal again writes nothing. It ends at the story's next start. `capped` and `hold` stay as they are.
5. One small mark, `worked` `{ branch }`: the main conversation used a tool on a file in the checkout of a story's branch. At most one per story in 10 minutes; the time between two marks at most 15 minutes apart is work, or rework after a CHANGES verdict. It splits `no agent ran`; that a finished agent's next step was not started needs no record. A shell command from another folder is not seen.

Where it appears
6. A hint appears in `trickster next` and `trickster story status` only when the current wait is avoidable and at least `waitHintMinutes` long (work-profile knob, 0 to 1,440, default 30, 0 is off). One line under the story, with its way out:

| Wait | Way out |
|---|---|
| A free place | The oldest story in flight on which no agent runs |
| Another story, or its file | That story, its state, and "or work on its branch" |
| Fix or reviewer not started, no agent ran | The finished step and the story's `next:` step |

   - Your answer, checks and merge, and session off are only counted.
   - A hint never suggests leaving out a check, a review or a question, a bigger cap or a smaller route.
7. The full line stands in `trickster next <id>` and `story show <id>`. The status shows the hint only: a new session and its hand-off get it unasked.
8. Never in an agent's brief or report, the chat after each step, `story list`, a PR, an issue or CI: a builder who sees a clock hurries. Nothing leaves the machine.

Over many stories
9. `trickster story retro gather` adds `speed`: first time right, rework share, avoidable share, each cause in minutes, and the single biggest avoidable cause with its three longest stories. The shares go to `numbers`, compared by the trend that exists. Under 5 merged stories: `too few stories`.
   - Total time, work and minutes per story get no better or worse mark.
   - Before and after a change: `gather --since <date> --until <date>` for the two periods; once #973 records a story's path, one row per path.
10. `came back`: a problem with the same signal and subject as one a retro closed, first seen after the close, with both dates and the count. Inside one story: a class two CHANGES rounds share. It proposes nothing: rules come from "Lessons reach builders" (#982).
11. The retro and the draft of the next plan name the biggest avoidable cause in one line. Figures judge the workflow: no name of a person, session or model, no list of the slowest.

The principle
12. "Speed is the result" stands as a table under the opening paragraph of `docs/specs/trickster.md`, for any project, no person named. Its rows:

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
| A | The records and one count over them | 3 |
| B | The line and the hint | 2 |
| C | Over many stories, and the principle | 2 |

One branch, one PR, in this order:
- A1 the `waiting` fact (4) · A2 the `worked` mark (5) · A3 the pure count `speedOf` (1, 2, 3)
- B1 the line in `next` and `show`, the fix round from verdicts (1, 3, 7) · B2 the hint, the knob, the status (6, 7)
- C1 the retro's figures, `came back`, the texts and the change note (9, 10, 11) · C2 the principle (12)

## Touches

**Files and callers**:
- A: `scripts/hooks/agents-status.js`, `scripts/story/facts.js`, `scripts/story/cli-cards.js`, `scripts/story/overlap.js`, `scripts/story/speed.js` (new)
- B: `scripts/story/next.js`, `scripts/story/workflow-lines.js`, `scripts/story/cli.js`, `scripts/story/cli-status.js`, `scripts/story/status-print.js`, `scripts/lib/config-work.js`
- C: `scripts/story/retro.js`, `scripts/story/retro-lenses.js`, `scripts/story/retro-log.js`, `skills/retro/SKILL.md`, `skills/orchestrate/batch.md`, `docs/specs/trickster.md`, `docs/changes/1178-speedometer.md` (new)

**Old tests**: `test/story/workflow-map.test.js`, `test/story/phase3-stories.test.js`, `test/story/status-view.test.js`, `test/story/retro-intake-close.test.js`, `test/story/derived-caps.test.js`, `test/unit/work-profiles.test.js`
**Lanes**: story, unit, lib, docs
**Build items**: 7
**Route**: risky (a hook): security review
**Precondition**: #1172 value 21 (its part F) is merged; here only a guard test.
**Size**: `docs/specs/trickster.md` is over its limit: C2 may add 400 bytes, so it shortens the opening.
**In flight**, all land first:

| Story | Shared files |
|---|---|
| #1172 gaps run | `agents-status.js`, `cli-cards.js`, `next.js`, `workflow-lines.js`, `batch.md` |
| #895 job cards | `cli-cards.js`, `overlap.js` |
| #973 short route | `next.js`, `overlap.js`, `config-work.js` |
| #1151 board check | `config-work.js`, `batch.md` |
| #934 | `next.js` |

## Alternatives and non-goals

| Option | Why not |
|---|---|
| A timer that agents or the user start and stop | A second clock, forgotten at once |
| Sum the seconds in `runs.jsonl` | Counts waiting as work |
| Commits as proof of work | They explain 1 of the 1,002 minutes |

## Design probe
Uncovered: a story worked on in two clones shows each clone's half → Not included
General form: `speedOf(facts, story)` is pure; `next`, `show`, `status`, the retro and later the dashboard print it
Wins: the baseline above proves or refutes the short route
Cost: no token, no CI minute, no extra read of the facts; value 5 opens the story list once in 10 minutes at most
Changeability: causes, their words and ways out are one table in `scripts/story/speed.js`

## Rollout
- No migration. In older facts a resume within 10 seconds of that agent's stop is skipped; `waiting` and `worked` start with the release.
- An older pinned copy must skip the unknown fact kinds: the test pins it. Undo: revert.

## Contract
- New: fact kinds `waiting` and `worked`, knob `work.profiles.<name>.waitHintMinutes`, gathered key `speed`, `retro gather --until`.
- Changed: `trickster next <id>` and `story show <id>` gain one line, the all-stories `next` and the status at most one per story in flight; `next --json` gains `speed`.
- Kept: the 6 other lines of `next`, `capped`, `hold`, every number of the retro.

## Test plan
Journey speedometer (`test/story/speedometer.test.js`):
  1. The facts of #1173 (capped twice, one fix round, a hold) → `Needed 1 fix round`, 94 min for a free place, 65 min for another story; the parts add up
  2. A wait of 29, then 30 minutes → no hint, then one with its way out
  3. Refused: a start for another story's file, twice → one `waiting` fact; the next start ends it
  4. Race: two agents run in the same minute → counted once
Journey speedometer-broken (`test/story/speedometer.test.js`): a cut-off line, a time in the future, control characters in a reason → the command works
Journey speedometer-clone (`test/story/speedometer.test.js`): another clone's facts → not counted
Journey speedometer-off (`test/story/speedometer.test.js`): knob 0 → no hint, `show` answers
Hook (`test/story/speedometer-hook.test.js`): two edits in 10 minutes on a story's checkout → one `worked`; on main, or by an agent → none; guard: a hand-back's late event leaves no agent running (#1172)
Retro (`test/story/speedometer-retro.test.js`): two periods; 4 stories → `too few stories`; a problem closed, then seen again → `came back`; time gets no mark
Rules (`test/unit/speed.test.js`): one cause per minute in the order of value 2; reopened; ci-fixer is rework; no hint text names skipping, a cap or a route; no brief, PR body or list contains the line; `no agent ran` never falls under `other`
Test files: `test/story/speedometer.test.js`, `test/story/speedometer-hook.test.js`, `test/story/speedometer-retro.test.js`, `test/unit/speed.test.js`

## Decisions

Orchestrator, 22-12, recommended:

| Question | Answer |
|---|---|
| From how many minutes does a wait get a hint? | 30: it speaks on 5 of the 20 stories |
| Does the waiting for the owner's answer show? | Yes, counted in the line, never as a hint |
| Which figure does the plan name each week? | The biggest avoidable wait, beside first time right |

## Critique

## Status
Drafted 22-12, not built. Order: after #1172. Next: the critic, then the Q&A.
Not checked: the saved refusals in the clone's trust folder.
