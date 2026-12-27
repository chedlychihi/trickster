<!-- template: spec -->
# A smaller story model: idea, story, track

Feature: three things instead of ten, and one list with a line.
State: agreed 23-12; the first story (#1191) is built, the second is not. Two stories build it: `story-list-line.md` (#1191), then `story-three-things.md` (#1192).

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
- On the page, "Group by: Bigger story" and the field "Bigger story" do nothing any more. They stay visible until the new board (#965) removes them.
- Links to old parent stories, except one line of text. No old entry is deleted.

## Answered by the user, 23-12

| Question | Answer |
|---|---|
| The line is reached: what then? | The user is there: trickster proposes the next stretch of the list and asks. Away or at night: no new build; it writes the specs of the next three stories |
| The 392 old small finds? | An agent reads them once. Risks and what someone meets in natural use become ideas; the rest is closed and stays searchable. Both counts are shown before anything is closed |
| A result too big for one story? | The track above it is enough; it holds "still to do" |
| What changes on the dashboard? | Nothing in its look: "the one list is the plan". Only the data behind it. The line is where Next ends |

## Decided, not asked

| Decision | Because |
|---|---|
| A merge waits until each checklist line is ticked, or moved to a named story or to the track's "still to do" | 6 of 427 merged stories had an open task, and nobody saw it |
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
| `story-list-line.md` | story 1, the full spec: one list with a line |
| `story-three-things.md` | story 2, the full spec: idea, story, track |
| `story-model-rules.md` | the exact rules both name |
| `story-model-today.md` | every kind, field, command, gate and setting of today and where it goes; the 18 decisions of 05-12; the board |
| `story-model-start.md` | any project, the trial, the way back, the clean start, other stories, size, risks |

## Test plan

In the two specs; no test of its own.

## Status

- 23-12: third draft, with the user's answers.
- 23-12: #1191 built; it replaces `story-truth.md`, `plan-three-features.md`, `plan-computed.md`, `track-criteria.md` and `planner.md` where they differ.
