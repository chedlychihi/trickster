<!-- template: spec -->
# A smaller story model: idea, story, track (#1191)

Feature: three things instead of ten, and one list with a line.
State: second draft for a talk, 23-12. Not agreed, not built.

## The three things

| Thing | What it is | Example |
|---|---|---|
| **Idea** | a thought, one line. It answers: what might be worth doing? | "Collect Codex results by itself when a job ends" |
| **Story** | one result, made in one go, with a checklist inside. It answers: what are we making, how far is it? | "Guard fixes: an agent cannot delete trickster's own files", with four checklist lines |
| **Track** | the goal behind the stories. It answers: why are we doing this? | "Safety and trust" |

Everything else goes: main stories, sub-stories, batches, plans, punch lists, gaps runs. The problem has a name: **accidental complexity**, rules that serve the tool and not the work.

## One list with a line

A **backlog with a cut line**. You put the line where tonight or this week ends.

```
 This week: "Safe agents first"      6 of 9 done
 1  Agent models per work profile    Building
 2  A screen story keeps pictures    Checks
 3  Workflow gaps of 23-12           on hold until 2 is merged
 ------------------ the line ------------------
 4  The new board                    Spec agreed
 5  Speedometer                      Spec agreed
```

- Above the line is the plan. Trickster takes the first story that can start.
- You change the plan by moving a story or the line. Nothing else decides the order.
- Nobody types a status. It comes from what happened.

## A day with it

**A story, from morning to merge** ("Guard fixes", really built on 22-12; told as it would go)

1. Morning: you say "guard fixes first". It moves to place 1.
2. You agree its spec. Status: Tests. Four checklist lines appear.
3. An agent builds. The line it works on shows its name; done lines are ticked.
4. The review finds problems. They are fixed in one batch, then it is approved.
5. The merge looks: is every line ticked? Yes. It merges, leaves the list, and the line says "7 of 9 done".

What really happened that day: merged with all four lines unticked, and the list still said "on hold" the next morning.

**A small find** (two real ones from that review)

- "When the check runs out of time, the command gets through": a risk, so it is fixed before the merge.
- "A harmless search command is refused in one rare spelling": nobody meets this in normal use, so it is not written down at all.

**An idea**

1. You say: "Codex results should be collected by themselves." One line under Ideas, no questions about where it belongs.
2. Later a story changes the Codex code. Its spec shows you this idea: take it along, or leave it.
3. Taken along, it becomes a line in that story's checklist, and the merge waits for it.

## What you lose

- A big story with parts merged one by one ("4 of 9 parts"). The track shows its stories and what is still to do.
- The batch's name, its Added and Taken out table, and "Batch done". The line has a goal and a count.
- An order worked out by trickster. You order; it proposes.
- "What fits in 90 minutes?" as a command. Each story shows its estimate; you place the line.
- The list of small finds. What only a picky reader would notice is not kept anywhere.
- Tags, quick wins, "remind me later", undo of a whole sorting round.
- The track "General". A story may have no track.
- Links to old parent stories, except one line of text. No old entry is deleted.

## Questions for you

**1. At night the line is reached at 03:00. Stop, or go on below it?**
- Recommended: start no new build; write the specs of the next three stories.
- Example: in the morning three specs wait for your yes, and nothing was built that you did not plan.

**2. What happens to the 392 small finds that are on the lists today?**
- Recommended: an agent reads them once. Risks and what you would meet in normal use become ideas; the rest is closed as "old list, not carried over" and stays searchable. You see both counts first.
- Example: "a time-out lets a command through" is kept; 34 finds name a file that no longer exists and are closed.

**3. A result too big for one story: is a track enough above it?**
- Recommended: yes. The track holds a "still to do" list; only the next few lines are stories.
- Example: the test clean-up had 43 sub-stories. New: the goal "Tests are fast and tidy", a list of what is left, two stories in work.

## Decided, not asked

| Decision | Because |
|---|---|
| A merge waits until each checklist line is ticked, or moved to a named story or to the track's "still to do" | 31 of 222 merged stories have an open line |
| Done needs a merged change to more than specs and version files, or a document as the result | a PR with only specs closed the test clean-up |
| Finds in the same files are fixed in one last batch before the approval, never after it | 60% of the finds were filed right at an approval |
| Ideas do not end by themselves; their number stands beside the line | few come in, and nothing may vanish silently |
| "Put X into Y" is one command; a spec that names a story still standing alone cannot be agreed | six stories were "put under" another on 22-12 and are all still open |
| A hold names its end: a story, a date, or "ask the user"; a merge clears it | all 11 holds were free text |
| A blocker goes to the top by the main conversation, and you are told | nothing else can go on |
| The new board is one story, one PR, eight checklist lines; built after this | it shows this model |
| #1151 is cut: its finds and hook-question parts are built first, its check of old stories is not built | the model needs the first two and replaces the third |
| Clean start: one table by an agent, your yes, then normal commands; no tool for it | it happens once per project |

## Spec values

| File | Holds |
|---|---|
| `story-model-rules.md` | the exact rules: list, statuses, ends, finds, folding, holds, who does what |
| `story-model-today.md` | every kind, field, command, gate and setting of today and where it goes; the 18 decisions of 05-12; the board |
| `story-model-start.md` | other projects, the update and the way back, the trial sort, size, build order, risks |

## Test plan

| Journey | Cases |
|---|---|
| one-list | order, move, the line and its count; next start skips a held, waiting or clashing story and says why |
| story-life | each status from facts alone; a specs-only PR is not Done; reverted, reopened, PR closed unmerged; a new empty branch without GitHub is not Done |
| merge-waits | an open line stops the merge; ticked, moved to a story, moved to the track let it pass; an unanswered find stops it |
| put-into | X ends, Y gets the line; the spec's yes refuses a named story not yet put in |
| holds | ends on a story, a date, a question; a merge clears it; free text alone is refused |
| model-update | today's format with a batch, mains with open and merged parts, finds, another clone's entries; same count before and after; the way back |

## Critique

Critic: spec-reviewer at e4ec4b2281ad58cf04b246afb5e799003957868a, 8 findings

- 1 taken: only risks and natural use are reported, one last batch before the approval, no silent end → `story-model-rules.md`, "A small find"
- 2 taken: the merge waits for open lines, the unbuilt rest is on the track → `story-model-rules.md`, "Checklist" and "Track"
- 3 taken: Done needs a real change or a document; rows for reverted, reopened, closed; #64 re-sorted → `story-model-rules.md`, "Status"; `story-model-start.md`, "Trial sort"
- 4 taken: one command to fold, the spec's yes checks it → `story-model-rules.md`, "Put X into Y"
- 5 taken: a hold names its end, a merge clears it; #1181 and #1184 out of the sort → `story-model-rules.md`, "Hold"; `story-model-start.md`, "Trial sort"
- 6 taken: finds part of #1151 first, then the list, then the three things; slow tests stay in the test history → `story-model-start.md`, "Build order"
- 7 taken: the line counts, a checklist line shows its agent, two losses added, the board is one story → "One list with a line", "What you lose"; `story-model-today.md`, "The board"
- 8 taken: no clean-start tool, no second origin, no 30-day end → "Decided, not asked"; `story-model-start.md`, "Size"

## Status

- 23-12: second draft after the critic. Open: the three questions.
- Before a build it still needs use cases, touched files and a contract in the full spec form.
- When agreed it replaces `story-truth.md`, `plan-three-features.md`, `plan-computed.md`, `track-criteria.md` and `planner.md` where they differ.
