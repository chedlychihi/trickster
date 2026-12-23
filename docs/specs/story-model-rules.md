<!-- template: spec -->
# Story model: the exact rules

Shared by `story-list-line.md` and `story-three-things.md`. "The user" owns the project; "the main conversation" is the Claude session that hands out work.

## Spec values

Every section below, up to the Test plan.

## Why (measured on the real list, 23-12)

| Fact | Number |
|---|---|
| Entries ever / open | 967 / 90; 354 closed without a build |
| Places that decide what comes next | 6: a blocker tag, typed goal steps, the batch, the track order, a computed rank, an order number |
| The open batch | never closed since 19-12: 52 stories, 120 changes in 4 days |
| Small finds on lists | 392 open; about 390 came in 4 days, 60% within 15 seconds of an approval |
| "Done" with no PR | 66, all typed by hand |
| Merged with an open task | 6 of 427 |

## The list

| Rule | Text |
|---|---|
| Order | one number per story; the line has a number in the same order, a goal in one sentence, and an end ("until Thursday 12:00") |
| Plan | the stories above the line; nothing else is called a plan |
| Next start | the first story above the line that is not held, waits for nothing, shares no file with running work, and finds a free place |
| Cannot start | it keeps its place and says why; the next one starts |
| Count | "6 of 9 done": 6 above the line are done since it was set, 3 are open |
| Line reached | the user is there: the next stretch is proposed, one question. Away or at night: no new build, the specs of the next three |
| Merged | leaves the list; the line stays |
| New story | under the line, after the last story of its track |
| Estimate | shown per story and summed above the line, from the estimates that exist |
| Ship and merge order | the place in the list replaces the computed rank |
| Ideas | their own list, newest first; only their number stands beside the line |

## Track

- A name, one sentence, and a **still to do** list: lines of a big result that nobody builds yet.
- One command makes such a line a story. The line then shows that story, and is ticked by its merge.
- The stories of a big result wait for each other with `after`.
- A track shows its stories, done and open, and its open lines. No percent.

## Checklist

- A line has a text and a tick that names its commit; the user's own tick on the page says "ticked by you". It has no number, status or PR of its own.
- The spec's parts become the lines; the job card names its line, so the line shows the running agent.
- Reports, verdicts and questions are never lines; they go to the log or to "Needs you".
- **The merge waits** while a line is open. Three ways on: tick it, move it to a named story, or move it to the track's "still to do".

## Status

Computed at every read by one function. A person or agent stores only what is wanted, the place in the list, and a hold.

| Status | Comes from (the lowest row that is true) | The one next step |
|---|---|---|
| To do | the story exists | its spec; for a fix its job card |
| Spec | a spec file on its branch | critic, then the user's yes |
| Tests | the yes is recorded | failing tests as the first commit |
| Building | the tests commit is on the branch, or an agent works on it | finish the checklist |
| Checks | every line is ticked and committed, or its PR is open and not green | make it green, get the review |
| Look | green, reviewed, a screen changed, no yes to its pictures | the user looks |
| Merge | green, reviewed, looked at | merge |
| Done | see below | none |

**Done**, one of:

| Case | Needs |
|---|---|
| Code | a merged PR of this story that changed a file besides specs, the version files and `docs/changes/` |
| A document is the result (kind docs) | a merged PR that changed any file except its own spec; `docs/changes/` alone never counts |
| No GitHub | the branch had commits of its own, by the same file rule, and they are on the main branch. A squashed branch asks once for the commit |

**When it goes back:**

| What happened | Status | Next step |
|---|---|---|
| Its PR was closed without a merge | Building, "PR closed" beside it | the user says go on or drop |
| A later commit on main reverts it | Building, "reverted by PR n" beside it; it is on the list again, at the top of its track | find the cause |
| Reopened by a person, with a reason | by its new work only; the old PR no longer counts | its spec or job card |
| A specs-only PR merged | as before the merge | tests |

- A kind that needs no spec or tests skips those rows. A project's own stages stay where the project put them.

## Ends without a merge

Decisions, said by a person, always with a reason; `reopen` takes one back.

| End | Needs |
|---|---|
| Answered | where the answer stands: for work that changes no file, like a live test |
| Put into another | the other story |
| Dropped | the reason |

## Put X into Y

- One command. It ends X and writes "from X: its wish" as a line of Y's checklist.
- The merge of Y waits for that line like for any other.
- A spec names the stories it takes in on its `Grouped in:` line. The user's yes is refused while one of them still stands alone; the refusal prints the command.
- Y dropped: its taken-in lines are named, and each is moved or dropped with it.

## Hold

- A mark beside the status, with a reason and an end: a story, a date, or "ask the user".
- Free text without an end is refused. "Ask the user" is asked again after `waitDays`.
- It ends by itself when the story is done or the date is there. A merge of the held story clears it.

## A small find

| Case | What happens |
|---|---|
| Neither a risk nor met in natural use | not reported, not filed |
| A risk (loses data, passes a gate) or a fault a user would meet, in files this story changes | fixed in this story, before the approval |
| The same, in other files | one line under Ideas, with the file; a risk is also told to the user |

- Reviewers report once, all together. The finds in the same files are one last batch: fixed, checked, then approved.
- There is one such batch at most. After it only a risk, or a fault the fix itself made, asks for changes again; any other find in the story's own files is written down and answered (idea or drop) before the merge.
- After an approval no find is filed. A real fault seen later is an idea, or a fix story when it hurts now.
- Each find has an answer before the merge: fixed, idea, or dropped with a reason.
- A story that starts on a file which ideas name shows them to its spec.
- Ideas never end by themselves. When a person clears some, the number that ended is said.

## A workflow gap

A fault in how the work runs, not in what is built. None is forgotten: each is fixed, put into a story, or dropped with a reason (owner, 23-12).

| Case | What happens |
|---|---|
| A story in work already changes that part, and its build has not started | a line on that story's checklist, fixed with it |
| No such story | one line under Ideas, marked as a gap (`story idea "<text>" --gap`) |
| Line reached | the open gaps are named first, before the next stories; together they are one story, first in the next stretch |

- The merge waits for a checklist line, so a gap put on a story cannot be left behind.
- At night the gaps wait for the next stretch like all new builds; one that blocks the work is a blocker and starts at once.

## Who keeps the list in order

| By itself (script, hook, daily run) | The main conversation | The user |
|---|---|---|
| computes every status and the count | writes ideas and stories | moves the line, says its goal |
| takes merged stories off, frees what waited | puts X into Y when the spec does | says what goes first |
| ends holds | proposes the order and says why | agrees specs, looks |
| stops a merge with an open line or find | answers each find | drops wishes |
| tells when the line is reached, with the next five | starts the next story above the line | says yes to the clean start |
| names once a story above the line that cannot start | puts a blocker on top and says so | |

- Each move keeps who, when and why in the story's log.
- What the batch does today at its end moves to the daily run: clean-up, the causes of slow tests, learning notes.

## Where facts spoke against the agreement of 23-12

| Agreed | Fact | Result |
|---|---|---|
| Status is never typed | Already computed today. Typed are the ends and the order | the gain is in ends and order |
| Done comes from the merged PR | A specs-only PR closed #64; a project may have no GitHub | the Done table above |
| Small finds are fixed in the story, the rest is an idea | 89% of 386 finds name a file of their own PR, so it fits. But all others as ideas would be the old pile again | only risks and natural use are reported |
| About 100 open, 46 older than a week | counted: 90 open, about 40 older | none |

## Test plan

In the two specs that share this file.

## Status

- 23-12: from the first draft, the critic's findings and the user's answers.
