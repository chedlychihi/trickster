<!-- template: spec -->
# A smaller story model: idea, story, track (#1191)

Feature: three things instead of ten, one list with a line, and no status that anyone types.
State: first draft for a talk, 23-12. Not agreed, not built. Name of the problem: **accidental complexity** (rules that serve the tool, not the work).

| File | Holds |
|---|---|
| this one | the three things, the list, a story's life, what is lost, objections, questions |
| `story-model-today.md` | every kind, field, command and gate of today and where it goes; the 18 decisions of 05-12; the board |
| `story-model-start.md` | other projects, the update, the clean start with a trial sort, size, build order, risks |

## Spec values

Every section below, up to the Test plan. "The user" is the person who owns the project; "the main conversation" is the Claude session that hands out work.

## Why (measured on the real list, 23-12)

| Fact | Number |
|---|---|
| Entries ever / open | 966 / 91; 354 closed without a build |
| Kinds of entry | ten: main story, sub-story, part, step, idea, track, batch, plan, punch list, gaps run |
| Places that decide what comes next | 6: a blocker tag, typed goal steps, the batch, the track order, a computed rank, an order number |
| The open batch | never closed since 19-12: 52 stories, 120 changes in 4 days (90 in, 22 out, 8 left) |
| Small finds waiting on punch lists | 392 on 10 lists, from 56 stories |
| "Done" with no PR | 66, all typed by hand |

## The three things

| Thing | What it is | Question it answers | Real example |
|---|---|---|---|
| **Idea** | one line: a thought or a small find, with its files if known | What might be worth doing? | "Codex results collected automatically when done" (#882) |
| **Story** | one result, one branch, one PR, with a checklist inside | What is being made, and how far is it? | "A screen story keeps its own pictures" (#1086); checklist: attach and clean up, ship asks |
| **Track** | the goal a story serves: a name and one sentence | Why are we doing this? | "Safety and trust": nothing lands or is lost without the user knowing |

- A story is in one track or in none. An idea has no track until it becomes a story.
- A checklist line is never an entry: no number, no status, no PR of its own.
- A result too big for one PR is several stories in a row in one track, each waiting for the one before (`after`).

## One list with a line

This is a **prioritised backlog with a cut line**. The line is stored as a place in the same order, with one sentence: the goal and until when.

```
 1  Agent models and effort per work profile      Building
 2  A screen story keeps its own pictures         Checks
 3  Guard fixes                                   on hold: shares files with 1
 --- the line: "Safe agents first", until Thursday 12:00 ---
 4  Board: one column per stage                   Spec
 5  Speedometer                                   Spec
```

| Rule | Text |
|---|---|
| The plan | the part above the line; nothing else is called a plan |
| Next start | the first story above the line that can start: not held, not waiting, no file shared with running work, a place free |
| A story that cannot start | keeps its place and says why; the next one starts |
| Merged | it leaves the list; the line stays where it is |
| New story | goes under the line, after the last story of its track |
| Ideas | are a list of their own, never in this order |

## A story's life

Status is computed at every read, by one function. What a person or agent stores is only: what is wanted, where it stands in the list, a hold with its reason.

| Status | Comes from (the lowest row that is true) | The one next step |
|---|---|---|
| To do | the story exists | write its spec, or its job card for a fix |
| Spec | a spec file on its branch | critic, then the user's yes |
| Tests | the yes is recorded | failing tests as the first commit |
| Building | the tests commit is on the branch, or an agent works on it | finish the checklist |
| Checks | the last checklist line is ticked and committed, or its PR is open and not green | make it green, get the review |
| Look | green, reviewed, a screen changed, no yes to its pictures | the user looks |
| Merge | green, reviewed, looked at | merge |
| Done | its commits are on the main branch: a merged PR, or without GitHub the branch merged in git | none |

- **On hold** is a mark beside the status, with a reason and what ends it. It is not a status.
- A kind that needs no spec or tests (a text fix) skips those rows. A project's own stages stay where the project put them.

Ends that are not a merge are decisions, so a person says them, always with a reason:

| End | Needs |
|---|---|
| Answered | where the answer stands (a document, a decision): for work that makes no code, like a live test |
| Folded into another | the other story; the wish becomes a line of its checklist, so it cannot vanish |
| Dropped | the reason |

## A small find

| Case | What happens |
|---|---|
| It touches files this story already changes | fixed in this story |
| It is a risk (loses data, passes a gate), same files | fixed before the merge, always |
| It is about other files | one line under Ideas, with file and origin |
| Another idea names the same file and says the same | that line gets the second origin; no new line |
| A story starts on a file that ideas name | those ideas are shown to its spec: take it along or leave it |

Every find is answered before the merge: fixed, idea, or dropped with a reason. No find becomes a story by itself.

## Who keeps the list in order

| By itself (script, hook or the daily run) | The main conversation | The user |
|---|---|---|
| computes every status | writes ideas and stories, folds doubles | moves the line, says its goal |
| takes merged stories off, frees what waited on them | proposes order and says why | says what goes first |
| ends a hold when its reason is over | asks the open questions, one round | agrees specs, looks, drops own wishes |
| refuses a merge with an unanswered find | answers each find before the merge | says yes to the clean start |
| ends old ideas (question 3) and lists them once | starts the next story above the line | |
| tells when the line is reached, with the next five below it | | |
| names a story above the line that cannot start, once, with the reason | | |

- A blocker (nothing else can go on) goes to the top by the main conversation, told to the user in the same message.
- Each move keeps who, when and why in the log that exists. No second list "Added / Taken out".
- The jobs the batch does today at its end move to the daily run: clean-up, idea ends, learning notes.

## What you lose (said plainly)

| Lost | What is left instead |
|---|---|
| A big story with its own progress over several PRs ("4 of 9 parts merged") | the track shows its stories, done and open; no percent |
| Splitting one story into parts with a PR each (`--split`) | several stories in a row |
| The batch's name, its "Added / Taken out" table, "Batch done" as a moment | the line's goal; "line reached" with what merged |
| Order worked out by the tool from gain, effort and waiting stories | your order. 0 of 91 open stories have gain or effort filled in, so today's rank says little |
| "Quick wins" and tags as a way to filter | search, track, kind |
| Numbered small finds per track, and the pile itself | ideas that name a file, and that end |
| Triage as a step with its own undo and "remind me later" | accept or drop an idea; an ended one can be reopened |
| Parent links of old entries | one line "was part of <title>" in their text; nothing is deleted |
| A track for everything ("General", 17 open) | "no track", shown as such |
| Old commands | each answers for one release with the new one |

## Where facts speak against the agreement

| Agreed 23-12 | What code or data says | Proposal |
|---|---|---|
| 3. Status is never typed | Mostly true already: it is computed since #689's first part. What is typed today is the **end** (66 without a PR) and the **order** (6 sources). | Point 3 is mainly about ends; the big gain is point 2 |
| 3. Done comes from the merged PR | A project without GitHub has no PR, and some work has no code at all. | "On the main branch" counts as merged; "Answered" is the end for work without code |
| 4. Small finds in the same files are fixed there | Data agrees: of 386 old finds whose PR is known, 343 (89%) name a file of that same PR first. But that is about 7 finds a story, and every fix after an approval costs a new check and review. | Question 2 sets how far that goes |
| 4. The rest is one line under Ideas | Moving today's 392 as they are turns 47 ideas into about 440: the pile only moves. | Ideas end (question 3); the old pile is not carried over (question 4) |
| 5. About 100 open, 46 older than a week | Counted today: 91 open, 41 older than a week. | No change |
| 6. Running builds finish on today's model | Two of them build on what goes: "The sweep checks each old story" (#1151, tests written) extends triage; "Workflow gaps run 23-12" (#1189) adds "a track goes first". | Question 5 for #1151; #1189 may finish, that one command goes later |
| 7. More code out than in | True by reading: about 2,900 lines out, 700 in (`story-model-start.md`). | An estimate, not a measurement |

## Open questions

| # | Question | Recommended | Example |
|---|---|---|---|
| 1 | At night the line is reached at 03:00. Stop, or go on below it? | Start no new build. Write and critique the specs of the next three. | In the morning three specs wait for your yes, and there is no unplanned build |
| 2 | How far does "fixed in that story" go when the review has already approved? | Risks always. Other finds in the same files only in a fix round that runs anyway; else an idea or dropped. | An approved story with one unclear message: no new round, one idea line. With a way to lose data: fixed first |
| 3 | When does an idea end? | One an agent found: after 30 days in which nobody touched it. One of yours: never by itself. | An agent's "dead helper in lanes" of today ends on 22-01 and stays findable; "One folder for files written for the owner" stays |
| 4 | What happens to the 392 old small finds? | Read those marked as a risk, make real ones ideas. Close the rest with "old list, not carried over", still searchable. | 34 name a file that no longer exists: closed. "An agent can delete the backups" is already in Guard fixes (#1184) |
| 5 | May the sweep story (#1151) be cut before it is built? | Yes. Keep "hook questions close themselves" and "every find is answered before the merge"; its check of old stories becomes the clean start. | Its rule "a find may become a story" changes to "may become an idea" |
| 6 | Is it fine that a very big result is several stories in a row, with no story above them? | Yes: the track is what stands above. | The test clean-up had 43 sub-stories. New: a goal in a track, and only the next few as stories |

## Test plan

| Journey | Cases |
|---|---|
| one-list | order, move, the line; next start skips a held, waiting or clashing story and says why; a merge leaves the line in place |
| story-life | each row of the status table from facts alone; no command sets a status; a hold keeps the status |
| story-ends | merged by PR; merged in git without GitHub; answered, folded, dropped need their field; a folded wish is a checklist line |
| small-find | same file, risk, other file, double; an unanswered find stops the merge |
| ideas-end | a found idea ends after its days; the user's own never; touched ones start again |
| model-update | today's format with a batch, a main with open and merged parts, punch notes, another clone's entries; the way back |
| clean-start | the table is written, nothing changes before the yes, every end has its reason, one undo |

Old tests that change: `story-model-start.md`, "Size".

## Status

- 23-12: first draft, for the talk. Not critiqued. Open: the six questions.
- When agreed it replaces `story-truth.md`, `plan-three-features.md`, `plan-computed.md`, `track-criteria.md` and `planner.md` where they differ.
